// --ai with Antigravity, VS Code, Gemini CLI, Windsurf and OpenCode (more-ais-and-manifest.md R1, R14, R17): the real
// terminal on a fake home folder. The only installs that run are of one connector by address, a single write there.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { TABLE_AIS, type TableAi } from 'specialist-context'
import { describe, expect, it } from 'vitest'
import { loadCliCatalog } from '../src/context.ts'
import { tempFolder } from './temp-folder.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
/** An item of kind `agent` of the catalog. */
const AGENT = loadCliCatalog().catalog.items.find((m) => m.kind === 'agent')!.id
const WIN = process.platform === 'win32'
const DEVIN = WIN ? 'AppData/Roaming/devin' : '.config/devin'

const FACTS: Record<TableAi, { name: string; skills: string; file: string; agent: string }> = {
  antigravity: { name: 'Antigravity', skills: '.gemini/config/skills', file: '.gemini/config/mcp_config.json', agent: 'antigravity' },
  vscode: { name: 'VS Code (Copilot)', skills: '.copilot/skills', file: '.copilot/mcp-config.json', agent: 'github-copilot' },
  'gemini-cli': { name: 'Gemini CLI', skills: '.gemini/skills', file: '.gemini/settings.json', agent: 'gemini-cli' },
  windsurf: { name: 'Windsurf (Devin Desktop)', skills: `${DEVIN}/skills`, file: `${DEVIN}/mcp_config.json`, agent: 'universal' },
  opencode: { name: 'OpenCode', skills: '.config/opencode/skills', file: '.config/opencode/opencode.json', agent: 'opencode' },
}

const skill = (name: string, description: string) => `---\nname: ${name}\ndescription: ${description}\n---\n\nDo it.\n`

function write(file: string, content: string | object) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`)
}

/** Every file under a folder with its text, to prove nothing changed. */
const snapshot = (dir: string) =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name))
      .sort()
      .map((p) => [p, readFileSync(p, 'utf8')]),
  )

function setup(ai: TableAi) {
  const root = tempFolder('sa-more-ais-cli-')
  const home = join(root, 'home')
  const cwd = join(root, 'project')
  mkdirSync(join(cwd, '.git'), { recursive: true })
  write(join(home, FACTS[ai].file), {})
  write(join(home, FACTS[ai].skills, 'own', 'SKILL.md'), skill('own', 'Its own skill.'))
  const env = { ...process.env, NO_COLOR: '1', SA_LANG: 'pt', HOME: home, USERPROFILE: home, APPDATA: join(home, 'AppData', 'Roaming'), CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', GEMINI_CLI_HOME: '', OPENCODE_CONFIG_DIR: '', XDG_CONFIG_HOME: '', SPECIALIST_CATALOG_URL: '' }
  const run = (...args: string[]) => {
    const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd, timeout: 60000 })
    return { code: p.status, out: p.stdout.replace(/\s+/g, ' '), err: p.stderr }
  }
  return { home, run }
}

describe.each(TABLE_AIS)('--ai %s', { timeout: 180000 }, (ai) => {
  const f = FACTS[ai]

  it('install shows the plan without changing anything, registers a connector, and remove takes it out', () => {
    const { home, run } = setup(ai)
    const before = snapshot(home)
    const dry = run('install', 'supabase-mcp', 'emil', '--ai', ai, '--dry-run')
    expect(dry.err).toBe('')
    expect(dry.code).toBe(0)
    expect(dry.out).toContain(`Destino: ${f.name}`)
    expect(dry.out).toContain(`-a ${f.agent} -g -y`)
    expect(snapshot(home)).toEqual(before)

    expect(run('install', 'supabase-mcp', '--ai', ai, '--yes').code).toBe(0)
    expect(readFileSync(join(home, f.file), 'utf8')).toContain('https://mcp.supabase.com/mcp')
    expect(run('install', 'supabase-mcp', '--ai', ai, '--yes').out).toContain('supabase já existe em')

    const removed = run('remove', 'supabase', 'own', '--ai', ai, '--yes')
    expect(removed.code).toBe(0)
    expect(removed.out).toContain(`Vale numa sessão nova do ${f.name}.`)
    expect(readFileSync(join(home, f.file), 'utf8')).not.toContain('supabase')
    expect(existsSync(join(home, f.skills, 'own'))).toBe(false)
    expect(existsSync(join(home, '.specialist-agent', 'removed', ai, 'mcp'))).toBe(true)
  })

  it('a skill where the install puts it is listed, stored, returned and removed', () => {
    const { home, run } = setup(ai)
    const folder = join(home, ai === 'antigravity' ? f.skills : '.agents/skills')
    write(join(folder, 'installed', 'SKILL.md'), skill('installed', 'What the install left.'))
    expect(run('context', '--ai', ai).out).toMatch(/skill installed \S*\s?ligado/)
    expect(run('library', 'store', 'installed', '--ai', ai).code).toBe(0)
    expect(existsSync(join(folder, 'installed'))).toBe(false)
    expect(run('library', 'return', 'installed', '--ai', ai).code).toBe(0)
    expect(existsSync(join(folder, 'installed', 'SKILL.md'))).toBe(true)
    expect(run('remove', 'installed', '--ai', ai, '--yes').code).toBe(0)
    expect(existsSync(join(folder, 'installed'))).toBe(false)
  })

  it('an agent item is left out with the reason', () => {
    const { home, run } = setup(ai)
    const before = snapshot(home)
    const r = run('install', AGENT, '--ai', ai, '--yes')
    expect(r.code).toBe(0)
    expect(r.out).toContain(`Sem receita para o ${f.name}: só no Claude Code`)
    expect(snapshot(home)).toEqual(before)
  })

  it('context lists it and library stores and returns it', () => {
    const { home, run } = setup(ai)
    const context = run('context', '--ai', ai)
    expect(context.code).toBe(0)
    expect(context.out).toContain(f.name)
    expect(context.out).toContain('own')
    expect(run('library', 'store', 'own', '--ai', ai).code).toBe(0)
    expect(existsSync(join(home, f.skills, 'own'))).toBe(false)
    expect(run('library', 'return', 'own', '--ai', ai).code).toBe(0)
    expect(existsSync(join(home, f.skills, 'own', 'SKILL.md'))).toBe(true)
  })
})