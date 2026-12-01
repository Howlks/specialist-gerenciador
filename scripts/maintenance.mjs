#!/usr/bin/env node
// Site maintenance mode. With "ligada": true in data/manutencao.json, replaces every page of the exported
// site (apps/web/out) with a maintenance notice. What the manager and the installers read
// stays the same: app.json, catalog.json, cursos.json, instalar.sh and instalar.ps1.
// Runs in the Actions that publish the site and never in Validar, which tests the real site.
// To publish in maintenance from your computer: MANUTENCAO=1 npm run build && npm run publicar.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = join(ROOT, "apps", "web", "out");
const CONFIG = join(ROOT, "data", "manutencao.json");

const config = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, "utf8")) : {};
const publishing = process.env.GITHUB_ACTIONS === "true" && process.env.GITHUB_WORKFLOW !== "Validar";
if (!config.ligada || !(publishing || process.env.MANUTENCAO === "1")) process.exit(0);
if (!existsSync(SITE)) {
  console.error("Falta apps/web/out. Rode o build antes.");
  process.exit(1);
}

const escapeText = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const text = escapeText(config.texto || "O site volta em breve.");
const page = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Em manutenção · Specialist Agent</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
:root{--bg:#f3f3f0;--card:#fdfdfb;--ink:#17191c;--ink2:#5b6169;--line:#dcddd6;--acc:#b05a22;--link:#8f4719;--tag-bg:#f4e4d7;--tag-ink:#8f4719;--shadow:0 1px 2px rgba(23,25,28,.06),0 6px 18px rgba(23,25,28,.06);color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#121417;--card:#191c20;--ink:#e8eaed;--ink2:#9aa1a9;--line:#2a2f35;--acc:#e8894a;--link:#f2a372;--tag-bg:#3b2616;--tag-ink:#f2a372;--shadow:0 1px 2px rgba(0,0,0,.4),0 6px 18px rgba(0,0,0,.3);color-scheme:dark}}
*{box-sizing:border-box}
html,body{min-height:100%}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:460px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:36px 28px 30px;text-align:center;box-shadow:var(--shadow)}
.marca{display:inline-flex;align-items:center;gap:10px;font-weight:800;font-size:20px;letter-spacing:-.01em;color:var(--ink)}
.marca svg{width:36px;height:36px;flex:none}
.tag{display:table;margin:22px auto 0;font:600 11.5px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--tag-ink);background:var(--tag-bg);border-radius:999px;padding:7px 11px}
h1{margin:14px 0 8px;font-size:24px;line-height:1.25;letter-spacing:-.015em;text-wrap:balance}
p{margin:0;color:var(--ink2)}
.contato{margin-top:20px;padding-top:16px;border-top:1px solid var(--line);font-size:14px;color:var(--ink2)}
a{color:var(--link);font-weight:600;text-underline-offset:2px}
a:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:3px}
</style>
</head>
<body>
<main>
  <span class="marca"><svg viewBox="5 10.9 54 54" aria-hidden="true"><polygon points="32,13 54,25.7 32,38.4 10,25.7" fill="#FFB25E" stroke="#FFB25E" stroke-width="2.4" stroke-linejoin="round"/><polygon points="10,25.7 32,38.4 32,62.8 10,50.1" fill="#F07B1F" stroke="#F07B1F" stroke-width="2.4" stroke-linejoin="round"/><polygon points="32,38.4 54,25.7 54,50.1 32,62.8" fill="#C7570F" stroke="#C7570F" stroke-width="2.4" stroke-linejoin="round"/><polygon points="10,31.9 32,44.6 32,48.8 10,36.1" fill="#FFF4E8"/><polygon points="32,44.6 54,31.9 54,36.1 32,48.8" fill="#F1D4BB"/><polygon points="10,39.3 32,52 32,56.2 10,43.5" fill="#FFF4E8"/><polygon points="32,52 54,39.3 54,43.5 32,56.2" fill="#F1D4BB"/></svg><span>Specialist Agent</span></span>
  <span class="tag">Em manutenção</span>
  <h1>Estamos preparando uma versão nova</h1>
  <p>${text}</p>
  <p class="contato">Fale com a gente pelo <a href="mailto:hello@howlks.com">hello@howlks.com</a></p>
</main>
</body>
</html>
`;

let swapped = 0;
const replace = (folder) => {
  for (const name of readdirSync(folder)) {
    const filePath = join(folder, name);
    if (statSync(filePath).isDirectory()) replace(filePath);
    else if (name.endsWith(".html")) {
      writeFileSync(filePath, page);
      swapped++;
    }
  }
};
replace(SITE);
console.log(`Modo manutenção: ${swapped} páginas trocadas pelo aviso.`);
