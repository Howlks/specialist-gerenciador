#!/usr/bin/env node
// Liga o site (app.json e o comando de instalação) ao pacote do agente publicado numa Release do GitHub.
// Uso: node scripts/ligar-agente.mjs v3.2.0 caminho/do/specialist-gerenciador-3.2.0.tgz [dono/repositorio]
// A Action "Lançar versão" roda isto sozinha antes de criar a Release. O sha256 é o do arquivo que vai para a Release.
//
// Transição de dono: o repositório passou de HerbertJulio para Howlks em 07/11/2026. Os agentes 3.2.0 só aceitam
// pacotes de github.com/HerbertJulio/specialist-agent, e o GitHub redireciona esse endereço para o novo. Por isso
// o endereço gravado continua o antigo até a troca descrita em docs/PUBLICAR.md ("Mudança de dono").
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const [tag = "", pacote = "", repoArg] = process.argv.slice(2);
/** Dono gravado no endereço do pacote. Troque para "Howlks/specialist-agent" só quando docs/PUBLICAR.md mandar. */
const REPO_DO_PACOTE = "HerbertJulio/specialist-agent";
const repo = repoArg || REPO_DO_PACOTE;
const versao = JSON.parse(readFileSync(join(RAIZ, "packages/cli/package.json"), "utf8")).version;

if (tag !== `v${versao}`) {
  console.error(`A tag precisa ser v${versao} (a versão do packages/cli/package.json), mas veio "${tag}".`);
  process.exit(1);
}
if (basename(pacote) !== `specialist-gerenciador-${versao}.tgz`) {
  console.error(`O pacote precisa ser specialist-gerenciador-${versao}.tgz, mas veio "${pacote}".`);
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
