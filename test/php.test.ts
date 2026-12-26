import assert from "node:assert/strict";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, it } from "node:test";

const php = process.env["PHP_BIN"] ?? "php";
const firstPassword = "first-password-123";
const newPassword = "another-password-456";
const invite = "https://chat.whatsapp.com/AbCdEf123456";
const smartInvite = "https://convite.example.com/r/grupos";
const supportPassword = "support-pass-789";

const root = mkdtempSync(join(tmpdir(), "landing-"));
const storage = join(root, "storage");
let server: ChildProcess;
let origin: string;
let passwordHash: string;
let supportHash: string;

function writeStorage(name: string, data: unknown) {
  writeFileSync(join(storage, name), JSON.stringify(data));
}

const supportFile = join(root, "public_html", "_lib", "support.php");
function enableSupport() {
  writeFileSync(supportFile, `<?php\nreturn '${supportHash}';\n`);
}
function disableSupport() {
  rmSync(supportFile, { force: true });
}

function savedLink(): unknown {
  return (JSON.parse(readFileSync(join(storage, "link.json"), "utf8")) as { url: unknown }).url;
}

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => {
        resolve(port);
      });
    });
  });
}

/** A person using the panel: keeps cookies and submits the form currently on screen. */
class Visitor {
  html = "";
  private cookie = "";

  async open(path = "/admin/", init: RequestInit = {}): Promise<Response> {
    const response = await fetch(origin + path, {
      ...init,
      redirect: "manual",
      headers: { cookie: this.cookie },
    });
    const cookie = response.headers.getSetCookie().at(-1);
    if (cookie) this.cookie = cookie.split(";")[0] ?? "";
    this.html = await response.text();
    return response;
  }

  async submit(action: string, fields: Record<string, string>, csrf?: string): Promise<Response> {
    const token = csrf ?? /name="csrf" value="([^"]+)"/.exec(this.html)?.[1] ?? "";
    const response = await this.open("/admin/", {
      method: "POST",
      body: new URLSearchParams({ action, csrf: token, ...fields }),
    });
    if (response.status === 303) await this.open(response.headers.get("location") ?? "/admin/");
    return response;
  }

  async login(password: string): Promise<Response> {
    await this.open();
    return this.submit("login", { password });
  }
}

before(async () => {
  cpSync("public", join(root, "public_html"), { recursive: true });
  passwordHash = execFileSync(php, [
    "-r",
    "echo password_hash($argv[1], PASSWORD_DEFAULT);",
    firstPassword,
  ]).toString();
  supportHash = execFileSync(php, [
    "-r",
    "echo password_hash($argv[1], PASSWORD_DEFAULT);",
    supportPassword,
  ]).toString();

  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  server = spawn(php, ["-S", `127.0.0.1:${port}`, "-t", join(root, "public_html")], {
    stdio: "ignore",
  });

  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      await fetch(`${origin}/styles/brand.css`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("The PHP server did not start.");
});

after(() => {
  server.kill();
  rmSync(root, { recursive: true, force: true });
});

beforeEach(() => {
  rmSync(storage, { recursive: true, force: true });
  cpSync("storage.example", storage, { recursive: true });
  writeStorage("link.json", { url: invite });
  writeStorage("auth.json", { passwordHash, mustChange: false });
});

describe("/entrar/", () => {
  it("redirects to the saved invite without caching", async () => {
    const response = await fetch(`${origin}/entrar/`, { redirect: "manual" });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), invite);
    assert.equal(response.headers.get("cache-control"), "no-store");
  });

  it("ignores a destination sent in the URL", async () => {
    const response = await fetch(`${origin}/entrar/?url=https://evil.example/x`, {
      redirect: "manual",
    });
    assert.equal(response.headers.get("location"), invite);
  });

  it("redirects to a saved invite from another domain", async () => {
    writeStorage("link.json", { url: smartInvite });
    const response = await fetch(`${origin}/entrar/`, { redirect: "manual" });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), smartInvite);
  });

  it("shows a friendly page when the link is missing, corrupted or invalid", async () => {
    const breakLink = [
      () => {
        rmSync(join(storage, "link.json"));
      },
      () => {
        writeFileSync(join(storage, "link.json"), "{broken");
      },
      () => {
        writeStorage("link.json", { url: "http://chat.whatsapp.com/AbCdEf123456" });
      },
    ];

    for (const step of breakLink) {
      step();
      const response = await fetch(`${origin}/entrar/`, { redirect: "manual" });
      assert.equal(response.status, 503);
      assert.match(await response.text(), /link do grupo está sendo atualizado/);
    }
  });
});

describe("/admin/", () => {
  it("logs in, changes the link and applies it right away", async () => {
    const owner = new Visitor();
    const response = await owner.login(firstPassword);
    assert.equal(response.status, 303);
    assert.match(owner.html, /Link do grupo/);

    const next = "https://chat.whatsapp.com/NewGroup987654";
    await owner.submit("change_link", { url: `  ${next}\n` });
    assert.match(owner.html, /Link salvo!/);
    assert.equal(savedLink(), next);

    const redirect = await fetch(`${origin}/entrar/`, { redirect: "manual" });
    assert.equal(redirect.headers.get("location"), next);
  });

  it("refuses invalid links and keeps the current one", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);

    for (const url of [
      "",
      "http://chat.whatsapp.com/AbCdEf123456",
      "https://chat.whatsapp.com/",
      "https://localhost/AbCdEf",
      "https://127.0.0.1/AbCdEf",
      "https://convite..example.com/AbCdEf",
      "https://chat.whatsapp.com@evil.example/AbCdEf",
      "https://chat.whatsapp.com\\@evil.example/AbCdEf",
      "https://chat.whatsapp.com:8443/AbCdEf",
      "javascript:alert(1)",
      '"><script>alert(1)</script>',
    ]) {
      await owner.submit("change_link", { url });
      assert.match(owner.html, /não é um convite válido/, url);
      assert.doesNotMatch(owner.html, /<script>/);
      assert.equal(savedLink(), invite, url);
    }
  });

  it("asks before saving a link from another domain", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);
    await owner.submit("change_link", { url: smartInvite });

    assert.match(owner.html, /Este link não é do WhatsApp/);
    assert.match(owner.html, /<strong>convite\.example\.com<\/strong>/);
    assert.match(owner.html, /Quer usar mesmo assim\?/);
    assert.equal(savedLink(), invite);
  });

  it("saves a link from another domain after the confirmation on screen", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);
    await owner.submit("change_link", { url: smartInvite });

    const hidden = Object.fromEntries(
      [...owner.html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(
        ([, name = "", value = ""]) => [name, value],
      ),
    );
    await owner.submit("change_link", {
      url: hidden["url"] ?? "",
      confirmed: hidden["confirmed"] ?? "",
    });
    assert.match(owner.html, /Link salvo!/);
    assert.equal(savedLink(), smartInvite);
  });

  it("shows the real domain of a link that imitates WhatsApp", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);

    for (const [url, host] of [
      ["https://chat.whatsapp.com.evil.example/AbCdEf", "chat.whatsapp.com.evil.example"],
      ["https://evil.example/chat.whatsapp.com/AbCdEf", "evil.example"],
    ] as const) {
      await owner.submit("change_link", { url });
      assert.ok(owner.html.includes(`<strong>${host}</strong>`), url);
      assert.equal(savedLink(), invite, url);
    }
  });

  it("refuses an invalid link even when it comes confirmed", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);
    await owner.submit("change_link", { url: "http://convite.example.com/x", confirmed: "1" });
    assert.match(owner.html, /não é um convite válido/);
    assert.equal(savedLink(), invite);
  });

  it("does not accept the support password until it is configured", async () => {
    const stranger = new Visitor();
    await stranger.login(supportPassword);
    assert.match(stranger.html, /Senha incorreta/);
  });

  it("changes nothing without a session or a valid CSRF token", async () => {
    const stranger = new Visitor();
    await stranger.open();
    await stranger.submit("change_link", { url: "https://chat.whatsapp.com/Stranger12345" });
    assert.match(stranger.html, /Painel do grupo/);

    const owner = new Visitor();
    await owner.login(firstPassword);
    await owner.submit("change_link", { url: "https://chat.whatsapp.com/Forged1234567" }, "wrong");
    assert.equal(savedLink(), invite);
  });

  it("forces a new password on the first access", async () => {
    writeStorage("auth.json", { passwordHash, mustChange: true });
    const owner = new Visitor();
    await owner.login(firstPassword);
    assert.match(owner.html, /primeiro acesso/);

    await owner.submit("change_link", { url: "https://chat.whatsapp.com/TooEarly12345" });
    assert.equal(savedLink(), invite);

    await owner.submit("change_password", {
      current_password: firstPassword,
      new_password: newPassword,
      confirmation: newPassword,
    });
    assert.match(owner.html, /Senha trocada!/);
  });

  it("offers to show every password, with the script allowed by the page policy", async () => {
    const owner = new Visitor();
    const response = await owner.open();
    assert.match(response.headers.get("content-security-policy") ?? "", /script-src 'self'/);
    assert.match(owner.html, /src="\/admin\/panel\.js"/);
    assert.equal(owner.html.match(/data-toggle-password/g)?.length, 1);

    await owner.login(firstPassword);
    await owner.open("/admin/?screen=password");
    assert.equal(owner.html.match(/data-toggle-password/g)?.length, 3);
  });

  it("explains why a new password was refused", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);
    const cases: [string, string, string, RegExp][] = [
      ["wrong", newPassword, newPassword, /senha atual não confere/],
      [firstPassword, "short", "short", /pelo menos 10 caracteres/],
      [firstPassword, newPassword, "different", /confirmação está diferente/],
    ];

    for (const [current_password, new_password, confirmation, message] of cases) {
      await owner.open("/admin/?screen=password");
      await owner.submit("change_password", { current_password, new_password, confirmation });
      assert.match(owner.html, message);
    }
  });

  it("ends other sessions and the old password when the password changes", async () => {
    const phone = new Visitor();
    const computer = new Visitor();
    await phone.login(firstPassword);
    await computer.login(firstPassword);

    await phone.submit("change_password", {
      current_password: firstPassword,
      new_password: newPassword,
      confirmation: newPassword,
    });
    assert.match(phone.html, /Link do grupo/);

    await computer.open();
    assert.match(computer.html, /Painel do grupo/);
    await computer.login(firstPassword);
    assert.match(computer.html, /Senha incorreta/);
    await computer.login(newPassword);
    assert.match(computer.html, /Link do grupo/);
  });

  it("blocks login after repeated mistakes, even with the right password", async () => {
    const visitor = new Visitor();
    for (let attempt = 0; attempt < 5; attempt++) {
      await visitor.login("wrong-password");
      assert.match(visitor.html, /Senha incorreta/);
    }
    await visitor.login(firstPassword);
    assert.match(visitor.html, /Muitas senhas erradas seguidas\. Espere 15 minutos/);
  });

  it("does not count a refused new password as a wrong password", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);
    for (let attempt = 0; attempt < 6; attempt++) {
      await owner.submit("change_password", {
        current_password: firstPassword,
        new_password: "short",
        confirmation: "short",
      });
      assert.match(owner.html, /pelo menos 10 caracteres/);
    }

    await owner.submit("change_password", {
      current_password: firstPassword,
      new_password: newPassword,
      confirmation: newPassword,
    });
    assert.match(owner.html, /Senha trocada!/);
  });

  it("limits guesses of the current password without blocking the login", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);
    const change = (current_password: string) =>
      owner.submit("change_password", {
        current_password,
        new_password: newPassword,
        confirmation: newPassword,
      });

    for (let attempt = 0; attempt < 5; attempt++) {
      await change("wrong-password");
      assert.match(owner.html, /senha atual não confere/);
    }
    await change(firstPassword);
    assert.match(owner.html, /Muitas senhas erradas/);

    await owner.submit("logout", {});
    await owner.login(firstPassword);
    assert.match(owner.html, /Link do grupo/);
  });

  it("sends a hardened session cookie and leaves after logout", async () => {
    const owner = new Visitor();
    const response = await owner.open();
    const cookie = response.headers.getSetCookie().join().toLowerCase();
    for (const flag of ["httponly", "secure", "samesite=strict"]) assert.ok(cookie.includes(flag));
    assert.match(response.headers.get("x-robots-tag") ?? "", /noindex/);

    await owner.login(firstPassword);
    await owner.submit("logout", {});
    assert.match(owner.html, /Painel do grupo/);
  });
});

describe("acesso de suporte", () => {
  before(() => {
    enableSupport();
  });
  after(() => {
    disableSupport();
  });

  it("logs in with the support password and shows it is support", async () => {
    const pedro = new Visitor();
    const response = await pedro.login(supportPassword);
    assert.equal(response.status, 303);
    assert.match(pedro.html, /Link do grupo/);
    assert.match(pedro.html, /Acesso de suporte/);
  });

  it("keeps working after the client changes her password", async () => {
    const owner = new Visitor();
    await owner.login(firstPassword);
    await owner.submit("change_password", {
      current_password: firstPassword,
      new_password: newPassword,
      confirmation: newPassword,
    });

    const stale = new Visitor();
    await stale.login(firstPassword);
    assert.match(stale.html, /Senha incorreta/);

    const pedro = new Visitor();
    await pedro.login(supportPassword);
    assert.match(pedro.html, /Link do grupo/);
  });

  it("changes the group link", async () => {
    const pedro = new Visitor();
    await pedro.login(supportPassword);
    const next = "https://chat.whatsapp.com/SupportSet123";
    await pedro.submit("change_link", { url: next });
    assert.match(pedro.html, /Link salvo!/);
    assert.equal(savedLink(), next);
  });

  it("gets in even during the client first access", async () => {
    writeStorage("auth.json", { passwordHash, mustChange: true });
    const pedro = new Visitor();
    await pedro.login(supportPassword);
    assert.match(pedro.html, /Link do grupo/);
    assert.doesNotMatch(pedro.html, /primeiro acesso/);
  });

  it("resets the client password without knowing hers", async () => {
    const pedro = new Visitor();
    await pedro.login(supportPassword);
    await pedro.open("/admin/?screen=password");
    assert.match(pedro.html, /Redefinir senha da cliente/);

    const resetPassword = "reset-para-ela-321";
    await pedro.submit("change_password", {
      current_password: supportPassword,
      new_password: resetPassword,
      confirmation: resetPassword,
    });
    assert.match(pedro.html, /Senha da cliente redefinida/);
    assert.match(pedro.html, /Acesso de suporte/);

    const client = new Visitor();
    await client.login(resetPassword);
    assert.match(client.html, /primeiro acesso/);
  });

  it("refuses the reset with the wrong support password", async () => {
    const pedro = new Visitor();
    await pedro.login(supportPassword);
    await pedro.submit("change_password", {
      current_password: "senha-errada-000",
      new_password: newPassword,
      confirmation: newPassword,
    });
    assert.match(pedro.html, /senha de suporte não confere/);
  });
});
