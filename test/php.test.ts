import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttpServer, type Server } from "node:http";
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

const allPlatforms = ["meta", "tiktok", "google"];
/** The platforms that the support lets the client see. */
function allowClient(platforms: string[]) {
  writeStorage("pixel-access.json", { client: platforms });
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
  // The tests change PHP files while the server runs, so nothing may be cached.
  const options = ["-d", "opcache.enable=0", "-S", `127.0.0.1:${port}`];
  server = spawn(php, [...options, "-t", join(root, "public_html")], {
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
    assert.match(owner.html, /Grupo do WhatsApp/);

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
    assert.match(owner.html, /src="\/admin\/panel\.js\?v=\d+"/);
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
    assert.match(phone.html, /Grupo do WhatsApp/);

    await computer.open();
    assert.match(computer.html, /Painel do grupo/);
    await computer.login(firstPassword);
    assert.match(computer.html, /Senha incorreta/);
    await computer.login(newPassword);
    assert.match(computer.html, /Grupo do WhatsApp/);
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
    assert.match(owner.html, /Grupo do WhatsApp/);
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

describe("pixels", () => {
  const all = { meta: "123456789012345", tiktok: "C4ABCDEFGHIJ12345678", google: "G-ABC1234567" };
  const publicPixels = async (): Promise<unknown> => (await fetch(`${origin}/medicao/`)).json();
  /** The saved situation shown under the name of the platform. */
  const status = (visitor: Visitor, platform: string) =>
    new RegExp(`id="${platform}_status"[^>]*>([^<]*)<`).exec(visitor.html)?.[1];
  const isOn = (visitor: Visitor, platform: string) =>
    new RegExp(`name="${platform}_active"[^>]* checked`).test(visitor.html);
  const save = async (fields: Record<string, string>, csrf?: string, password = firstPassword) => {
    const owner = new Visitor();
    await owner.login(password);
    await owner.submit("change_pixels", fields, csrf);
    return owner;
  };

  beforeEach(() => {
    allowClient(allPlatforms);
  });
  after(() => {
    disableSupport();
  });

  it("hides the card from the client without any pixel allowed, and refuses her POST", async () => {
    allowClient([]);
    writeStorage("pixels.json", { meta: { id: all.meta, active: true } });
    const owner = await save({ meta_id: "999999999999999", meta_active: "1" });
    assert.match(owner.html, /Grupo do WhatsApp/);
    assert.doesNotMatch(owner.html, /id="pixels"/);
    assert.deepEqual(await publicPixels(), { meta: all.meta });
  });

  it("always lets the support change the pixels", async () => {
    allowClient([]);
    enableSupport();
    const pedro = await save({ meta_id: all.meta, meta_active: "1" }, undefined, supportPassword);
    disableSupport();
    assert.match(pedro.html, /Salvo! Meta está rodando na página\./);
    assert.deepEqual(await publicPixels(), { meta: all.meta });
  });

  it("publishes nothing until a pixel is saved, or when the file is corrupted", async () => {
    const response = await fetch(`${origin}/medicao/`);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(await response.text(), "{}");
    writeFileSync(join(storage, "pixels.json"), "{broken");
    assert.deepEqual(await publicPixels(), {});
    writeStorage("pixels.json", { meta: { id: "<script>", active: true }, tiktok: "x" });
    assert.deepEqual(await publicPixels(), {});
  });

  it("saves the IDs and applies them right away", async () => {
    const owner = await save({
      meta_id: ` ${all.meta} `,
      meta_active: "1",
      tiktok_id: all.tiktok.toLowerCase(),
      tiktok_active: "1",
      google_id: all.google,
      google_active: "1",
    });
    for (const name of ["Meta", "TikTok", "Google Analytics"]) {
      assert.ok(owner.html.includes(`${name} está rodando na página.`), name);
    }
    assert.match(owner.html, /Testar pixels/);
    assert.deepEqual(await publicPixels(), all);
  });

  it("keeps the ID of a pixel turned off, without publishing it", async () => {
    const owner = await save({ meta_id: all.meta });
    assert.match(owner.html, /Salvo! Meta está pausado e não mede nada\./);
    assert.ok(owner.html.includes(`value="${all.meta}"`));
    assert.deepEqual(await publicPixels(), {});
  });

  it("removes a pixel when its ID is erased", async () => {
    await save({ meta_id: all.meta, meta_active: "1" });
    const owner = await save({ meta_id: "" });
    assert.match(owner.html, /Meta foi removido e não mede nada\./);
    assert.deepEqual(await publicPixels(), {});
    assert.equal(status(owner, "meta"), "Sem ID");
  });

  it("shows what is valid on the page now, not what is typed", async () => {
    writeStorage("pixels.json", {
      meta: { id: all.meta, active: true },
      tiktok: { id: all.tiktok, active: false },
    });
    const owner = new Visitor();
    await owner.login(firstPassword);
    const statuses = () => allPlatforms.map((platform) => status(owner, platform));
    const saved = ["Rodando na página", "Pausado, não está medindo", "Sem ID"];
    assert.deepEqual(statuses(), saved);
    assert.deepEqual(
      allPlatforms.map((platform) => isOn(owner, platform)),
      [true, false, false],
    );

    // Refused: the switches stay as she left them, and the status still tells the truth.
    await owner.submit("change_pixels", {
      meta_id: all.meta,
      tiktok_id: "wrong",
      tiktok_active: "1",
      google_id: all.google,
    });
    assert.deepEqual(statuses(), saved);
    assert.deepEqual(
      allPlatforms.map((platform) => isOn(owner, platform)),
      [false, true, false],
    );
    assert.match(owner.html, /name="tiktok_id" value="wrong"/);
    assert.ok(owner.html.includes(`name="google_id" value="${all.google}"`));
  });

  it("lets a paused pixel be edited, and turned on later without pasting it again", async () => {
    await save({ meta_id: "111111111111111" });
    const owner = await save({ meta_id: all.meta });
    assert.equal(status(owner, "meta"), "Pausado, não está medindo");
    assert.doesNotMatch(owner.html, /readonly|disabled/);
    assert.deepEqual(await publicPixels(), {});

    const field = /name="meta_id" value="([^"]*)"/.exec(owner.html)?.[1] ?? "";
    await owner.submit("change_pixels", { meta_id: field, meta_active: "1" });
    assert.equal(status(owner, "meta"), "Rodando na página");
    assert.deepEqual(await publicPixels(), { meta: all.meta });
  });

  it("refuses to turn on a pixel without an ID, and changes nothing", async () => {
    await save({ meta_id: all.meta, meta_active: "1" });
    const owner = await save({ meta_id: " ", meta_active: "1", tiktok_id: all.tiktok });
    assert.match(owner.html, /Cole o ID da Meta para ligar o pixel, ou deixe pausado\./);
    assert.ok(isOn(owner, "meta"));
    assert.deepEqual(await publicPixels(), { meta: all.meta });
    assert.equal(status(owner, "tiktok"), "Sem ID");

    const other = await save({
      meta_id: all.meta,
      meta_active: "1",
      tiktok_id: "",
      tiktok_active: "1",
    });
    assert.match(other.html, /Cole o ID do TikTok para ligar o pixel/);
  });

  it("keeps the form and shows the error in its own card when the page expired", async () => {
    const owner = await save({ meta_id: all.meta, meta_active: "1" }, "wrong");
    const card = owner.html.slice(owner.html.indexOf('id="pixels"'));
    assert.match(card, /A página ficou aberta por muito tempo/);
    assert.ok(card.includes(`name="meta_id" value="${all.meta}"`));
    assert.ok(isOn(owner, "meta"));
  });

  it("tells the truth without JavaScript, and never runs an old or inline script", async () => {
    const owner = await save({ meta_id: all.meta });
    const text = /data-switch-text="state">([^<]*)</.exec(owner.html)?.[1];
    assert.equal(text, "Ligar");
    assert.match(owner.html, /<script src="\/admin\/panel\.js\?v=\d+" defer><\/script>/);
    assert.equal(owner.html.match(/<script/g)?.length, 1);
    assert.match(owner.html, /role="switch"[^>]*aria-labelledby="meta_name meta_switch"/);
  });

  it("refuses a wrong ID and changes nothing", async () => {
    await save({ meta_id: all.meta, meta_active: "1" });
    for (const [fields, message] of [
      [{ meta_id: "<script>alert(1)</script>" }, /Cole só o ID/],
      [{ meta_id: "abc" }, /Confira se copiou/],
      [{ meta_id: "999999999999999", google_id: "AW-123456789" }, /Google Ads/],
      [{ tiktok_id: "C4ABC');alert(1)//" }, /Confira se copiou/],
    ] as [Record<string, string>, RegExp][]) {
      const owner = await save(fields);
      assert.match(owner.html, message);
      assert.doesNotMatch(owner.html, /<script>/);
      assert.deepEqual(await publicPixels(), { meta: all.meta });
    }
  });

  it("changes nothing without a session, a valid CSRF token or the first password change", async () => {
    const fields = { meta_id: all.meta, meta_active: "1" };
    const stranger = new Visitor();
    await stranger.open();
    assert.match(stranger.html, /Painel do grupo/);
    await stranger.submit("change_pixels", fields);
    await save(fields, "wrong");
    writeStorage("auth.json", { passwordHash, mustChange: true });
    await save(fields);
    assert.deepEqual(await publicPixels(), {});
  });
});

describe("o que a cliente vê dos pixels", () => {
  const ids = { meta: "123456789012345", tiktok: "C4ABCDEFGHIJ12345678", google: "G-ABC1234567" };
  const shown = (visitor: Visitor) =>
    [...visitor.html.matchAll(/name="(\w+)_id"/g)].map((match) => match[1]);
  const allowed = (visitor: Visitor) =>
    [...visitor.html.matchAll(/name="(\w+)_client"[^>]* checked/g)].map((match) => match[1]);
  const publicPixels = async (): Promise<unknown> => (await fetch(`${origin}/medicao/`)).json();
  const savedPixels = () =>
    JSON.parse(readFileSync(join(storage, "pixels.json"), "utf8")) as Record<string, unknown>;
  const enter = async (password: string) => {
    const visitor = new Visitor();
    await visitor.login(password);
    return visitor;
  };
  const on = (id: string) => ({ id, active: true });

  before(() => {
    enableSupport();
  });
  after(() => {
    disableSupport();
  });

  it("shows everything to the support, and nothing to the client until it is allowed", async () => {
    const pedro = await enter(supportPassword);
    assert.deepEqual(shown(pedro), allPlatforms);
    assert.deepEqual(allowed(pedro), []);
    assert.match(pedro.html, /name="meta_token"/);
    assert.doesNotMatch((await enter(firstPassword)).html, /id="pixels"/);
  });

  it("lets the support choose, in the panel, what the client sees", async () => {
    const pedro = await enter(supportPassword);
    const owner = await enter(firstPassword);
    const fields = { meta_id: ids.meta, meta_active: "1", tiktok_id: "", google_id: "" };

    await pedro.submit("change_pixels", { ...fields, meta_client: "1", google_client: "1" });
    assert.match(pedro.html, /A cliente agora vê: Meta e Google Analytics\./);
    assert.deepEqual(allowed(pedro), ["meta", "google"]);
    await owner.open();
    assert.deepEqual(shown(owner), ["meta", "google"]);
    assert.doesNotMatch(owner.html, /TikTok|_client"|meta_token|name="codigo"/);

    await pedro.submit("change_pixels", { ...fields, meta_client: "1", google_client: "1" });
    assert.doesNotMatch(pedro.html, /A cliente agora/);

    await pedro.submit("change_pixels", fields);
    assert.match(pedro.html, /A cliente agora não vê nenhum pixel\./);
    await owner.open();
    assert.doesNotMatch(owner.html, /id="pixels"/);
    assert.deepEqual(await publicPixels(), { meta: ids.meta });
  });

  it("keeps running the pixels that the client does not see, and never changes them", async () => {
    allowClient(["tiktok"]);
    const google = { id: ids.google, active: false };
    writeStorage("pixels.json", { meta: on(ids.meta), google });
    const owner = await enter(firstPassword);
    await owner.submit("change_pixels", {
      tiktok_id: ids.tiktok,
      tiktok_active: "1",
      meta_id: "999999999999999",
      google_id: "not an ID",
      meta_client: "1",
    });
    assert.match(owner.html, /Salvo! TikTok está rodando na página\.</);
    const { meta, google: savedGoogle } = savedPixels();
    assert.deepEqual([meta, savedGoogle], [on(ids.meta), google]);
    assert.deepEqual(await publicPixels(), { meta: ids.meta, tiktok: ids.tiktok });
    await owner.open();
    assert.deepEqual(shown(owner), ["tiktok"]);
  });

  it("does not erase a pixel allowed while her panel was already open", async () => {
    allowClient(["tiktok"]);
    const token = "EAAtoken".padEnd(80, "x");
    writeStorage("pixels.json", { meta: on(ids.meta) });
    writeStorage("meta-token.json", { pixelId: ids.meta, token });
    const owner = await enter(firstPassword);
    allowClient(["meta", "tiktok"]);
    await owner.submit("change_pixels", { tiktok_id: ids.tiktok });
    assert.deepEqual(await publicPixels(), { meta: ids.meta });
    const saved = JSON.parse(readFileSync(join(storage, "meta-token.json"), "utf8")) as unknown;
    assert.deepEqual(saved, { pixelId: ids.meta, token });
  });

  it("keeps the choice after a refused save, and ignores a corrupted file", async () => {
    allowClient(["google"]);
    const pedro = await enter(supportPassword);
    await pedro.submit("change_pixels", { meta_id: "abc", meta_client: "1" });
    assert.match(pedro.html, /Confira se copiou/);
    assert.deepEqual(allowed(pedro), ["meta"]);
    const owner = await enter(firstPassword);
    assert.deepEqual(shown(owner), ["google"]);

    for (const broken of [{ client: "meta" }, { client: ["<b>", 3, null] }, []]) {
      writeStorage("pixel-access.json", broken);
      await owner.open();
      assert.match(owner.html, /Grupo do WhatsApp/);
      assert.doesNotMatch(owner.html, /id="pixels"/);
    }
  });
});

describe("Lead pelo servidor", () => {
  const pixel = "123456789012345";
  const token = "EAAtoken".padEnd(80, "x");
  const eventId = "0123456789abcdef0123456789abcdef";
  const config = join(root, "public_html", "_lib", "config.php");
  const received: { url: string; body: Record<string, unknown> }[] = [];
  let answer: unknown;
  let failures = 0;
  let meta: Server;

  before(async () => {
    enableSupport();
    meta = createHttpServer((request, response) => {
      let text = "";
      request.on("data", (chunk: Buffer) => (text += chunk.toString()));
      request.on("end", () => {
        received.push({
          url: request.url ?? "",
          body: JSON.parse(text) as Record<string, unknown>,
        });
        if (failures > 0) {
          failures--;
          response.statusCode = 503;
          response.end("unavailable");
          return;
        }
        response.end(JSON.stringify(answer));
      });
    });
    await new Promise<void>((resolve) => meta.listen(0, "127.0.0.1", resolve));
    const { port } = meta.address() as AddressInfo;
    const text = readFileSync(config, "utf8");
    writeFileSync(
      config,
      text.replace(/META_GRAPH_URL = '[^']+'/, `META_GRAPH_URL = 'http://127.0.0.1:${port}/v0'`),
    );
  });
  after(() => {
    disableSupport();
    meta.close();
  });
  beforeEach(() => {
    received.length = 0;
    failures = 0;
    answer = { events_received: 1 };
    writeStorage("pixels.json", { meta: { id: pixel, active: true } });
    writeStorage("meta-token.json", { pixelId: pixel, token });
  });

  const lead = async (
    fields: Record<string, string> = {},
    headers: Record<string, string> = {},
  ) => {
    const response = await fetch(`${origin}/medicao/lead/`, {
      method: "POST",
      headers: { origin, "user-agent": "Test phone", ...headers },
      body: new URLSearchParams({ event_id: eventId, ...fields }),
    });
    const text = await response.text();
    assert.ok(!text.includes(token));
    return (JSON.parse(text) as { status: string }).status;
  };
  const savedToken = () => {
    try {
      return JSON.parse(readFileSync(join(storage, "meta-token.json"), "utf8")) as unknown;
    } catch {
      return null;
    }
  };

  it("sends the event with the ID and the data of the browser", async () => {
    const cookie = "_fbp=fb.1.1700000000000.123456; _fbc=fb.1.1700000000000.AbC-dEf";
    assert.equal(await lead({ fbclid: "Other" }, { cookie }), "sent");
    const [{ url, body } = { url: "", body: {} }] = received;
    const [event = {}] = body["data"] as Record<string, unknown>[];
    assert.equal(url, `/v0/${pixel}/events`);
    assert.equal(body["access_token"], token);
    assert.equal(body["test_event_code"], undefined);
    assert.ok(Math.abs(Number(event["event_time"]) - Date.now() / 1000) < 60);
    assert.deepEqual(
      { ...event, event_time: 0 },
      {
        event_name: "Lead",
        event_time: 0,
        event_id: eventId,
        action_source: "website",
        event_source_url: `${origin}/`,
        user_data: {
          client_ip_address: "127.0.0.1",
          client_user_agent: "Test phone",
          fbp: "fb.1.1700000000000.123456",
          fbc: "fb.1.1700000000000.AbC-dEf",
        },
      },
    );
  });

  it("uses the ad click of the address without cookies, and the test code", async () => {
    await lead({ fbclid: "IwAR_AbC", test_code: "TEST123" });
    const body = received[0]?.body ?? {};
    const [event] = body["data"] as { user_data: { fbc: string } }[];
    assert.match(event?.user_data.fbc ?? "", /^fb\.1\.\d{13}\.IwAR_AbC$/);
    assert.equal(body["test_event_code"], "TEST123");
  });

  it("keeps sending when the client does not see Meta, and she never touches the token", async () => {
    allowClient(["tiktok"]);
    const owner = new Visitor();
    await owner.login(firstPassword);
    await owner.submit("change_pixels", {
      tiktok_id: "",
      meta_id: "",
      meta_token: "Z".repeat(80),
      remove_meta_token: "1",
    });
    assert.match(owner.html, /Salvo!/);
    assert.deepEqual(savedToken(), { pixelId: pixel, token });
    assert.equal(await lead(), "sent");
  });

  it("never writes the token to the log, even when PHP itself fails", () => {
    const code = `
      $_SERVER['HTTP_ORIGIN'] = 'https://site.example';
      require $argv[1];
      sendMetaLead('123456789012345', $argv[2], 'event', '', '');`;
    const options = [
      "log_errors=1",
      "display_errors=0",
      "error_log=",
      "disable_functions=curl_init",
    ];
    // The defaults of PHP without a php.ini: the first 15 characters of each argument are logged.
    const defaults = ["zend.exception_ignore_args=0", "zend.exception_string_param_max_len=15"];
    const flags = [...defaults, ...options].flatMap((option) => ["-d", option]);
    const library = join(root, "public_html", "_lib", "bootstrap.php");
    const { stderr } = spawnSync(php, [...flags, "-r", code, library, token], { encoding: "utf8" });
    assert.match(stderr, /curl_init/);
    assert.ok(!stderr.includes(token.slice(0, 8)), stderr);
  });

  it("sends nothing without a token, for another pixel or with the pixel turned off", async () => {
    rmSync(join(storage, "meta-token.json"));
    assert.equal(await lead(), "off");
    writeStorage("meta-token.json", { pixelId: "999999999999999", token });
    assert.equal(await lead(), "off");
    writeStorage("meta-token.json", { pixelId: pixel, token });
    writeStorage("pixels.json", { meta: { id: pixel, active: false } });
    assert.equal(await lead(), "off");
    assert.equal(received.length, 0);
  });

  it("refuses other sites, other methods and invalid event IDs", async () => {
    assert.equal(await lead({}, { origin: "https://evil.example" }), "refused");
    assert.equal(await lead({ event_id: "<x>" }), "refused");
    assert.equal((await fetch(`${origin}/medicao/lead/`)).status, 403);
    assert.equal(received.length, 0);
  });

  it("tries again with the same ID when Meta fails for a moment, and then gives up", async () => {
    failures = 2;
    assert.equal(await lead(), "sent");
    const ids = received.map(({ body }) => (body["data"] as { event_id: string }[])[0]?.event_id);
    assert.deepEqual(ids, [eventId, eventId, eventId]);

    received.length = 0;
    failures = 99;
    assert.equal(await lead(), "rejected");
    assert.equal(received.length, 3);
  });

  it("explains why Meta refused", async () => {
    answer = { error: { code: 190, message: `Malformed access token ${token}` } };
    assert.equal(await lead(), "invalid_token");
    answer = { error: { code: 100 } };
    assert.equal(await lead(), "rejected");
  });

  it("limits a flood of leads from the same address", async () => {
    for (let count = 0; count < 60; count++) assert.equal(await lead(), "sent");
    assert.equal(await lead(), "limited");
    assert.equal(received.length, 60);
  });

  it("lets the support save, keep and remove the token, without ever showing it", async () => {
    rmSync(join(storage, "meta-token.json"));
    const pedro = new Visitor();
    await pedro.login(supportPassword);
    const fields = { meta_id: pixel, meta_active: "1" };

    await pedro.submit("change_pixels", { ...fields, meta_token: "short" });
    assert.match(pedro.html, /token da Meta não parece certo/);
    await pedro.submit("change_pixels", { meta_token: token });
    assert.match(pedro.html, /preencha também o ID/);
    assert.ok(!pedro.html.includes(token));
    assert.equal(savedToken(), null);

    await pedro.submit("change_pixels", { ...fields, meta_token: token });
    assert.match(pedro.html, /Já há um token salvo/);
    assert.ok(!pedro.html.includes(token));
    assert.equal(await lead(), "sent");
    assert.ok(!(await (await fetch(`${origin}/medicao/`)).text()).includes(token));

    await pedro.submit("change_pixels", { ...fields, meta_token: "" });
    assert.equal(await lead(), "sent");
    await pedro.submit("change_pixels", { ...fields, remove_meta_token: "1" });
    assert.equal(savedToken(), null);
  });

  it("keeps the token while the pixel is paused", async () => {
    const pedro = new Visitor();
    await pedro.login(supportPassword);
    await pedro.submit("change_pixels", { meta_id: pixel });
    assert.match(pedro.html, /Token salvo/);
    assert.deepEqual(savedToken(), { pixelId: pixel, token });
    assert.equal(await lead(), "off");
    await pedro.submit("change_pixels", { meta_id: pixel, meta_active: "1" });
    assert.equal(await lead(), "sent");
    assert.ok(!pedro.html.includes(token));
  });

  it("never brings a typed token back after an error", async () => {
    const pedro = new Visitor();
    await pedro.login(supportPassword);
    const typed = "Z".repeat(80);
    await pedro.submit("change_pixels", { meta_id: "abc", meta_token: typed });
    assert.match(pedro.html, /Confira se copiou/);
    assert.ok(!pedro.html.includes(typed));
    await pedro.submit("change_pixels", { meta_id: pixel, meta_token: typed }, "wrong");
    assert.match(pedro.html, /A página ficou aberta/);
    assert.ok(!pedro.html.includes(typed));
  });

  it("drops the token when the pixel ID changes", async () => {
    const pedro = new Visitor();
    await pedro.login(supportPassword);
    await pedro.submit("change_pixels", { meta_id: "999999999999999", meta_active: "1" });
    assert.equal(savedToken(), null);
  });

  it("hides the token from the client and ignores what she sends", async () => {
    allowClient(["meta"]);
    const owner = new Visitor();
    await owner.login(firstPassword);
    assert.match(owner.html, /id="pixels"/);
    assert.doesNotMatch(owner.html, /meta_token/);
    await owner.submit("change_pixels", {
      meta_id: pixel,
      meta_active: "1",
      meta_token: "Z".repeat(80),
      remove_meta_token: "1",
    });
    assert.deepEqual(savedToken(), { pixelId: pixel, token });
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
    assert.match(pedro.html, /Grupo do WhatsApp/);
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
    assert.match(pedro.html, /Grupo do WhatsApp/);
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
    assert.match(pedro.html, /Grupo do WhatsApp/);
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
