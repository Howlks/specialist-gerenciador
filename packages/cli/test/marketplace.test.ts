// The Claude Code plugin marketplace (.claude-plugin/marketplace.json) and the plugin that enables the MCP connector.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { COMMANDS, checkFlags, parseArgs } from '../src/args.ts'
import { tempFolder } from './temp-folder.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))

describe('Claude Code marketplace', () => {
  const m = read('.claude-plugin/marketplace.json')

  it('has a name, an owner and each plugin points to a repository folder', () => {
    expect(m.name).toMatch(/^[a-z0-9-]+$/)
    expect(m.owner.name).toBeTruthy()
    expect(m.plugins.length).toBeGreaterThan(0)
    for (const p of m.plugins) {
      expect(p.source).toMatch(/^\.\/plugins\/[a-z0-9-]+$/)
      const dir = join(ROOT, p.source)
      expect(existsSync(dir), p.source).toBe(true)
      const manifest = JSON.parse(readFileSync(join(dir, '.claude-plugin', 'plugin.json'), 'utf8'))
      expect(manifest.name).toBe(p.name)
      expect(manifest.license).toBe('MIT')
    }
  })

  const CONNECTOR = join(ROOT, 'plugins', 'specialist-agent', 'bin', 'conector.mjs')

  const CLI = read('packages/cli/package.json')
  const PINNED = `specialist-agent@${CLI.version}`

  type Launcher = {
    CLI_VERSION: string
    LAST_WITHOUT_COMPACT: string
    argumentosDoConector: (v?: string) => string[]
    comandoDoConector: (p?: string, v?: string) => { comando: string; args: string[] }
  }
  const launcher = () => import(pathToFileURL(CONNECTOR).href) as Promise<Launcher>

  it('the plugin starts the MCP connector of the released npm package, the same as in the terminal help, through the launcher', async () => {
    const mcp = read('plugins/specialist-agent/.mcp.json')
    expect(mcp).toEqual({ mcpServers: { 'specialist-agent': { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/bin/conector.mjs'] } } })
    const l = await launcher()
    // Pinned to the CLI version: scripts/version.mjs --aplicar writes both.
    expect(l.CLI_VERSION).toBe(CLI.version)
    const args = l.argumentosDoConector()
    expect(args.slice(0, 3)).toEqual(['-y', PINNED, 'mcp'])
    expect(l.comandoDoConector('win32')).toEqual({ comando: 'cmd', args: ['/c', 'npx', ...args] })
    for (const p of ['linux', 'darwin']) expect(l.comandoDoConector(p)).toEqual({ comando: 'npx', args })
    expect(readFileSync(join(ROOT, 'packages', 'cli', 'src', 'help.ts'), 'utf8')).toContain('npx -y ${CLI} mcp --compacto')
    expect(CLI.name).toBe('specialist-agent')
  })

  // 3.2.0, the newest release on npm when the flag came in, stops with "Opção desconhecida: --compacto": the plugin must not
  // pass it to that version, and every later version (built from this source) accepts every argument the launcher passes.
  it('passes --compacto only to a CLI version that accepts it', async () => {
    const l = await launcher()
    expect(l.LAST_WITHOUT_COMPACT).toBe('3.2.0')
    for (const v of ['3.1.1', '3.2.0']) expect(l.argumentosDoConector(v)).toEqual(['-y', `specialist-agent@${v}`, 'mcp'])
    for (const v of ['3.2.1', '3.3.0', '4.0.0', '3.10.0']) expect(l.argumentosDoConector(v)).toEqual(['-y', `specialist-agent@${v}`, 'mcp', '--compacto'])
    expect(l.comandoDoConector('win32', '3.2.0').args).not.toContain('--compacto')
    const { positional, flags } = parseArgs(l.argumentosDoConector('9.9.9').slice(2))
    expect(COMMANDS[positional[0]!]).toBe('mcp')
    expect(() => checkFlags('mcp', flags)).not.toThrow()
    expect(flags).toEqual({ compacto: true })
  })

  // A fake npx at the start of PATH: the launcher has to pass on the arguments, the output and the exit code.
  it('the launcher opens the system npx and exits with its code', async () => {
    const args = (await launcher()).argumentosDoConector()
    const dir = tempFolder('sa-conector-')
    if (process.platform === 'win32') writeFileSync(join(dir, 'npx.cmd'), '@echo off\r\necho ARGS %*\r\nexit /b 7\r\n')
    else {
      writeFileSync(join(dir, 'npx'), '#!/bin/sh\necho "ARGS $@"\nexit 7\n')
      chmodSync(join(dir, 'npx'), 0o755)
    }
    const key = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
    const r = spawnSync(process.execPath, [CONNECTOR], { encoding: 'utf8', env: { ...process.env, [key]: dir + delimiter + (process.env[key] ?? '') }, timeout: 30000 })
    expect(r.stdout).toContain(`ARGS ${args.join(' ')}`)
    expect(r.status).toBe(7)
  }, 30000)
})
