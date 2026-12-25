// Profile requests from the terminal and the connector (core/profile-requests.md): a fake agent on a fake state, and a fake
// home. No real window, agent or AI folder is touched.
import type { Ai } from 'specialist-context'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import type { ProfileRequest } from '@specialist-agent/manager/shared/types'
import { askProfile } from '../src/agent/open.ts'
import { agentPaths } from '../src/agent/paths.ts'
import { profile, type ProfileConfirm } from '../src/commands/profile.ts'
import { loadCliCatalog } from '../src/context.ts'
import { createTools } from '../src/mcp/tools.ts'
import { createFakeHome, snapshot, write } from './small-home.ts'
import { tempFolder } from './temp-folder.ts'
import { asShown } from '@specialist-agent/core/test/as-shown'

process.env.SA_LANG = 'pt'
const { catalog } = loadCliCatalog()
const TOKEN = 'x'.repeat(40)
const servers: Server[] = []

afterEach(() => {
  vi.restoreAllMocks()
  for (const s of servers.splice(0)) s.close()
})

/** An agent that answers /api/request with `status` and `body`, and the state file that names it. */
async function fakeAgent(status: number, body: unknown, pid = process.pid) {
  const got: { url?: string; auth?: string; body: unknown }[] = []
  const s = createServer((req, res) => {
    res.setHeader('content-type', 'application/json')
    if (req.url === '/health') return res.end(JSON.stringify({ app: 'specialist-agent', version: '9.9.9', pid }))
    let text = ''
    req.on('data', (p) => (text += p))
    req.on('end', () => {
      got.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(text) })
      res.writeHead(status)
      res.end(JSON.stringify(body))
    })
  })
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok))
  servers.push(s)
  const c = agentPaths('linux', tempFolder('sa-cli-request-'))
  mkdirSync(c.root, { recursive: true })
  writeFileSync(c.state, JSON.stringify({ port: (s.address() as AddressInfo).port, pid: process.pid, token: TOKEN }))
  return { c, got }
}

function setup() {
  const h = createFakeHome()
  const ctl = createContextController({ home: h.home, project: h.project, env: {}, os: 'linux', catalog })
  const lines: string[] = []
  vi.spyOn(console, 'log').mockImplementation((s = '') => void lines.push(String(s)))
  const sent: ProfileRequest[] = []
  const questions: string[] = []
  const asking = (o: { window?: boolean; yes?: boolean | (() => boolean) } = {}): ProfileConfirm => ({
    inWindow: async (r) => (sent.push(r), !!o.window),
    confirm: o.yes === undefined ? null : async (q) => (questions.push(q), typeof o.yes === 'function' ? o.yes() : o.yes!),
  })
  // The policy of this computer does not count here.
  const run = (args: string[], flags: Record<string, string | true>, o?: Parameters<typeof asking>[0]) => profile(ctl, args, flags, { policy: () => ({ sources: [] }) as never, asking: asking(o) })
  return { h, ctl, lines, sent, questions, run, photo: () => snapshot(h.root) }
}

/** A Claude Code session whose cache is still warm. */
const session = (home: string, tokens: number) =>
  write(join(home, '.claude', 'projects', 'p', 'a.jsonl'), JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), cwd: '/work/shop', message: { usage: { input_tokens: tokens } } }) + '\n')

describe('the request to the agent (R1, R3)', () => {
  const request: ProfileRequest = { profile: { id: 'video', ai: 'claude' } }

  it('is true only when a window shows it, and carries only the id and the AI', async () => {
    const { c, got } = await fakeAgent(200, { ok: true, window: true })
    expect(await askProfile(c, request)).toBe(true)
    expect(got).toEqual([{ url: '/api/request', auth: `Bearer ${TOKEN}`, body: request }])
  })

  it('no window, a refusal, an older agent, no agent and a port of another process are false', async () => {
    expect(await askProfile((await fakeAgent(200, { ok: true, window: false })).c, request)).toBe(false)
    expect(await askProfile((await fakeAgent(200, { ok: true })).c, request)).toBe(false)
    expect(await askProfile((await fakeAgent(400, { error: 'ids', window: true })).c, request)).toBe(false)
    expect(await askProfile(agentPaths('linux', tempFolder('sa-cli-request-')), request)).toBe(false)
    const other = await fakeAgent(200, { ok: true, window: true }, process.pid + 1)
    expect(await askProfile(other.c, request)).toBe(false)
    expect(other.got).toEqual([])
  })
})

describe('profile <name> and profile --restore in the terminal (R3, R5)', () => {
  it('with a window, sends the request, changes nothing and does not ask', async () => {
    const s = setup()
    const before = s.photo()
    expect(await s.run(['video'], {}, { window: true, yes: true })).toBe(0)
    expect(s.sent).toEqual([{ profile: { id: 'video', ai: 'claude' } }])
    expect(s.questions).toEqual([])
    expect(s.lines.join('\n')).toContain('Confirme na janela do Specialist Agent')
    expect(s.photo()).toEqual(before)
    asShown(s.ctl).applyProfile('video', 'claude')
    const applied = s.photo()
    expect(await s.run([], { restore: true }, { window: true, yes: true })).toBe(0)
    expect(s.sent.at(-1)).toEqual({ restore: { ai: 'claude' } })
    expect(s.photo()).toEqual(applied)
  })

  it('--dry-run neither sends nor asks', async () => {
    const s = setup()
    const before = s.photo()
    expect(await s.run(['video'], { dryRun: true }, { window: true, yes: true })).toBe(0)
    expect([s.sent, s.questions]).toEqual([[], []])
    expect(s.lines.join('\n')).toMatch(/Guarda \(\d+\)/)
    expect(s.photo()).toEqual(before)
  })

  it('without a window, shows the plan and asks: no changes nothing, yes applies, and --restore asks too', async () => {
    const s = setup()
    const before = s.photo()
    expect(await s.run(['video'], {}, { yes: false })).toBe(0)
    expect(s.questions).toEqual(['  Aplicar agora? [s/N] '])
    expect(s.lines.join('\n')).toMatch(/Guarda \(\d+\)[\s\S]*Cancelado\. Nada mudou\./)
    expect(s.photo()).toEqual(before)
    expect(await s.run(['video'], {}, { yes: true })).toBe(0)
    expect(s.ctl.library.read().profiles.claude!.active).toBe('video')
    const applied = s.photo()
    expect(await s.run([], { restore: true }, { yes: false })).toBe(0)
    expect(s.photo()).toEqual(applied)
    expect(await s.run([], { restore: true }, { yes: true })).toBe(0)
    expect(s.ctl.library.read().profiles).toEqual({})
    // Nothing to go back to: no request and no question.
    const asked = [s.sent.length, s.questions.length]
    expect(await s.run([], { restore: true }, { window: true, yes: true })).toBe(0)
    expect([s.sent.length, s.questions.length]).toEqual(asked)
  })

  it('without an interactive terminal, exits with 1 and nothing changes', async () => {
    const s = setup()
    const before = s.photo()
    expect(await s.run(['video'], {})).toBe(1)
    expect(s.lines.join('\n')).toContain('Preciso de um terminal interativo')
    expect(s.photo()).toEqual(before)
  })

  it('--ai all with more than one AI asks here, once, for all of them', async () => {
    const s = setup()
    expect(await s.run(['video'], { ai: 'all' }, { window: true, yes: true })).toBe(0)
    expect(s.sent).toEqual([])
    expect(s.questions).toHaveLength(1)
    expect(Object.keys(s.ctl.library.read().profiles).length).toBeGreaterThan(1)
  })

  it('an item installed while the question was open stops the change', async () => {
    const s = setup()
    const install = () => (write(join(s.h.home, '.claude', 'skills', 'late-one', 'SKILL.md'), '---\nname: late-one\ndescription: Taxes.\n---\n'), true)
    expect(await s.run(['video'], {}, { yes: install })).toBe(1)
    expect(s.lines.join('\n')).toContain('mudaram enquanto você decidia')
    expect(s.ctl.library.read().profiles).toEqual({})
  })

  it('the plan carries the cache warning of the open Claude Code sessions, and only there', async () => {
    const s = setup()
    await s.run(['video'], { dryRun: true })
    expect(s.lines.join('\n')).not.toContain('sem o cache')
    session(s.h.home, 43210)
    await s.run(['video'], { dryRun: true })
    expect(s.lines.join('\n').replace(/\s+/g, ' ')).toContain('1 sessão aberta no Claude Code: a mudança faz reler até 43.210 tokens uma vez, sem o cache.')
    s.lines.length = 0
    await s.run(['web'], { dryRun: true, ai: 'cursor' })
    expect(s.lines.join('\n')).not.toContain('sem o cache')
  })
})

describe('activate_profile and restore_profile in the connector (R4, R5)', () => {
  const tools = (s: ReturnType<typeof setup>, ai: Ai | null = 'claude') => {
    const request = vi.fn(async () => true)
    return { request, t: createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), controller: () => s.ctl, ai: () => ai, request }) }
  }

  it('return the plan and the command, send nothing and leave the home unchanged', async () => {
    const s = setup()
    const { t, request } = tools(s)
    const before = s.photo()
    expect(await t.restore_profile!({})).toMatchObject({ active: false })
    const r = (await t.activate_profile!({ name: 'video' })) as Record<string, unknown>
    expect(r).toMatchObject({ profile: 'video', command: 'specialist-agent profile video --ai claude' })
    expect(r.openSessions).toBeUndefined()
    expect(s.photo()).toEqual(before)
    asShown(s.ctl).applyProfile('video', 'claude')
    session(s.h.home, 5000)
    const applied = s.photo()
    const back = (await t.restore_profile!({})) as Record<string, unknown>
    expect(back).toMatchObject({ active: true, command: 'specialist-agent profile --restore --ai claude', openSessions: { count: 1, tokens: 5000 }, notice: expect.stringMatching(/^Nothing was changed\..*openSessions/) })
    expect((back.enabled as string[]).length).toBeGreaterThan(0)
    expect(await t.activate_profile!({ name: 'data' })).toMatchObject({ openSessions: { count: 1, tokens: 5000 } })
    expect(s.photo()).toEqual(applied)
    expect(request).not.toHaveBeenCalled()
  })

  it.each([
    ['antigravity', '.gemini/config'],
    ['vscode', '.copilot'],
    ['gemini-cli', '.gemini'],
    ['windsurf', '.config/devin'],
    ['opencode', '.config/opencode'],
  ] as const)('%s: the profile, going back, the context and the rule command are its own', async (ai, folder) => {
    const s = setup()
    write(join(s.h.home, folder, 'skills', 'taxes', 'SKILL.md'), `---\nname: taxes\ndescription: ${'Fills in the yearly tax form. '.repeat(20)}\n---\n`)
    // The settings file is what says that these AIs are on the computer.
    write(join(s.h.home, folder, ai === 'opencode' ? 'opencode.json' : ai === 'gemini-cli' ? 'settings.json' : ai === 'vscode' ? 'mcp-config.json' : 'mcp_config.json'), '{}\n')
    s.ctl.setBudget(ai, 5)
    const { t } = tools(s, ai)
    const before = s.photo()
    expect(await t.context_status!({})).toMatchObject({ ai, budget: { tokens: 5, source: 'profiles' }, usageDays: null, proposal: { command: expect.stringMatching(new RegExp(`^specialist-agent library store .*taxes.* --ai ${ai}$`)) } })
    expect(await t.activate_profile!({ name: 'video' })).toMatchObject({ profile: 'video', stored: 1, command: `specialist-agent profile video --ai ${ai}` })
    expect(await t.restore_profile!({})).toMatchObject({ active: false })
    expect(s.photo()).toEqual(before)
    expect(await s.run(['video'], { ai }, { yes: true })).toBe(0)
    expect(await t.restore_profile!({})).toMatchObject({ active: true, profile: 'video', enabled: [expect.stringContaining('taxes')], command: `specialist-agent profile --restore --ai ${ai}` })
    expect(await t.context_status!({})).toMatchObject({ profile: 'video', library: { items: 1 } })
    expect(await s.run([], { restore: true, ai }, { yes: true })).toBe(0)
    expect(existsSync(join(s.h.home, folder, 'skills', 'taxes', 'SKILL.md'))).toBe(true)
  })

  it('an unknown client gets the list of clients', async () => {
    expect(await tools(setup(), null).t.restore_profile!({})).toMatchObject({ error: expect.stringMatching(/claude-code/) })
  })
})
