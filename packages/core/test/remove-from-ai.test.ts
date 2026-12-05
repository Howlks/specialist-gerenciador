// Removing Cursor and Codex skills and connectors (planned/manage-cursor-and-codex.md R8, R9), in a fake home folder:
// the real ~/.claude, ~/.cursor and ~/.codex are not touched.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createContextController, useManagerLanguage } from '../src/node/context-controller.ts'
import { planRemoval, runRemoval, stamp } from '../src/node/remove-from-ai.ts'
import { createFakeHome, snapshot, write } from './fake-home.ts'
import { removeTree } from './temp-folder.ts'

useManagerLanguage()

const NOW = new Date(2026, 11, 5, 9, 8, 7)

function setup() {
  const f = createFakeHome()
  const ctl = createContextController({ home: f.home, project: f.projeto, env: f.env, catalog: null, now: () => NOW })
  return { ...f, ctl }
}

/** Everything outside ~/.specialist-agent, ~/.cursor and ~/.codex and ~/.agents: Claude Code's files above all. */
const others = (rel: string) => /^\.(specialist-agent|cursor|codex|agents)(\/|$)/.test(rel)

describe('planRemoval', () => {
  it('finds skills and servers by name or id, in Cursor and Codex, and says where each goes', () => {
    const { ctl, home } = setup()
    const plan = planRemoval(ctl, ['figma', 'codex:mcp:blender', 'codex-data'], { now: NOW })
    expect(plan.problems).toEqual([])
    expect(plan.removals.map((r) => [r.item.id, r.to])).toEqual([
      ['cursor:mcp:figma', join(home, '.specialist-agent', 'removidos', 'cursor', 'mcp', `figma-${stamp(NOW)}.json`)],
      ['codex:mcp:blender', join(home, '.specialist-agent', 'removidos', 'codex', 'mcp', `blender-${stamp(NOW)}.json`)],
      // Cursor also reads ~/.agents/skills, but there the skill is Codex's: the manageable one wins.
      ['codex:skill:codex-data', join(home, '.specialist-agent', 'lixeira', `${stamp(NOW)}-codex-codex-data`)],
    ])
    expect(stamp(NOW)).toBe('20261205-090807')
  })

  it('missing, Claude Code, ambiguous, not manageable, in the library and an absent AI are problems', () => {
    const { ctl, home } = setup()
    write(join(home, '.cursor', 'mcp.json'), { mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' }, blender: { command: 'uvx', args: ['blender-mcp'] } } })
    const text = (targets: string[], ai?: NonNullable<Parameters<typeof planRemoval>[2]>['ai']) => planRemoval(ctl, targets, { ai }).problems.map((p) => p.text)
    expect(text(['nada'])[0]).toMatch(/^Não achei nada nas skills e conectores do Cursor e do Codex/)
    expect(text(['playwright'])[0]).toMatch(/é do Claude Code: remova pela janela \(specialist-agent open\)/)
    expect(text(['claude:skill:caveman'])[0]).toMatch(/remova pela janela/)
    expect(text(['figma'], 'claude')[0]).toMatch(/remova pela janela/)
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
    expect(planRemoval(ctl, ['codex-data'], { ai: 'cursor' }).problems.map((p) => p.text)).toContain(`O Cursor não está neste computador (${cursor}).`)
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
    expect(readdirSync(join(home, '.specialist-agent', 'lixeira'))).toEqual([`${stamp(NOW)}-codex-codex-data`])

    // Claude Code and the disabled/ folder are untouched.
    expect(snapshot(home, others)).toEqual(before)
    expect(existsSync(join(home, '.specialist-agent', 'disabled'))).toBe(false)
  })

  it('a server that is gone, or a file that cannot be read, fails with nothing changed', () => {
    const { ctl, home } = setup()
    const plan = planRemoval(ctl, ['figma'], { now: NOW })
    write(join(home, '.cursor', 'mcp.json'), '{ nao e json')
    const [r] = runRemoval(ctl, plan)
    expect(r!.ok).toBe(false)
    expect(r!.error).toMatch(/mcp\.json/)
    expect(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8')).toBe('{ nao e json')
    expect(existsSync(join(home, '.specialist-agent', 'removidos'))).toBe(false)
  })

  it("the manager's own connector is never registered or removed as the person's", () => {
    const { ctl } = setup()
    expect(() => ctl.removeConnector('cursor', 'specialist-agent')).toThrow(/conector do próprio Specialist Agent/)
    expect(() => ctl.register('cursor', 'specialist-agent', { command: 'npx' })).toThrow(/conector do próprio Specialist Agent/)
  })
})
