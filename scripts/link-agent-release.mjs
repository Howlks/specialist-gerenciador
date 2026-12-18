#!/usr/bin/env node
// Links the site (app.json and the install command) to the agent package published in a GitHub Release.
// Usage: node scripts/link-agent-release.mjs v3.2.0 path/to/specialist-agent-3.2.0.tgz [owner/repository]
// The "Release" Action runs this on its own before creating the Release. The sha256 is that of the file that goes to the Release.
//
// Owner transition: this repository is now Howlks/specialist-gerenciador and its old name, HerbertJulio/specialist-agent,
// redirects here. Installed 3.2.0 agents only accept packages from github.com/HerbertJulio/specialist-agent, so the
// recorded address stays the old one until the switch described in docs/PUBLISHING.md ("Owner transition").
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const [tag = "", pkg = "", repoArg] = process.argv.slice(2);
/** Repository recorded in the package URL. Switch to "Howlks/specialist-gerenciador" only when docs/PUBLISHING.md says so (never "Howlks/specialist-agent", another repository). */
const PACKAGE_REPO = "HerbertJulio/specialist-agent";
const repo = repoArg || PACKAGE_REPO;
const versao = JSON.parse(readFileSync(join(ROOT, "packages/cli/package.json"), "utf8")).version;

if (tag !== `v${versao}`) {
  console.error(`A tag precisa ser v${versao} (a versão do packages/cli/package.json), mas veio "${tag}".`);
  process.exit(1);
}
if (basename(pkg) !== `specialist-agent-${versao}.tgz`) {
  console.error(`O pacote precisa ser specialist-agent-${versao}.tgz, mas veio "${pkg}".`);
  process.exit(1);
}

const sha256 = createHash("sha256").update(readFileSync(pkg)).digest("hex");
const file = join(ROOT, "data/config.json");
const config = JSON.parse(readFileSync(file, "utf8"));
config.app = {
  ...(config.app || {}),
  version: versao,
  agent: { url: `https://github.com/${repo}/releases/download/${tag}/${basename(pkg)}`, sha256 },
};
writeFileSync(file, JSON.stringify(config, null, 1) + "\n");
console.log(`Agente ${versao} ligado em data/config.json (sha256 ${sha256.slice(0, 12)}...).`);
