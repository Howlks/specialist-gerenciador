#!/usr/bin/env node
// Liga o botão "Baixar o app" do site aos instaladores de uma Release do GitHub.
// Uso: node scripts/ligar-downloads.mjs v3.0.0 [dono/repositorio]
// A Action "Lançar versão" roda isto sozinha depois de publicar os arquivos na Release.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const tag = process.argv[2] || "";
const repo = process.argv[3] || process.env.GITHUB_REPOSITORY || "HerbertJulio/specialist-agent";
const versao = JSON.parse(readFileSync(join(RAIZ, "apps/desktop/package.json"), "utf8")).version;

if (tag !== `v${versao}` && tag !== `app-v${versao}`) {
  console.error(`A tag precisa ser v${versao} (a versão do apps/desktop/package.json), mas veio "${tag}".`);
  process.exit(1);
}

const base = `https://github.com/${repo}/releases/download/${tag}/`;
const arquivo = join(RAIZ, "data/config.json");
const config = JSON.parse(readFileSync(arquivo, "utf8"));
config.app = {
  ...(config.app || {}),
  versao,
  downloads: {
    win: `${base}Specialist-Agent-Setup-${versao}.exe`,
    mac: `${base}Specialist-Agent-${versao}-mac-arm64.dmg`,
    macIntel: `${base}Specialist-Agent-${versao}-mac-x64.dmg`,
    linux: `${base}Specialist-Agent-${versao}-x86_64.AppImage`,
  },
};
writeFileSync(arquivo, JSON.stringify(config, null, 1) + "\n");
console.log(`Downloads do app ${versao} ligados em data/config.json.`);
