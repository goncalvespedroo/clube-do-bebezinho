/**
 * Turns dist/ into preview/, a static demo for GitHub Pages. No PHP file is copied.
 * Usage: npm run build && node scripts/build-preview.ts https://user.github.io/repository
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { site } from "../src/config/site.ts";

const target = new URL(process.argv[2] ?? "");
const base = target.pathname.replace(/\/$/, "");
const noindex = '<meta name="robots" content="noindex">';

/** The site uses root paths, but Pages serves it from a subfolder. */
function addBase(text: string): string {
  return text
    .replaceAll(`${site.url}/`, `${target.origin}${base}/`)
    .replace(/(["'(])\/(images|fonts|styles|_astro|entrar|privacidade)\//g, `$1${base}/$2/`);
}

rmSync("preview", { recursive: true, force: true });
mkdirSync("preview/entrar", { recursive: true });

for (const folder of ["images", "fonts", "styles", "_astro"]) {
  if (!existsSync(`dist/${folder}`)) continue;
  cpSync(`dist/${folder}`, `preview/${folder}`, { recursive: true });
}

const page = readFileSync("dist/index.html", "utf8").replace("</head>", `${noindex}</head>`);
writeFileSync("preview/index.html", addBase(page));
const privacyPage = readFileSync("dist/privacidade/index.html", "utf8");
mkdirSync("preview/privacidade");
writeFileSync(
  "preview/privacidade/index.html",
  addBase(privacyPage.replace("</head>", `${noindex}</head>`)),
);
writeFileSync("preview/styles/brand.css", addBase(readFileSync("dist/styles/brand.css", "utf8")));

writeFileSync(
  "preview/entrar/index.html",
  addBase(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${noindex}
  <title>Demonstração | ${site.name}</title>
  <link rel="icon" type="image/png" href="/images/favicon.png">
  <link rel="stylesheet" href="/styles/brand.css">
  <link rel="stylesheet" href="/styles/panel.css">
</head>
<body>
  <main>
    <img class="logo" src="/images/logo.webp" alt="${site.name}" width="560" height="560">
    <section class="card">
      <h1>Esta é uma demonstração</h1>
      <p>Na página oficial, este botão abre o grupo no WhatsApp.</p>
      <a class="button" href="${base}/">Voltar para a página</a>
    </section>
  </main>
</body>
</html>
`),
);
