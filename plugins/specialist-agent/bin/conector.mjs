#!/usr/bin/env node
// Launcher of the plugin's MCP connector: opens `npx -y specialist-agent@<CLI_VERSION> mcp --compacto` with the input and the
// output tied to this process and exits with its code. On Windows npx is a .cmd, which only opens through cmd.exe.
import { spawn } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The released CLI this plugin starts. `node scripts/version.mjs --aplicar` writes it with the version of packages/cli/package.json. */
export const CLI_VERSION = '3.2.0'
// Compact: short tool descriptions and responses, the same as the router registers (fewer tokens in every session).
const ARGS = ['-y', `specialist-agent@${CLI_VERSION}`, 'mcp', '--compacto']

/** The command and the arguments of the connector on each system (`process.platform`). */
export function comandoDoConector(plataforma = process.platform) {
  return plataforma === 'win32' ? { comando: 'cmd', args: ['/c', 'npx', ...ARGS] } : { comando: 'npx', args: [...ARGS] }
}

function abrir() {
  const { comando, args } = comandoDoConector()
  const filho = spawn(comando, args, { stdio: 'inherit', windowsHide: true })
  filho.on('error', (e) => {
    process.stderr.write(`specialist-agent: o npx não abriu / npx did not start (${e.message}). Node.js 20+.\n`)
    process.exit(1)
  })
  filho.on('exit', (codigo, sinal) => process.exit(codigo ?? (sinal ? 1 : 0)))
  for (const sinal of ['SIGINT', 'SIGTERM']) process.on(sinal, () => filho.kill(sinal))
}

function chamadoDireto() {
  try {
    return realpathSync(process.argv[1] ?? '') === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (chamadoDireto()) abrir()
