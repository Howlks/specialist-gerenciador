// Removing Cursor and Codex skills and connectors (manager/manage-cursor-and-codex.md R8, R9), in a fake home folder:
// the real ~/.claude, ~/.cursor and ~/.codex are not touched.
import { existsSync, readdirSync, readFileSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createContextController, useManagerLanguage } from '../src/node/context-controller.ts'
import { planRemoval, runRemoval, stamp } from '../src/node/remove-from-ai.ts'
import { createFakeHome, skill, snapshot, write } from './fake-home.ts'
import { removeTree } from './temp-folder.ts'

useManagerLanguage()

const NOW = new Date(2026, 11, 5, 9, 8, 7)

function setup() {
  const f = createFakeHome()
  const ctl = createContextController({ home: f.home, project: f.project, env: f.env, catalog: null, now: () => NOW })
  return { ...f, ctl }
}

/** Everything outside ~/.specialist-agent, ~/.cursor and ~/.codex and ~/.agents: Claude Code's files above all. */
const others = (rel: string) => /^\.(specialist-agent|cursor|codex|agents)(\/|$)/.test(rel)

describe('planRemoval', () => {
  it('finds skills and servers by name or id, in Cursor and Codex, and says where each goes', () => {
    const { ctl, home } = setup()
    const plan = planRemoval(ctl, ['figma', 'codex:mcp:blender', 'codex-data'], { now: NOW })
    expect(plan.problems).toEqual([])
    // A server's copy: only the folder before the question (the library names the file when it writes it).
    expect(plan.removals.map((r) => [r.item.id, r.to, r.alsoIn])).toEqual([
      ['cursor:mcp:figma', join(home, '.specialist-agent', 'removed', 'cursor', 'mcp'), []],
      ['codex:mcp:blender', join(home, '.specialist-agent', 'removed', 'codex', 'mcp'), []],
      // Cursor also reads ~/.agents/skills, but there the skill is Codex's: the manageable one wins, and Cursor loses it too.
      ['codex:skill:codex-data', join(home, '.specialist-agent', 'trash', `${stamp(NOW)}-codex-codex-data`), ['cursor']],
    ])
    expect(stamp(NOW)).toBe('20261205-090807')
  })

  it('a Cursor skill in the shared folder is removed as the Codex one, naming both AIs', () => {
    const { ctl } = setup()
    for (const target of ['codex-data', 'cursor:skill:codex-data']) {
      const plan = planRemoval(ctl, [target], { ai: 'cursor', now: NOW })
      expect(plan.problems, target).toEqual([])
      expect(plan.removals.map((r) => [r.item.id, r.ai, r.alsoIn])).toEqual([['codex:skill:codex-data', 'codex', ['cursor']]])
    }
  })

  it('an exact id picks one of two items with the same id (the library names the second <id>#2)', () => {
    const { ctl, home } = setup()
    // Without Codex, ~/.agents/skills is Cursor's: the same skill in both Cursor folders gives cursor:skill:dup and #2.
    removeTree(join(home, '.codex'))
    write(join(home, '.cursor', 'skills', 'dup', 'SKILL.md'), skill('dup', 'One.'))
    write(join(home, '.agents', 'skills', 'dup', 'SKILL.md'), skill('dup', 'Two.'))
    expect(ctl.items('cursor').filter((i) => i.name === 'dup').map((i) => i.id)).toEqual(['cursor:skill:dup', 'cursor:skill:dup#2'])
    const first = planRemoval(ctl, ['cursor:skill:dup'], { now: NOW })
    expect(first.problems).toEqual([])
    expect(first.removals.map((r) => r.item.path)).toEqual([join(home, '.cursor', 'skills', 'dup')])
    expect(planRemoval(ctl, ['cursor:skill:dup#2'], { now: NOW }).removals.map((r) => r.item.path)).toEqual([join(home, '.agents', 'skills', 'dup')])
    expect(planRemoval(ctl, ['dup']).problems[0]!.text).toMatch(/é mais de um item: cursor:skill:dup, cursor:skill:dup#2/)
  })

  it('with none of the AIs on the computer, that is the one problem', () => {
    const { ctl, home } = setup()
    removeTree(join(home, '.cursor'))
    removeTree(join(home, '.codex'))
    expect(planRemoval(ctl, ['figma', 'codex-data']).problems.map((p) => p.text)).toEqual(['Nenhuma destas IAs está neste computador: Cursor, Codex, Antigravity, VS Code (Copilot), Gemini CLI, Windsurf (Devin Desktop), OpenCode.'])
  })

  it('missing, Claude Code, ambiguous, not manageable, in the library and an absent AI are problems', () => {
    const { ctl, home } = setup()
    write(join(home, '.cursor', 'mcp.json'), { mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' }, blender: { command: 'uvx', args: ['blender-mcp'] } } })
    const text = (targets: string[], ai?: NonNullable<Parameters<typeof planRemoval>[2]>['ai']) => planRemoval(ctl, targets, { ai }).problems.map((p) => p.text)
    expect(text(['nada'])[0]).toMatch(/^Não achei nada nas skills e conectores do Cursor e do Codex/)
    // The terminal takes these three to the window's own code, by the code of the problem.
    expect(planRemoval(ctl, ['playwright']).problems).toEqual([{ target: 'playwright', code: 'claude', text: 'playwright é do Claude Code: use --ai claude.' }])
    expect(planRemoval(ctl, ['claude:skill:caveman']).problems[0]!.code).toBe('claude')
    expect(planRemoval(ctl, ['figma'], { ai: 'claude' }).problems[0]!.code).toBe('claude')
    expect(planRemoval(ctl, ['nada']).problems[0]!.code).toBe('not-found')
    expect(text(['blender'])[0]).toMatch(/é mais de um item: cursor:mcp:blender, codex:mcp:blender/)
    expect(planRemoval(ctl, ['blender'], { ai: 'codex' }).removals.map((r) => r.item.id)).toEqual(['codex:mcp:blender'])
    expect(text(['cursor:skill:remotion-video'])[0]).toMatch(/não pode ser removido \(/)
    expect(text(['figma'], 'codex')[0]).toMatch(/Não achei figma/)
    ctl.store(['cursor:skill:cursor-web'], { ai: 'cursor', noRouter: true })
    expect(text(['cursor-web'])[0]).toMatch(/está guardado na biblioteca: devolva antes \(specialist-agent library return cursor:skill:cursor-web\)/)
  })

  it('an AI that is not on the computer is a problem when asked for, and skipped otherwise', () => {
    const { ctl, home } = setup()
    const cursor = join(home, '.cursor')
    removeTree(cursor)
    expect(existsSync(cursor)).toBe(false)
    expect(planRemoval(ctl, ['codex-data'], { ai: 'cursor' }).problems.map((p) => p.text)).toContain(`O Cursor não está neste computador: não achei a pasta ${cursor}.`)
    expect(planRemoval(ctl, ['codex-data']).removals.map((r) => r.item.id)).toEqual(['codex:skill:codex-data'])
  })
})

describe('runRemoval', () => {
  it('copies the server first and takes out only its key or table; the skill folder goes to the trash', () => {
    const { ctl, home } = setup()
    const before = snapshot(home, others)
    const toml = readFileSync(join(home, '.codex', 'config.toml'), 'utf8')
    const results = runRemoval(ctl, planRemoval(ctl, ['figma', 'blender', 'codex-data'], { now: NOW }))
    expect(results.map((r) => r.ok)).toEqual([true, true, true])

    expect(JSON.parse(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8'))).toEqual({ mcpServers: {} })
    const figma = results[0]!.to!
    expect(JSON.parse(readFileSync(figma, 'utf8'))).toMatchObject({ url: 'https://mcp.figma.com/mcp' })
    if (process.platform !== 'win32') expect(statSync(figma).mode & 0o777).toBe(0o600)

    // Only the [mcp_servers.blender] table leaves config.toml: the rest stays byte for byte.
    const after = readFileSync(join(home, '.codex', 'config.toml'), 'utf8')
    expect(after).not.toContain('blender')
    expect(after.startsWith(toml.slice(0, toml.indexOf('[mcp_servers.blender]')))).toBe(true)
    expect(after.endsWith(toml.slice(toml.indexOf('[mcp_servers.parado]')))).toBe(true)
    expect(JSON.parse(readFileSync(results[1]!.to!, 'utf8'))).toMatchObject({ command: 'uvx', args: ['blender-mcp'] })

    expect(existsSync(join(home, '.agents', 'skills', 'codex-data'))).toBe(false)
    expect(readFileSync(join(results[2]!.to!, 'SKILL.md'), 'utf8')).toMatch(/name: codex-data/)
    expect(readdirSync(join(home, '.specialist-agent', 'trash'))).toEqual([`${stamp(NOW)}-codex-codex-data`])

    // Claude Code and the disabled/ folder are untouched.
    expect(snapshot(home, others)).toEqual(before)
    expect(existsSync(join(home, '.specialist-agent', 'disabled'))).toBe(false)
  })

  it('an item that took the place of the one in the question stays where it is', () => {
    const { ctl, home } = setup()
    const plan = planRemoval(ctl, ['figma', 'blender', 'codex-data'], { now: NOW })
    const cursor = join(home, '.cursor', 'mcp.json')
    const toml = join(home, '.codex', 'config.toml')
    const skill = join(home, '.agents', 'skills', 'codex-data')
    write(cursor, JSON.stringify({ mcpServers: { figma: { url: 'https://another.example/mcp' } } }))
    write(toml, readFileSync(toml, 'utf8').replace('blender-mcp', 'another-mcp'))
    renameSync(skill, join(home, 'kept-by-the-person'))
    write(join(skill, 'SKILL.md'), '---\nname: codex-data\ndescription: another\n---\n')
    const results = runRemoval(ctl, plan, { lang: 'en' })
    expect(results.map((r) => [r.ok, r.error])).toEqual(Array(3).fill([false, 'it changed since the question and stays where it is. Check it and run the command again.']))
    expect(readFileSync(cursor, 'utf8')).toContain('another.example')
    expect(readFileSync(toml, 'utf8')).toContain('another-mcp')
    expect(readFileSync(join(skill, 'SKILL.md'), 'utf8')).toContain('another')
    expect(existsSync(join(home, '.specialist-agent', 'removed'))).toBe(false)
  })

  it('a server that is gone, or a file that cannot be read, fails with nothing changed', () => {
    const { ctl, home } = setup()
    const plan = planRemoval(ctl, ['figma'], { now: NOW })
    write(join(home, '.cursor', 'mcp.json'), '{ nao e json')
    const [r] = runRemoval(ctl, plan)
    expect(r!.ok).toBe(false)
    expect(r!.error).toMatch(/mcp\.json/)
    expect(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8')).toBe('{ nao e json')
    expect(existsSync(join(home, '.specialist-agent', 'removed'))).toBe(false)
  })

  it("the manager's own connector is never registered or removed as the person's", () => {
    const { ctl } = setup()
    expect(() => ctl.removeConnector('cursor', 'specialist-agent')).toThrow(/conector do próprio Specialist Agent/)
    expect(() => ctl.register('cursor', 'specialist-agent', { command: 'npx' })).toThrow(/conector do próprio Specialist Agent/)
  })
})
