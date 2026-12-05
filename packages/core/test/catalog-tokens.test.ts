// The always-on token estimate of a catalog item (advisor R18, catalog-security R28): the listing lines of the skills
// and plugin parts the scan read, with the library's own formula, and `tok` per item kind.
import { describe, expect, it } from 'vitest'
import { listingCost } from 'specialist-context'
import { cloneTokens, itemTok, type CloneTokens } from '../src/node/catalog-tokens.ts'
import type { InstallSpec } from '../src/types.ts'

const file = (caminho: string, texto: string) => ({ caminho, texto })
const skillMd = (fields: Record<string, string | boolean>, body = '') =>
  `---\n${Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}`
const item = (kind: string, c: string[] = []) => ({ kind, i: { t: 'cmd', c } as InstallSpec })

describe('cloneTokens: the listing lines of what the clone holds', () => {
  it('a skill costs its listing line, with when_to_use; the folder names a skill without a name', () => {
    const t = cloneTokens(
      [
        file('SKILL.md', skillMd({ name: 'motion', description: 'Animates web pages', when_to_use: 'when the user asks for motion' })),
        file('skills/three/SKILL.md', '# Three.js scenes\nMore text.\n'),
      ],
      { name: 'repo' },
    )
    expect(t.skills).toEqual({
      motion: listingCost('motion', 'Animates web pages when the user asks for motion'),
      three: listingCost('three', 'Three.js scenes'),
    })
  })

  it('a skill with disable-model-invocation costs nothing; the same name twice counts once, the larger', () => {
    const t = cloneTokens(
      [
        file('a/SKILL.md', skillMd({ name: 'x', description: 'short' })),
        file('b/SKILL.md', skillMd({ name: 'x', description: 'a much longer description of the same skill' })),
        file('c/SKILL.md', skillMd({ name: 'manual', description: 'only by hand', 'disable-model-invocation': true })),
      ],
      { name: 'repo' },
    )
    expect(t.skills).toEqual({ x: listingCost('x', 'a much longer description of the same skill') })
  })

  it('a plugin costs its skills, agents and commands, named "<plugin>:<name>", under the name of its plugin.json', () => {
    const t = cloneTokens(
      [
        file('plugins/design/.claude-plugin/plugin.json', JSON.stringify({ name: 'design-kit' })),
        file('plugins/design/skills/polish/SKILL.md', skillMd({ name: 'polish', description: 'Polishes the UI', when_to_use: 'not in a plugin part' })),
        file('plugins/design/agents/reviewer.md', skillMd({ name: 'ui-reviewer', description: 'Reviews screens' })),
        file('plugins/design/commands/git/ship.md', '# Ships the branch\n'),
        file('plugins/other/.claude-plugin/plugin.json', '{ not json'),
        file('plugins/other/commands/go.md', skillMd({ description: 'Goes' })),
        file('agents/root-agent.md', skillMd({ description: 'Outside any plugin' })),
      ],
      { name: 'monorepo' },
    )
    expect(t.plugins).toEqual({
      'design-kit':
        listingCost('design-kit:polish', 'Polishes the UI') + listingCost('design-kit:ui-reviewer', 'Reviews screens') + listingCost('design-kit:git:ship', 'Ships the branch'),
      other: listingCost('other:go', 'Goes'),
      monorepo: listingCost('monorepo:root-agent', 'Outside any plugin'),
    })
    expect(t.skills).toEqual({ polish: listingCost('polish', 'Polishes the UI not in a plugin part') })
  })

  it('files that are not skills or plugin parts weigh nothing', () => {
    expect(cloneTokens([file('README.md', '# Readme'), file('CLAUDE.md', 'rules'), file('src/a.js', 'x')], { name: 'r' })).toEqual({ skills: {}, plugins: {} })
  })
})

describe('itemTok: the tok of each item kind', () => {
  const tokens: CloneTokens = { skills: { a: 10, b: 20, c: 30 }, plugins: { core: 40, extra: 50 } }

  it('a skill counts the skills its install names with --skill, or all of them', () => {
    expect(itemTok(item('skill', ['npx -y skills@1.9.1 add o/r -a claude-code -g -y']), tokens)).toBe(60)
    expect(itemTok(item('skill', ['npx -y skills@1.9.1 add o/r --skill b -a claude-code -g -y']), tokens)).toBe(20)
    expect(itemTok(item('skill', ["npx -y skills@1.9.1 add o/r --skill '*' -a claude-code -g -y"]), tokens)).toBe(60)
    expect(itemTok(item('skill', ['npx -y skills@1.9.1 add o/r --skill gone']), tokens)).toBe(60)
    expect(itemTok({ kind: 'skill', i: { t: 'skilldir', url: 'https://github.com/o/r', dir: 'r' } as InstallSpec }, tokens)).toBe(60)
  })

  it('a skill with no SKILL.md read has no tok', () => {
    expect(itemTok(item('skill'), { skills: {}, plugins: { r: 5 } })).toBeUndefined()
  })

  it('a plugin or mod counts the plugins its install names, all of them when none is in the clone, 0 with no part', () => {
    expect(itemTok(item('plugin', ['claude plugin marketplace add o/r', 'claude plugin install extra@market']), tokens)).toBe(50)
    expect(itemTok(item('mod', ['claude plugin install core@m', 'claude plugin install extra@m']), tokens)).toBe(90)
    expect(itemTok(item('plugin', ['claude plugin install elsewhere@m']), tokens)).toBe(90)
    expect(itemTok(item('mod', ['claude plugin install skins@m']), { skills: {}, plugins: {} })).toBe(0)
  })

  it('connectors, programs, models and command-line tools have no tok', () => {
    for (const kind of ['mcp', 'app', 'lib', 'cli']) expect(itemTok(item(kind), tokens)).toBeUndefined()
  })

  it('without a reading there is no tok, and an invalid number is left out', () => {
    expect(itemTok(item('skill'), undefined)).toBeUndefined()
    expect(itemTok(item('plugin'), null)).toBeUndefined()
    expect(itemTok(item('plugin'), { skills: {}, plugins: { a: -1, b: Number.NaN, c: 7 } } as CloneTokens)).toBe(7)
  })
})
