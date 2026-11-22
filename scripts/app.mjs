#!/usr/bin/env node
// npm run app: gera o pacote da CLI (agente + janela) e abre o gerenciador deste repositório.
// Não instala nada na pasta do usuário: o agente roda direto de packages/cli/dist.
//   npm run app -- --instalar   instala de verdade, como o instalador faz na primeira vez
// Se um agente instalado já estiver no ar, ele é que atende. Para usar o do código, desligue antes:
//   specialist-gerenciador agente parar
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
