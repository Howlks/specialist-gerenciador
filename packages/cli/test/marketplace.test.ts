// The Claude Code plugin marketplace (.claude-plugin/marketplace.json) and the plugin that enables the MCP connector.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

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

  it('the plugin starts the compact MCP connector of the released npm package, the same as in the terminal help, through the launcher', async () => {
    const mcp = read('plugins/specialist-agent/.mcp.json')
    expect(mcp).toEqual({ mcpServers: { 'specialist-agent': { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/bin/conector.mjs'] } } })
    const launcher = (await import(pathToFileURL(CONNECTOR).href)) as { CLI_VERSION: string; comandoDoConector: (p?: string) => { comando: string; args: string[] } }
    // Pinned to the CLI version: scripts/version.mjs --aplicar writes both.
    expect(launcher.CLI_VERSION).toBe(CLI.version)
    expect(launcher.comandoDoConector('win32')).toEqual({ comando: 'cmd', args: ['/c', 'npx', '-y', PINNED, 'mcp', '--compacto'] })
    for (const p of ['linux', 'darwin']) expect(launcher.comandoDoConector(p)).toEqual({ comando: 'npx', args: ['-y', PINNED, 'mcp', '--compacto'] })
    expect(readFileSync(join(ROOT, 'packages', 'cli', 'src', 'help.ts'), 'utf8')).toContain('npx -y ${CLI} mcp --compacto')
    expect(CLI.name).toBe('specialist-agent')
  })

  // A fake npx at the start of PATH: the launcher has to pass on the arguments, the output and the exit code.
  it('the launcher opens the system npx and exits with its code', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sa-conector-'))
    if (process.platform === 'win32') writeFileSync(join(dir, 'npx.cmd'), '@echo off\r\necho ARGS %*\r\nexit /b 7\r\n')
    else {
      writeFileSync(join(dir, 'npx'), '#!/bin/sh\necho "ARGS $@"\nexit 7\n')
      chmodSync(join(dir, 'npx'), 0o755)
    }
    const key = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
    const r = spawnSync(process.execPath, [CONNECTOR], { encoding: 'utf8', env: { ...process.env, [key]: dir + delimiter + (process.env[key] ?? '') }, timeout: 30000 })
    expect(r.stdout).toContain(`ARGS -y ${PINNED} mcp --compacto`)
    expect(r.status).toBe(7)
  }, 30000)
})
