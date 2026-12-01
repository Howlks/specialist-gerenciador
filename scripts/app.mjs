#!/usr/bin/env node
// npm run app: builds the CLI package (agent + window) and opens the manager of this repository.
// Installs nothing in the home folder: the agent runs straight from packages/cli/dist.
//   npm run app -- --instalar   really installs, as npx does the first time
// If an installed agent is already running, that one answers. To use the one from the code, stop it first:
//   specialist-agent agente parar
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const node = (args, env = process.env) => spawnSync(process.execPath, args, { stdio: "inherit", cwd: RAIZ, env }).status ?? 1;

const instalar = process.argv.includes("--instalar");
let saida = node([join("scripts", "dados.mjs")]);
if (!saida) saida = node([join("packages", "cli", "scripts", "empacotar.mjs")]);
if (!saida) saida = node([join("packages", "cli", "dist", "specialist-agent.mjs"), "abrir"], instalar ? process.env : { ...process.env, SA_SEM_INSTALAR: "1" });
process.exit(saida);
