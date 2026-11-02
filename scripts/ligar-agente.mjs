#!/usr/bin/env node
// Liga o site (app.json e o comando de instalação) ao pacote do agente publicado numa Release do GitHub.
// Uso: node scripts/ligar-agente.mjs v3.2.0 caminho/do/specialist-agent-3.2.0.tgz [dono/repositorio]
// A Action "Lançar versão" roda isto sozinha antes de criar a Release. O sha256 é o do arquivo que vai para a Release.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const [tag = "", pacote = "", repoArg] = process.argv.slice(2);
const repo = repoArg || process.env.GITHUB_REPOSITORY || "HerbertJulio/specialist-agent";
const versao = JSON.parse(readFileSync(join(RAIZ, "packages/cli/package.json"), "utf8")).version;

if (tag !== `v${versao}`) {
  console.error(`A tag precisa ser v${versao} (a versão do packages/cli/package.json), mas veio "${tag}".`);
  process.exit(1);
}
if (basename(pacote) !== `specialist-agent-${versao}.tgz`) {
  console.error(`O pacote precisa ser specialist-agent-${versao}.tgz, mas veio "${pacote}".`);
  process.exit(1);
}

const sha256 = createHash("sha256").update(readFileSync(pacote)).digest("hex");
const arquivo = join(RAIZ, "data/config.json");
const config = JSON.parse(readFileSync(arquivo, "utf8"));
config.app = {
  ...(config.app || {}),
  versao,
  agente: { url: `https://github.com/${repo}/releases/download/${tag}/${basename(pacote)}`, sha256 },
};
writeFileSync(arquivo, JSON.stringify(config, null, 1) + "\n");
console.log(`Agente ${versao} ligado em data/config.json (sha256 ${sha256.slice(0, 12)}...).`);
