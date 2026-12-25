// `context --tools`, the profile result and `activate_profile` with a profile that keeps only some tools of a connector
// (per-tool-profile.md R15 to R17), through the real terminal on a fake home.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { measurementKey, measurementsToDisk } from 'specialist-context'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { refusesRemoveAll } from '../src/agent/installation.ts'
import { checkFlags, parseArgs } from '../src/args.ts'
import { profile } from '../src/commands/profile.ts'
import { contextTools } from '../src/mcp/context-tools.ts'
import { prune } from '../src/mcp/tools.ts'
import { createFakeHome, snapshot, write } from './small-home.ts'
import { asShown } from '@specialist-agent/core/test/as-shown'

/** No team policy on this computer. */
const NO_RULES = () => ({ sources: [], byId: {} })

const MAIN = join(import.meta.dirname, '..', 'src', 'main.ts')
const PLAYWRIGHT = { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] }

function home() {
  const h = createFakeHome()
  const root = join(h.home, '.specialist-agent')
  const tools = ['browser_navigate', 'browser_click', 'browser_pdf_save'].map((name) => ({ name, description: `Does ${name}` }))
  // By hand, with no final line break and a person's rule: `--restore` gives back these same bytes.
  write(join(h.home, '.claude', 'settings.json'), '{ "permissions": {"deny": [ "Read(./.env)" ]} }')
  write(join(h.home, '.claude.json'), JSON.stringify({ mcpServers: { playwright: PLAYWRIGHT, postgres: { type: 'stdio', command: 'npx', args: ['-y', 'postgres-mcp'] } } }))
  write(join(h.home, '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' } } }))
  write(join(root, 'profiles.json'), JSON.stringify({ version: 1, router: false, profiles: { shots: { name: 'Shots', keywords: ['zzz'], tools: { playwright: ['browser_navigate', 'gone'], postgres: ['query'], figma: ['get'] } } } }))
  write(join(root, 'mcp-measurements.json'), JSON.stringify(measurementsToDisk({ [measurementKey(PLAYWRIGHT)]: { at: '2026-12-25T00:00:00.000Z', tools } })))
  const run = (lang: 'pt' | 'en', ...args: string[]) => {
    const env = { ...process.env, NO_COLOR: '1', SA_LANG: lang, SPECIALIST_LANG: '', HOME: h.home, USERPROFILE: h.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', GEMINI_CLI_HOME: '', OPENCODE_CONFIG_DIR: '', XDG_CONFIG_HOME: '', ENABLE_TOOL_SEARCH: '', SPECIALIST_CATALOG_URL: '' }
    const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: h.project, timeout: 60000 })
    return { code: p.status, out: p.stdout + p.stderr, flat: (p.stdout + p.stderr).replace(/\s+/g, ' ') }
  }
  const ctl = () => createContextController({ home: h.home, project: h.project, env: {}, os: 'linux', catalog: null })
  /** `profile` in Portuguese with a yes to its question, which a spawned terminal has nobody to answer. */
  const confirmed = async (args: string[], flags: Record<string, string | true> = {}) => {
    vi.stubEnv('SA_LANG', 'pt')
    const lines: string[] = []
    const log = vi.spyOn(console, 'log').mockImplementation((s = '') => void lines.push(String(s)))
    try {
      const code = await profile(ctl(), args, flags, { policy: NO_RULES, asking: { confirm: async () => true, inWindow: async () => false } })
      return { code, flat: lines.join('\n').replace(/\s+/g, ' ') }
    } finally {
      log.mockRestore()
      vi.unstubAllEnvs()
    }
  }
  return { h, root, run, ctl, confirmed }
}

describe('a profile with tools in the terminal', { timeout: 120000 }, () => {
  it('works in the other AIs, and says why a connector stays whole', async () => {
    const { h, run, confirmed } = home()
    const file = join(h.home, '.gemini', 'settings.json')
    const text = JSON.stringify({ mcpServers: { playwright: PLAYWRIGHT } })
    write(file, text)
    write(join(h.home, '.config', 'opencode', 'opencode.json'), JSON.stringify({ mcp: { playwright: { type: 'local', command: ['npx', '@playwright/mcp@latest'] } }, permission: { playwright_browser_click: 'ask' } }))
    expect((await confirmed(['shots'], { ai: 'gemini-cli' })).code).toBe(0)
    expect(readFileSync(file, 'utf8')).toContain('"includeTools": ["browser_navigate"]')
    expect(run('en', 'context', '--ai', 'gemini-cli').out).toMatch(/playwright 1\/3/)
    expect((await confirmed([], { restore: true, ai: 'gemini-cli' })).code).toBe(0)
    expect(readFileSync(file, 'utf8')).toBe(text)
    expect(run('en', 'profile', 'shots', '--dry-run', '--ai', 'opencode').flat).toContain('the file of OpenCode already has permissions of yours for its tools')
    expect(run('pt', 'profile', 'shots', '--dry-run', '--ai', 'opencode').flat).toContain('o arquivo do OpenCode já tem permissões suas para as ferramentas dele')
  })

  it('context --tools: a line per tool, before and after the profile, not measured and unknown', async () => {
    const { run, confirmed } = home()
    expect(() => parseArgs(['context', '--tools'])).toThrow(/--tools/)
    expect(() => checkFlags('profile', { tools: 'x' })).toThrow(/--tools/)
    const before = run('pt', 'context', '--tools', 'playwright')
    expect(before.code).toBe(0)
    expect(before.out).toMatch(/browser_click\s+ligada/)
    expect(before.out).toContain('Ligadas 3 de 3')
    expect(before.out).toContain('o ganho é pequeno')
    expect((await confirmed(['shots'])).code).toBe(0)
    const after = run('en', 'context', '--tools', 'Playwright')
    expect(after.out).toMatch(/browser_navigate\s+on/)
    expect(after.out).toMatch(/browser_click\s+off/)
    expect(after.out).toContain('On 1 of 3')
    expect(run('pt', 'context', '--ai', 'claude').out).toMatch(/playwright 1\/3/)
    expect(run('pt', 'context', '--tools', 'figma').out).toContain('context --measure')
    const missing = run('pt', 'context', '--tools', 'nope')
    expect(missing.code).toBe(1)
    expect(missing.out).toContain('Não achei "nope"')
  })

  it('the profile says what leaves, what it did not find and what stays whole; --restore gives the files back', async () => {
    const { h, run, confirmed } = home()
    const photo = () => Object.fromEntries(Object.entries(snapshot(h.root)).filter(([f]) => !f.startsWith('home/.specialist-agent') && !f.endsWith('.sa-bak')))
    const before = photo()
    const dry = run('pt', 'profile', 'shots', '--dry-run')
    expect(dry.flat).toContain('playwright: ficam 1 de 3 (browser_navigate)')
    expect(dry.flat).toMatch(/Desliga: browser_click \(~\d+\), browser_pdf_save \(~\d+\)/)
    expect(dry.flat).toContain('playwright não tem: gone')
    expect(dry.flat).toMatch(/postgres fica inteiro \(~\d+ tokens\): ainda não medido/)
    expect(photo()).toEqual(before)
    expect(run('en', 'profile', 'shots', '--ai', 'cursor', '--dry-run').flat).toMatch(/figma stays whole \(.*\): Cursor does not filter tools/)
    expect(run('en', 'profile', 'shots', '--explain').flat).toContain('settings.json')
    await confirmed(['shots'])
    expect((await confirmed([], { restore: true })).flat).toContain('voltam todas as que o perfil tinha desligado')
    expect(photo()).toEqual(before)
  })

  it('activate_profile returns filtered and unfiltered, changes nothing, and compact mode drops them when empty', () => {
    const { h, ctl } = home()
    const before = snapshot(h.root)
    const reply = contextTools(ctl, () => 'claude', NO_RULES).activate_profile({ name: 'shots' }) as Record<string, unknown>
    expect(reply.filtered).toEqual([{ connector: 'playwright', enabled: 1, total: 3 }])
    expect(reply.unfiltered).toEqual([{ connector: 'postgres', reason: 'not-measured' }])
    expect(snapshot(h.root)).toEqual(before)
    const plain = prune(contextTools(ctl, () => 'claude', NO_RULES).activate_profile({ name: 'web' })) as Record<string, unknown>
    expect(plain).not.toHaveProperty('filtered')
    expect(plain).not.toHaveProperty('unfiltered')
  })

  it('uninstall --all-data refuses while a profile keeps tools off: the note is the way back', () => {
    const { root, ctl } = home()
    const paths = { root } as Parameters<typeof refusesRemoveAll>[0]
    asShown(ctl()).applyProfile('shots', 'claude')
    expect(refusesRemoveAll(paths)).toContain('tool-filters.json')
    asShown(ctl()).restore('claude')
    expect(refusesRemoveAll(paths)).not.toContain('tool-filters.json')
  })
})