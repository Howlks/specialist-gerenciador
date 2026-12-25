// The connectors of the AIs that write them their own way (OpenCode: `environment` and one list as the command;
// Antigravity: `serverUrl`; Gemini CLI: `httpUrl`) keep their secrets out of what the terminal and the connector answer,
// enabled and in the library.
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Ai } from 'specialist-context'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { budgetTools } from '../src/mcp/budget-tools.ts'
import { contextTools } from '../src/mcp/context-tools.ts'
import { createFakeHome, write } from './small-home.ts'

const MAIN = join(import.meta.dirname, '..', 'src', 'main.ts')
const SECRET = 'Zq7Canary9Kx4Wv2Lm8Pt'
const env = { API_TOKEN: SECRET }
const headers = { Authorization: `Bearer ${SECRET}` }
const url = `http://example.com/mcp?api_key=${SECRET}`
const args = ['-y', 'some-mcp', '--token', SECRET, `--api-key=${SECRET}`]
const local = { command: 'npx', args, env }

/** Each AI's file in the home and its two connectors, one of each kind, as that AI writes them. */
const FILES: Record<string, [file: string, key: string, local: object, remote: object]> = {
  antigravity: ['.gemini/config/mcp_config.json', 'mcpServers', local, { serverUrl: url, headers }],
  vscode: ['.copilot/mcp-config.json', 'mcpServers', { type: 'local', ...local }, { type: 'http', url, headers }],
  'gemini-cli': ['.gemini/settings.json', 'mcpServers', local, { httpUrl: url, headers }],
  windsurf: ['.codeium/windsurf/mcp_config.json', 'mcpServers', local, { serverUrl: url, headers }],
  opencode: ['.config/opencode/opencode.json', 'mcp', { type: 'local', command: ['npx', ...args], environment: env }, { type: 'remote', url, headers }],
}

describe('secrets of the connectors of the other AIs', { timeout: 180000 }, () => {
  it.each(Object.keys(FILES) as Ai[])('%s: no command and no answer shows them', (ai) => {
    const h = createFakeHome()
    const [file, key, one, two] = FILES[ai]!
    const ctl = createContextController({ home: h.home, project: h.project, env: {}, os: 'linux', catalog: null })
    mkdirSync(ctl.folder(ai), { recursive: true })
    write(join(h.home, file), JSON.stringify({ [key]: { here: one, there: two } }))
    const own = { SA_LANG: 'en', SPECIALIST_LANG: '', NO_COLOR: '1', HOME: h.home, USERPROFILE: h.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', COPILOT_HOME: '', GEMINI_CLI_HOME: '', OPENCODE_CONFIG_DIR: '', XDG_CONFIG_HOME: '', APPDATA: '', SPECIALIST_CATALOG_URL: '', SA_NO_NET: '1' }
    const run = (...words: string[]) => {
      const p = spawnSync(process.execPath, [MAIN, ...words], { encoding: 'utf8', env: { ...process.env, ...own }, cwd: h.project, timeout: 60000 })
      return p.stdout + p.stderr
    }
    const answers = () => {
      const rules = () => ({ sources: [], byId: {} })
      const tools = contextTools(() => ctl, () => ai, rules) as Record<string, (a: Record<string, unknown>) => unknown>
      return JSON.stringify([tools.find_skills!({ task: 'here there some-mcp' }), ...ctl.items(ai).map((i) => tools.load_skill!({ id: i.id })), budgetTools(() => ctl, () => ai, rules).context_status()])
    }
    const shown = () => ({
      context: run('context', '--ai', ai),
      list: run('library', 'list', '--ai', ai),
      report: run('report'),
      json: run('report', '--json'),
      answers: answers(),
    })
    const live = shown()
    expect(live.context).toContain('here')
    expect(live.context).toContain('there')
    // The report says where each secret is, never its value.
    const { signals } = JSON.parse(live.json.slice(live.json.indexOf('{'), live.json.lastIndexOf('}') + 1)) as { signals: { kind: string; ai: string; item: string; field?: string }[] }
    const found = signals.filter((s) => s.ai === ai).map((s) => `${s.kind} ${s.item} ${s.field ?? ''}`.trim())
    expect(found).toEqual(expect.arrayContaining(['secret here args', 'secret here env.API_TOKEN', 'secret there url', 'secret there headers.Authorization', 'http there']))
    const results = ctl.store(ctl.items(ai).filter((i) => i.kind === 'mcp' && i.manageable).map((i) => i.id), { ai, noRouter: true })
    expect(results.flatMap((r) => r.errors)).toEqual([])
    const kept = shown()
    expect(kept.list).toContain('here')
    for (const [where, text] of [...Object.entries(live), ...Object.entries(kept)]) expect(text.includes(SECRET), `${ai} ${where}`).toBe(false)
  })
})
