// The Claude Code plugin marketplace (.claude-plugin/marketplace.json) and the plugin that enables the MCP connector.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const ler = (p: string) => JSON.parse(readFileSync(join(RAIZ, p), 'utf8'))

describe('marketplace do Claude Code', () => {
  const m = ler('.claude-plugin/marketplace.json')

  it('tem nome, dono e cada plugin aponta para uma pasta do repositório', () => {
    expect(m.name).toMatch(/^[a-z0-9-]+$/)
    expect(m.owner.name).toBeTruthy()
    expect(m.plugins.length).toBeGreaterThan(0)
    for (const p of m.plugins) {
      expect(p.source).toMatch(/^\.\/plugins\/[a-z0-9-]+$/)
      const dir = join(RAIZ, p.source)
      expect(existsSync(dir), p.source).toBe(true)
      const manifesto = JSON.parse(readFileSync(join(dir, '.claude-plugin', 'plugin.json'), 'utf8'))
      expect(manifesto.name).toBe(p.name)
      expect(manifesto.license).toBe('MIT')
    }
  })

  const CONECTOR = join(RAIZ, 'plugins', 'specialist-agent', 'bin', 'conector.mjs')

  it('o plugin só liga o conector MCP do pacote do npm, o mesmo da ajuda do terminal, pelo lançador', async () => {
    const mcp = ler('plugins/specialist-agent/.mcp.json')
    expect(mcp).toEqual({ mcpServers: { 'specialist-agent': { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/bin/conector.mjs'] } } })
    const { comandoDoConector } = (await import(pathToFileURL(CONECTOR).href)) as { comandoDoConector: (p?: string) => { comando: string; args: string[] } }
    expect(comandoDoConector('win32')).toEqual({ comando: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp'] })
    for (const p of ['linux', 'darwin']) expect(comandoDoConector(p)).toEqual({ comando: 'npx', args: ['-y', 'specialist-agent', 'mcp'] })
    expect(readFileSync(join(RAIZ, 'packages', 'cli', 'src', 'help.ts'), 'utf8')).toContain('npx -y ${CLI} mcp')
    expect(ler('packages/cli/package.json').name).toBe('specialist-agent')
  })

  // A fake npx at the start of PATH: the launcher has to pass on the arguments, the output and the exit code.
  it('o lançador abre o npx do sistema e sai com o código dele', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sa-conector-'))
    if (process.platform === 'win32') writeFileSync(join(dir, 'npx.cmd'), '@echo off\r\necho ARGS %*\r\nexit /b 7\r\n')
    else {
      writeFileSync(join(dir, 'npx'), '#!/bin/sh\necho "ARGS $@"\nexit 7\n')
      chmodSync(join(dir, 'npx'), 0o755)
    }
    const chave = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') ?? 'PATH'
    const r = spawnSync(process.execPath, [CONECTOR], { encoding: 'utf8', env: { ...process.env, [chave]: dir + delimiter + (process.env[chave] ?? '') }, timeout: 30000 })
    expect(r.stdout).toContain('ARGS -y specialist-agent mcp')
    expect(r.status).toBe(7)
  }, 30000)
})
