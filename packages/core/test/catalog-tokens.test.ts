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

  it('a skill with disable-model-invocation costs 0; the same name twice counts once, the larger', () => {
    const t = cloneTokens(
      [
        file('a/SKILL.md', skillMd({ name: 'x', description: 'short' })),
        file('b/SKILL.md', skillMd({ name: 'x', description: 'a much longer description of the same skill' })),
        file('c/SKILL.md', skillMd({ name: 'manual', description: 'only by hand', 'disable-model-invocation': true })),
      ],
      { name: 'repo' },
    )
    expect(t.skills).toEqual({ x: listingCost('x', 'a much longer description of the same skill'), manual: 0 })
  })

  it('a plugin costs its skills, agents and commands, named "<plugin>:<name>", under the name of its plugin.json', () => {
    const t = cloneTokens(
      [
        file('plugins/design/.claude-plugin/plugin.json', JSON.stringify({ name: 'design-kit' })),
        file('plugins/design/skills/polish/SKILL.md', skillMd({ name: 'polish', description: 'Polishes the UI', when_to_use: 'not in a plugin part' })),
        file('plugins/design/agents/review/screens.md', skillMd({ description: 'Reviews screens' })),
        file('plugins/design/agents/named.md', skillMd({ name: 'ui-reviewer', description: 'Reviews the UI' })),
        file('plugins/design/commands/git/ship.md', '# Ships the branch\n'),
        file('plugins/design/commands/renamed.md', skillMd({ name: 'deploy', description: 'Deploys' })),
        file('plugins/other/.claude-plugin/plugin.json', '{ not json'),
        file('plugins/other/commands/go.md', skillMd({ description: 'Goes' })),
        file('plugins/hooks-only/.claude-plugin/plugin.json', JSON.stringify({ name: 'hooky' })),
        file('agents/root-agent.md', skillMd({ description: 'Outside any plugin' })),
      ],
      { name: 'monorepo' },
    )
    expect(t.plugins).toEqual({
      'design-kit':
        listingCost('design-kit:polish', 'Polishes the UI') +
        listingCost('design-kit:review:screens', 'Reviews screens') +
        listingCost('design-kit:ui-reviewer', 'Reviews the UI') +
        listingCost('design-kit:git:ship', 'Ships the branch') +
        listingCost('design-kit:deploy', 'Deploys'),
      other: listingCost('other:go', 'Goes'),
      hooky: 0,
      monorepo: listingCost('monorepo:root-agent', 'Outside any plugin'),
    })
    expect(t.skills).toEqual({ polish: listingCost('polish', 'Polishes the UI not in a plugin part') })
  })

  it('plugin parts follow the library: only <root>skills/<s>/SKILL.md, <root>agents/ and <root>commands/, no dot-folder', () => {
    const t = cloneTokens(
      [
        file('.claude-plugin/plugin.json', JSON.stringify({ name: 'kit' })),
        file('SKILL.md', skillMd({ name: 'root-skill', description: 'At the plugin root' })),
        file('skills/deep/nested/SKILL.md', skillMd({ name: 'nested', description: 'Too deep' })),
        file('.claude/agents/dev.md', skillMd({ description: 'The repository own agent' })),
        file('.claude/commands/release.md', skillMd({ description: 'The repository own command' })),
        file('commands/.drafts/wip.md', skillMd({ description: 'A draft' })),
        file('src/agents/runtime.md', skillMd({ description: 'Not a part' })),
        file('agents/real.md', skillMd({ description: 'Real' })),
        file('agents/manual.md', skillMd({ description: 'By hand', 'disable-model-invocation': true })),
      ],
      { name: 'repo' },
    )
    expect(t.plugins).toEqual({ kit: listingCost('kit:real', 'Real') })
  })

  it('an ignored folder is checked only above the skill or the plugin root', () => {
    const ignore = (dir: string) => /(^|\/)(test|docs?|examples?)\//.test(dir)
    const t = cloneTokens(
      [
        file('skills/test/SKILL.md', skillMd({ name: 'test', description: 'Writes tests' })),
        file('examples/demo/SKILL.md', skillMd({ name: 'demo', description: 'An example' })),
        file('plugins/docs/.claude-plugin/plugin.json', JSON.stringify({ name: 'docs' })),
        file('plugins/docs/commands/write.md', skillMd({ description: 'Writes docs' })),
        file('examples/plugin/.claude-plugin/plugin.json', JSON.stringify({ name: 'sample' })),
        file('examples/plugin/commands/try.md', skillMd({ description: 'Tries' })),
      ],
      { name: 'repo', ignore },
    )
    expect(t.skills).toEqual({ test: listingCost('test', 'Writes tests') })
    expect(t.plugins).toEqual({ docs: listingCost('docs:write', 'Writes docs'), repo: listingCost('repo:test', 'Writes tests') })
  })

  it('files that are not skills or plugin parts weigh nothing', () => {
    expect(cloneTokens([file('README.md', '# Readme'), file('CLAUDE.md', 'rules'), file('src/a.js', 'x')], { name: 'r' })).toEqual({ skills: {}, plugins: {} })
  })
})

describe('itemTok: the tok of each item kind', () => {
  const tokens: CloneTokens = { skills: { a: 10, b: 20, c: 30 }, plugins: { core: 40, extra: 50 } }

  const skillsAdd = 'npx -y skills@1.9.1 add o/r -a claude-code -g -y'

  it('a skill installed by skills add or as a skilldir counts the skills named with --skill, or all of them', () => {
    expect(itemTok(item('skill', [skillsAdd]), tokens)).toBe(60)
    expect(itemTok(item('skill', ['npx -y skills@1.9.1 add o/r --skill b -a claude-code -g -y']), tokens)).toBe(20)
    expect(itemTok(item('skill', ["npx -y skills@1.9.1 add o/r --skill '*' -a claude-code -g -y"]), tokens)).toBe(60)
    expect(itemTok({ kind: 'skill', i: { t: 'skilldir', url: 'https://github.com/o/r', dir: 'r' } as InstallSpec }, tokens)).toBe(60)
  })

  it('a skill whose named skills are not in the clone, or with no SKILL.md read, has no tok', () => {
    expect(itemTok(item('skill', ['npx -y skills@1.9.1 add o/r --skill gone']), tokens)).toBeUndefined()
    expect(itemTok(item('skill', [skillsAdd]), { skills: {}, plugins: { r: 5 } })).toBeUndefined()
  })

  it('a repository of manual skills only weighs 0, not nothing', () => {
    const t = cloneTokens([file('skills/hand/SKILL.md', skillMd({ name: 'hand', description: 'By hand', 'disable-model-invocation': true }))], { name: 'r' })
    expect(itemTok(item('skill', [skillsAdd]), t)).toBe(0)
  })

  it('a skill with its own installer has no tok; one installed as a plugin counts those plugins', () => {
    expect(itemTok(item('skill', ['npx --yes img2threejs@0.2.0 install']), tokens)).toBeUndefined()
    expect(itemTok({ kind: 'skill', i: { t: 'repo', url: 'https://github.com/o/r', dir: 'r', all: ['npm install'] } as InstallSpec }, tokens)).toBeUndefined()
    expect(itemTok(item('skill', ['claude plugin marketplace add o/r', 'claude plugin install core@m', 'claude plugin install gone@m']), tokens)).toBe(40)
  })

  it('a plugin or mod counts the plugins its install names; none of them in the clone, or a marketplace only, gives no tok', () => {
    expect(itemTok(item('plugin', ['claude plugin marketplace add o/r', 'claude plugin install extra@market']), tokens)).toBe(50)
    expect(itemTok(item('mod', ['claude plugin install core@m', 'claude plugin install extra@m']), tokens)).toBe(90)
    expect(itemTok(item('plugin', ['claude plugin install elsewhere@m']), tokens)).toBeUndefined()
    expect(itemTok(item('plugin', ['claude plugin marketplace add o/r']), tokens)).toBeUndefined()
    expect(itemTok({ kind: 'mod', i: { t: 'info', msg: 'built in' } as InstallSpec }, tokens)).toBeUndefined()
    expect(itemTok(item('mod', ['claude plugin install skins@m']), { skills: {}, plugins: { skins: 0 } })).toBe(0)
  })

  it('connectors, programs, models and command-line tools have no tok', () => {
    for (const kind of ['mcp', 'app', 'lib', 'cli']) expect(itemTok(item(kind), tokens)).toBeUndefined()
  })

  it('without a reading there is no tok, and an invalid number is left out', () => {
    expect(itemTok(item('skill'), undefined)).toBeUndefined()
    expect(itemTok(item('plugin'), null)).toBeUndefined()
    const all = item('plugin', ['claude plugin install a@m', 'claude plugin install b@m', 'claude plugin install c@m'])
    expect(itemTok(all, { skills: {}, plugins: { a: -1, b: Number.NaN, c: 7 } } as CloneTokens)).toBe(7)
  })
})
