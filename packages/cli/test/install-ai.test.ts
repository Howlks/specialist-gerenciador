// install --ai (manager/manage-cursor-and-codex.md R13, R16): the real terminal with a fake home folder. Only connector
// items with an address run with --yes here: their plan has a single step, which writes the AI's file in the fake home.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { createFakeHome, snapshot } from '../../core/test/fake-home.ts'
import { tempFolder } from './temp-folder.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')

function run(home: string, cwd: string, ...args: string[]) {
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: 'pt', HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd, timeout: 60000 })
  return { code: p.status, out: p.stdout, err: p.stderr }
}

describe('install --ai', { timeout: 120000 }, () => {
  it('--dry-run shows the destination and the AI of each item, and changes nothing', () => {
    const f = createFakeHome()
    const before = snapshot(f.home)
    const r = run(f.home, f.project, 'install', 'supabase-mcp', 'superpowers', '--ai', 'cursor', '--dry-run')
    expect(r.code).toBe(0)
    expect(r.out).toContain('Destino: Cursor')
    expect(r.out).toMatch(/Supabase MCP {2}supabase-mcp · Cursor/)
    expect(r.out).toContain('registra o conector supabase no Cursor: https://mcp.supabase.com/mcp')
    expect(r.out).toMatch(/superpowers · Cursor: Sem receita para o Cursor: só no Claude Code/i)
    expect(r.out).not.toContain('Claude Code ✗')
    expect(snapshot(f.home)).toEqual(before)
    expect(run(f.home, f.project, 'install', 'supabase-mcp', '--dry-run').out).toContain('Destino: Claude Code')
  })

  it('only Antigravity in ~/.gemini: Gemini CLI is missing, and the message says what was looked for', () => {
    const home = join(tempFolder('sa-so-antigravity-'), 'home')
    mkdirSync(join(home, '.gemini', 'config'), { recursive: true })
    const pt = run(home, home, 'install', 'supabase-mcp', '--ai', 'gemini-cli', '--dry-run')
    expect(pt.code).toBe(1)
    expect(pt.err.replace(/\s+/g, ' ')).toContain('só tem arquivos do Antigravity: procurei settings.json e oauth_creds.json nela e não achei nenhum dos dois')
    expect(pt.err).not.toContain('não achei a pasta')
    const en = run(home, home, 'remove', 'supabase', '--ai', 'gemini-cli', '--lang', 'en')
    expect(en.code).toBe(1)
    expect((en.out + en.err).replace(/\s+/g, ' ')).toContain("has only Antigravity's files: settings.json and oauth_creds.json were looked for in it and neither was found")
    expect(run(home, home, 'install', 'supabase-mcp', '--ai', 'antigravity', '--dry-run').code).toBe(0)
  })

  it('all is a usage error and a missing AI exits with 1 before the plan, with its folder', () => {
    const f = createFakeHome()
    const all = run(f.home, f.project, 'install', 'supabase-mcp', '--ai', 'all', '--dry-run')
    expect(all.code).toBe(1)
    expect(all.err).toContain('uma IA de cada vez')
    const bare = join(tempFolder('sa-sem-ia-'), 'home')
    mkdirSync(bare, { recursive: true })
    const missing = run(bare, bare, 'install', 'supabase-mcp', '--ai', 'cursor', '--dry-run')
    expect(missing.code).toBe(1)
    expect(missing.err).toContain('O Cursor não está neste computador')
    expect(missing.err).toContain('.cursor')
    expect(missing.out).not.toContain('Plano de instalação')
    // With --os the plan is a simulation: presence is not checked.
    expect(run(bare, bare, 'install', 'supabase-mcp', '--ai', 'cursor', '--dry-run', '--os', 'linux').code).toBe(0)
  })

  it('--yes registers the connector in Cursor and Codex, and an existing key stays as it is', () => {
    const f = createFakeHome()
    const claudeJson = readFileSync(join(f.home, '.claude.json'), 'utf8')
    const cursor = run(f.home, f.project, 'install', 'supabase-mcp', '--ai', 'cursor', '--yes')
    expect(cursor.code).toBe(0)
    expect(cursor.out).toContain('Registrei supabase em')
    const mcp = JSON.parse(readFileSync(join(f.home, '.cursor', 'mcp.json'), 'utf8'))
    expect(mcp.mcpServers).toEqual({ figma: { url: 'https://mcp.figma.com/mcp' }, supabase: { url: 'https://mcp.supabase.com/mcp' } })

    const again = run(f.home, f.project, 'install', 'supabase-mcp', '--ai', 'cursor', '--yes')
    expect(again.code).toBe(0)
    expect(again.out).toContain('supabase já existe em')

    const codex = run(f.home, f.project, 'install', 'supabase-mcp', '--ai', 'codex', '--yes')
    expect(codex.code).toBe(0)
    const toml = readFileSync(join(f.home, '.codex', 'config.toml'), 'utf8')
    expect(toml).toContain('[mcp_servers.supabase]')
    expect(toml).toContain('url = "https://mcp.supabase.com/mcp"')
    expect(toml).toContain('[mcp_servers.blender]')

    // Claude Code is not touched, and the registration is the person's: the library's manifest does not list it.
    expect(readFileSync(join(f.home, '.claude.json'), 'utf8')).toBe(claudeJson)
    const manifest = join(f.home, '.specialist-agent', 'library', 'manifest.json')
    if (existsSync(manifest)) expect(readFileSync(manifest, 'utf8')).not.toContain('supabase')
  })
})
