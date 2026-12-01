#!/usr/bin/env node
// npm run app: builds the CLI package (agent + window) and opens the manager of this repository.
// Installs nothing in the home folder: the agent runs straight from packages/cli/dist.
//   npm run app -- --instalar   really installs, as npx does the first time
// If an installed agent is already running, that one answers. To use the one from the code, stop it first:
//   specialist-agent agente parar
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const node = (args, env = process.env) => spawnSync(process.execPath, args, { stdio: "inherit", cwd: ROOT, env }).status ?? 1;

const install = process.argv.includes("--instalar");
let output = node([join("scripts", "data.mjs")]);
if (!output) output = node([join("packages", "cli", "scripts", "package.mjs")]);
if (!output) output = node([join("packages", "cli", "dist", "specialist-agent.mjs"), "abrir"], install ? process.env : { ...process.env, SA_SEM_INSTALAR: "1" });
process.exit(output);
