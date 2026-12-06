// The "Hooks e permissões" tab of Installed (spec manager/hooks-and-permissions.md) over the specialist-context library:
// the read shaped for the window, the risk flags, the item that switches a hook off, and the stash and restore. All on a
// fake home with a fake managed policy (report-home.ts): the real ~/.claude, ~/.claude.json and managed policy are not
// touched.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hasHooksView, hookOwner, riskCount } from '../src/hooks-view.ts'
import { useManagerLanguage } from '../src/node/context-controller.ts'
import { canSwitchOff, isSwitchedOff, readHooksView, settingsStashPath, switchOff, switchOn, type HooksPlace } from '../src/node/hooks-and-permissions.ts'
import { skill, snapshot, write } from './fake-home.ts'
import { FAKE_KEYS, createReportHome } from './report-home.ts'

/**
 * No secret value anywhere, and every file and project under the home folder written with `~` (a project outside it, or
 * a path inside a command line, stays as written: the window is on this computer).
 */
function expectNothingPrivate(texts: readonly string[], f: { home: string }) {
  for (const text of texts) {
    for (const s of Object.values(FAKE_KEYS)) expect(text).not.toContain(s)
    const v = JSON.parse(text) as Record<string, { file?: string; project?: string }[]>
    for (const list of ['hooks', 'permissions', 'modes', 'stashed', 'unreadable'])
      for (const e of v[list] || []) for (const path of [e.file, e.project]) if (path) expect(path.startsWith(f.home)).toBe(false)
  }
}

useManagerLanguage()

/** The report's fake home plus a hook of each other kind: a plugin's, a user skill's, a subagent's, an address with a key, an MCP tool and a prompt. */
function hooksHome() {
  const f = createReportHome()
  write(join(f.cache, 'hooky', 'hooks', 'hooks.json'), { hooks: { SessionStart: [{ hooks: [{ type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/start.sh' }] }] } })
  write(
    join(f.home, '.claude', 'skills', 'guarded', 'SKILL.md'),
    skill('guarded', 'Checks queries.', 'hooks:\n  PreToolUse:\n    - matcher: mcp__db__query\n      hooks:\n        - type: mcp_tool\n          server: db\n          tool: explain\n'),
  )
  write(
    join(f.home, '.claude', 'agents', 'reviewer.md'),
    '---\nname: reviewer\ndescription: Reviews code.\nhooks:\n  Stop:\n    - hooks:\n        - type: prompt\n          prompt: Check the tests ran.\n---\n\nReview.\n',
  )
  const settings = JSON.parse(readFileSync(join(f.home, '.claude', 'settings.json'), 'utf8'))
  settings.hooks.Notification = [{ hooks: [{ type: 'http', url: `https://hooks.example.test/n?token=${FAKE_KEYS.github}` }] }]
  write(join(f.home, '.claude', 'settings.json'), settings)
  const place: HooksPlace = { home: f.home, env: {}, os: 'linux', projects: [f.projeto, f.projeto], managedSettings: [f.managed] }
  return { f, place }
}

const userSettings = (home: string) => join(home, '.claude', 'settings.json')

describe('hooks and permissions: the read (hooks-and-permissions.md R1 to R5)', () => {
  const { f, place } = hooksHome()
  const before = snapshot(f.raiz)
  const v = readHooksView(place, 'pt')
  const hook = (event: string) => v.hooks.find((h) => h.event === event)

  it('every source with its file and project, paths with ~ (R1, R2)', () => {
    expect(hook('PreToolUse')).toMatchObject({ source: 'user', file: '~/.claude/settings.json', matcher: 'Bash', stashable: true })
    expect(hook('PostToolUse')).toMatchObject({ source: 'project', matcher: 'Write', stashable: true })
    expect(hook('PostToolUse')!.file.replace(/\\/g, '/')).toMatch(/projeto\/\.claude\/settings\.json$/)
    expect(hook('PostToolUse')!.project).toBeDefined()
    expect(v.hooks.find((h) => h.source === 'managed')).toMatchObject({ event: 'Stop', stashable: false })
    expect(v.hooks.find((h) => h.source === 'plugin')).toMatchObject({ event: 'SessionStart', stashable: false, owner: { kind: 'plugin', name: 'hooky@mkt' } })
    expect(v.permissions.find((p) => p.rule === 'Bash(*)')).toMatchObject({ source: 'local', list: 'allow', stashable: true })
    expect(v.permissions.find((p) => p.rule === 'WebFetch(domain:example.test)')).toMatchObject({ source: 'managed', list: 'ask', stashable: false })
    // The same project folder twice is read once.
    expect(v.projects).toBe(1)
    expect(hasHooksView(v)).toBe(true)
  })

  it('what each handler runs, by type (R3)', () => {
    expect(hook('Notification')!.run).toMatchObject({ type: 'http' })
    expect(v.hooks.find((h) => h.source === 'skill')!.run).toEqual({ type: 'mcp_tool', server: 'db', tool: 'explain' })
    expect(v.hooks.find((h) => h.source === 'agent')!.run).toEqual({ type: 'prompt', prompt: 'Check the tests ran.' })
    expect(hook('PreToolUse')!.run.type).toBe('command')
    expect(hook('PreToolUse')!.run.command).toContain('curl')
  })

  it('the risk flags: bypassPermissions, an allow rule that allows everything, a plain-text secret (R4)', () => {
    expect(v.modes).toContainEqual(expect.objectContaining({ source: 'user', mode: 'bypassPermissions', bypass: true }))
    expect(v.permissions.find((p) => p.rule === 'Bash')).toMatchObject({ list: 'allow', broad: true })
    expect(v.permissions.find((p) => p.rule === 'Read(./src/**)')).toMatchObject({ broad: false })
    expect(v.permissions.find((p) => p.rule === 'WebFetch')).toMatchObject({ list: 'deny', broad: false })
    expect(hook('PreToolUse')).toMatchObject({ plainSecret: true, addsToContext: true })
    expect(hook('Notification')).toMatchObject({ plainSecret: true })
    expect(riskCount(v)).toBeGreaterThanOrEqual(4)
  })

  it('the item that switches a plugin, skill or subagent hook off (R5)', () => {
    expect(v.hooks.find((h) => h.source === 'skill')).toMatchObject({ owner: { kind: 'skill', name: 'guarded' }, stashable: false })
    expect(v.hooks.find((h) => h.source === 'agent')).toMatchObject({ owner: { kind: 'agent', name: 'reviewer' }, stashable: false })
    expect(hookOwner('user', 'x')).toBeUndefined()
    expect(hookOwner('skill', 'claude:projeto:agente:a')).toEqual({ kind: 'agent', name: 'a', project: true })
    expect(hookOwner('skill', 'tools@mkt')).toEqual({ kind: 'plugin', name: 'tools@mkt' })
    expect(canSwitchOff(place, v.hooks.find((h) => h.source === 'managed')!.id)).toBeNull()
    expect(canSwitchOff(place, v.hooks.find((h) => h.source === 'plugin')!.id)).toBeNull()
    expect(canSwitchOff(place, v.hooks.find((h) => h.source === 'skill')!.id)).toBeNull()
    expect(canSwitchOff(place, 'hook:user:nothing')).toBeNull()
  })

  it('no secret value, home folder or project folder spelled out; reading changed nothing (R1, R3)', () => {
    expectNothingPrivate([JSON.stringify(v)], f)
    expect(JSON.stringify(v)).toContain('***')
    expect(snapshot(f.raiz)).toEqual(before)
  })

  it('only the project folders passed are read', () => {
    const none = readHooksView({ ...place, projects: [] }, 'pt')
    expect(none.projects).toBe(0)
    expect(none.hooks.some((h) => h.source === 'project')).toBe(false)
    expect(none.permissions.some((p) => p.source === 'local')).toBe(false)
  })
})

describe('hooks and permissions: switch off and on (R6, R7)', () => {
  it('a user hook goes to the stash and comes back byte for byte; the stash lists it masked', () => {
    const { f, place } = hooksHome()
    const file = userSettings(f.home)
    const text = readFileSync(file, 'utf8')
    const id = readHooksView(place, 'pt').hooks.find((h) => h.event === 'PreToolUse')!.id
    expect(canSwitchOff(place, id)).toMatchObject({ kind: 'hook', label: 'PreToolUse (Bash)', file: '~/.claude/settings.json' })

    const off = switchOff(place, id)
    expect(off).toMatchObject({ id, kind: 'hook' })
    const after = readFileSync(file, 'utf8')
    expect(after).not.toContain('curl')
    expect(after).toContain('SessionStart')
    expect(isSwitchedOff(f.home, id)).toBe(true)
    const v = readHooksView(place, 'pt')
    expect(v.hooks.some((h) => h.id === id)).toBe(false)
    expect(v.stashed).toEqual([expect.objectContaining({ id, kind: 'hook', source: 'user', file: '~/.claude/settings.json', event: 'PreToolUse', matcher: 'Bash' })])
    expect(v.stashed[0]!.run!.command).toContain('***')
    expectNothingPrivate([JSON.stringify(v)], f)

    const on = switchOn(f.home, id)
    expect(on).toMatchObject({ id, exact: true })
    expect(readFileSync(file, 'utf8')).toBe(text)
    expect(isSwitchedOff(f.home, id)).toBe(false)
    expect(readHooksView(place, 'pt').stashed).toEqual([])
  })

  it('a local rule of a project; a file changed in between gets the entry back in its place', () => {
    const { f, place } = hooksHome()
    const file = join(f.projeto, '.claude', 'settings.local.json')
    const rule = readHooksView(place, 'pt').permissions.find((p) => p.rule === 'Bash(*)')!
    switchOff(place, rule.id)
    expect(readFileSync(file, 'utf8')).not.toContain('Bash(*)')
    expect(readHooksView(place, 'pt').stashed[0]).toMatchObject({ kind: 'permission', list: 'allow', rule: 'Bash(*)', source: 'local' })
    // The person edits the file meanwhile: the rule goes back, the edit stays.
    const changed = JSON.parse(readFileSync(file, 'utf8'))
    changed.permissions.deny = ['Read(./secrets/**)']
    writeFileSync(file, JSON.stringify(changed, null, 2))
    const on = switchOn(f.home, rule.id)
    expect(on.exact).toBeFalsy()
    const back = JSON.parse(readFileSync(file, 'utf8'))
    expect(back.permissions.allow[0]).toBe('Bash(*)')
    expect(back.permissions.deny).toEqual(['Read(./secrets/**)'])
  })
})

describe('hooks and permissions: an unreadable file (R8)', () => {
  it('is listed with a fixed reason, none of its entries can be switched off and it stays byte for byte', () => {
    const { f, place } = hooksHome()
    const file = userSettings(f.home)
    const id = readHooksView(place, 'pt').hooks.find((h) => h.event === 'PreToolUse')!.id
    const broken = `{ "hooks": { "PreToolUse": [ ${FAKE_KEYS.anthropic} ] `
    writeFileSync(file, broken)
    const v = readHooksView(place, 'en')
    expect(v.unreadable).toEqual([{ file: '~/.claude/settings.json', error: 'Could not read ~/.claude/settings.json (invalid JSON). I changed nothing in it.' }])
    expect(v.hooks.some((h) => h.source === 'user')).toBe(false)
    expect(v.modes.some((m) => m.source === 'user')).toBe(false)
    expectNothingPrivate([JSON.stringify(v)], f)
    expect(canSwitchOff(place, id)).toBeNull()
    expect(() => switchOff(place, id)).toThrow()
    expect(readFileSync(file, 'utf8')).toBe(broken)
  })

  it('a restore into a file that became unreadable stops, and the entry stays stashed', () => {
    const { f, place } = hooksHome()
    const file = userSettings(f.home)
    const id = readHooksView(place, 'pt').permissions.find((p) => p.rule === 'Read(./src/**)')!.id
    switchOff(place, id)
    writeFileSync(file, '{ not json')
    expect(() => switchOn(f.home, id)).toThrow()
    expect(readFileSync(file, 'utf8')).toBe('{ not json')
    expect(isSwitchedOff(f.home, id)).toBe(true)
  })

  it('a stash file that cannot be read lists nothing as switched off and says so', () => {
    const { f, place } = hooksHome()
    write(settingsStashPath(f.home), '{ broken')
    const v = readHooksView(place, 'pt')
    expect(v.stashed).toEqual([])
    expect(v.stashUnreadable).toBe(true)
    expect(hasHooksView({ hooks: [], permissions: [], modes: [], stashed: [], unreadable: [], projects: 0 })).toBe(false)
  })
})
