#!/usr/bin/env node
// Launcher of the plugin's MCP connector: opens `npx -y specialist-agent@<CLI_VERSION> mcp` (with `--compacto` when that
// version has it) with the input and the output tied to this process and exits with its code. On Windows npx is a .cmd, which
// only opens through cmd.exe.
import { spawn } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** The released CLI this plugin starts. `node scripts/version.mjs --aplicar` writes it with the version of packages/cli/package.json. */
export const CLI_VERSION = '3.2.0'
/** The last released CLI without `mcp --compacto`: it refuses the flag ("Opção desconhecida") and the connector would not start. */
export const LAST_WITHOUT_COMPACT = '3.2.0'

const parts = (v) => String(v).split('.').map((n) => Number.parseInt(n, 10) || 0)
/** Whether `version` comes after `other` (x.y.z). */
const after = (version, other) => {
  const [a, b] = [parts(version), parts(other)]
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0)
  return false
}

/**
 * The npx arguments for a CLI version. Compact (short tool descriptions and responses, the same as the router registers)
 * only from the first version that accepts `--compacto`.
 */
export function argumentosDoConector(versao = CLI_VERSION) {
  const args = ['-y', `specialist-agent@${versao}`, 'mcp']
  return after(versao, LAST_WITHOUT_COMPACT) ? [...args, '--compacto'] : args
}

/** The command and the arguments of the connector on each system (`process.platform`). */
export function comandoDoConector(plataforma = process.platform, versao = CLI_VERSION) {
  const args = argumentosDoConector(versao)
  return plataforma === 'win32' ? { comando: 'cmd', args: ['/c', 'npx', ...args] } : { comando: 'npx', args }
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
