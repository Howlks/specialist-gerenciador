// Installing and removing a rule in each AI (docs/specs/core/rules-and-instructions.md R14 to R21), on a fake home.
import { mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AIS, type Ai } from 'specialist-context'
import { describe, expect, it } from 'vitest'
import { RULE_AIS, RuleError, applyRule, installedRules, planRuleInstall, planRuleRemoval, planRuleReturn, readRule, type Rule, type RulePlan } from '../src/node/rules-install.ts'
import { createContextController } from '../src/node/context-controller.ts'
import { readInstructions } from '../src/node/instructions.ts'
import { createFakeHome, snapshot, write } from './fake-home.ts'

const CRLF = String.fromCharCode(13, 10)
const BOM = String.fromCharCode(0xfeff)

function setup() {
  const f = createFakeHome()
  const env = { home: f.home, project: f.project, env: { ...f.env }, os: 'linux' as const }
  return { ...f, env: env as Parameters<typeof planRuleInstall>[0], codex: join(f.home, '.codex', 'AGENTS.md') }
}
const rule = (text = 'Write short answers.\nRun the tests.', name = 'style'): Rule => ({ name, text, tokens: 9 })
const actions = (p: RulePlan) => p.targets.map((t) => [t.ais.join('+'), t.action])
const problems = (p: RulePlan) => p.problems.map((x) => [x.ai, x.problem])
const read = (file: string) => readFileSync(file, 'utf8')

describe('the rules this program installed', () => {
  it('are found by their marks in a folder and in a shared file, and leave with the removal', () => {
    const s = setup()
    write(join(s.home, '.claude', 'rules', 'mine.md'), 'My own rule.\n')
    write(s.codex, 'My own text.\n')
    const ais: Ai[] = ['claude', 'codex', 'cursor']
    expect(installedRules(s.env, { ais })).toEqual([])
    applyRule(s.env, planRuleInstall(s.env, rule(), { ais: ['claude', 'codex'] }))
    applyRule(s.env, planRuleInstall(s.env, rule('Another.', 'other'), { ais: ['codex'] }))
    const before = snapshot(s.home)
    expect(installedRules(s.env, { ais }).map((r) => [r.ai, r.name])).toEqual([['claude', 'style'], ['codex', 'style'], ['codex', 'other']])
    expect(installedRules(s.env, { ais, project: true })).toEqual([])
    expect(snapshot(s.home)).toEqual(before)
    applyRule(s.env, planRuleRemoval(s.env, 'style', { ais: ['claude', 'codex'] }))
    expect(installedRules(s.env, { ais }).map((r) => r.name)).toEqual(['other'])
  })
})

describe('the file of the rule (R14)', () => {
  const s = setup()
  const code = (name: string, content: string | Buffer) => {
    const file = join(s.root, name)
    writeFileSync(file, content)
    try {
      readRule(file)
      return 'ok'
    } catch (e) {
      return e instanceof RuleError ? e.code : e
    }
  }

  it('takes the name from the file and leaves its front matter out', () => {
    write(join(s.root, 'my-style.mdc'), `---${CRLF}description: d${CRLF}alwaysApply: true${CRLF}---${CRLF}${CRLF}One.${CRLF}Two.${CRLF}`)
    expect(readRule(join(s.root, 'my-style.mdc'))).toMatchObject({ name: 'my-style', text: 'One.\nTwo.' })
  })

  it('refuses what cannot be a rule', () => {
    expect(code('Bad Name.md', 'x')).toBe('name')
    expect(code('empty.md', '---\ndescription: d\n---\n\n')).toBe('empty')
    expect(code('big.md', 'x'.repeat(64 * 1024 + 1))).toBe('tooBig')
    expect(code('bytes.md', Buffer.from([0xc3, 0x28]))).toBe('unreadable')
    expect(code('null.md', 'a\0b')).toBe('unreadable')
    expect(code('paths.md', '---\npaths: src/**\n---\nx')).toBe('scoped')
    expect(code('globs.md', '---\nglobs: "*.ts"\n---\nx')).toBe('scoped')
    expect(code('manual.md', '---\ntrigger: manual\n---\nx')).toBe('scoped')
    expect(code('off.md', '---\nalwaysApply: false\n---\nx')).toBe('scoped')
    expect(code('marks.md', 'a <!-- specialist-agent:rule:x -->')).toBe('marks')
    expect(code('key.md', `Use ghp_${'a1B2'.repeat(9)} to sign in.`)).toBe('secret')
    expect(() => readRule(join(s.root, 'none.md'))).toThrow(RuleError)
  })
})

describe('where each AI reads it (R15)', () => {
  it('has a row for every AI of the library', () => {
    expect(AIS.filter((ai) => !RULE_AIS.includes(ai))).toEqual([])
  })

  it('goes to the file each AI reads, in the home folder and in the project', () => {
    const s = setup()
    const user = planRuleInstall(s.env, rule(), { ais: ['claude', 'cursor', 'codex'] })
    expect(user.targets.map((t) => t.file)).toEqual([join(s.home, '.claude', 'rules', 'style.md'), s.codex])
    expect(problems(user)).toEqual([['cursor', 'noUserFile']])
    const project = planRuleInstall(s.env, rule(), { ais: ['claude', 'cursor', 'codex'], project: true })
    expect(project.targets.map((t) => t.file)).toEqual([join(s.project, '.claude', 'rules', 'style.md'), join(s.project, '.cursor', 'rules', 'style.mdc'), join(s.project, 'AGENTS.md')])
    expect(project.targets[1]!.after).toMatch(/^---\nalwaysApply: true\n---\n\n<!-- specialist-agent:rule:style /)
    expect(project.targets.map((t) => t.shared)).toEqual([false, false, true])
    expect(problems(planRuleInstall({ ...s.env, project: null } as never, rule(), { ais: ['claude'], project: true }))).toEqual([['claude', 'noProject']])
  })

  it('Codex: AGENTS.override.md when it has text, and a warning over 32 KiB', () => {
    const s = setup()
    const over = join(s.home, '.codex', 'AGENTS.override.md')
    write(over, '  \n')
    write(s.codex, 'x'.repeat(32_700))
    const plan = planRuleInstall(s.env, rule(), { ais: ['codex'] })
    expect(plan.targets[0]).toMatchObject({ file: s.codex, over: 32_768 })
    write(over, 'Mine.\n')
    expect(planRuleInstall(s.env, rule(), { ais: ['codex'] }).targets[0]!.file).toBe(over)
  })

  it('goes to the file each of the other AIs reads', () => {
    const s = setup()
    const at = (ai: string, project = false) => planRuleInstall(s.env, rule(), { ais: [ai as Ai], project }).targets[0]
    expect(at('antigravity')).toMatchObject({ file: join(s.home, '.gemini', 'config', 'rules', 'style.md'), after: expect.stringMatching(/^---\ntrigger: always_on\n---\n/) })
    expect(at('windsurf', true)!.file).toBe(join(s.project, '.devin', 'rules', 'style.md'))
    expect(at('vscode', true)!.file).toBe(join(s.project, '.github', 'copilot-instructions.md'))
    write(join(s.home, '.gemini', 'settings.json'), '{"context":{"fileName":["MINE.md"]}}')
    expect(at('gemini-cli')!.file).toBe(join(s.home, '.gemini', 'MINE.md'))
    write(join(s.home, '.gemini', 'settings.json'), '{"context":{"fileName":"../../out.md"}}')
    expect(at('gemini-cli')!.file).toBe(join(s.home, '.gemini', 'GEMINI.md'))
    write(join(s.home, '.claude', 'CLAUDE.md'), 'Mine.\n')
    expect(at('opencode')).toMatchObject({ file: join(s.home, '.config', 'opencode', 'AGENTS.md'), hides: join(s.home, '.claude', 'CLAUDE.md') })
  })
})

/** Each AI as it is on a computer, with a text of the person where the AI has one file for everything. */
const withEveryAi = () => {
  const s = setup()
  for (const file of ['.gemini/config/mcp_config.json', '.gemini/settings.json', '.copilot/mcp-config.json', '.config/devin/mcp_config.json', '.config/opencode/opencode.json']) write(join(s.home, file), '{}\n')
  for (const file of ['.gemini/GEMINI.md', '.copilot/copilot-instructions.md', '.config/opencode/AGENTS.md']) write(join(s.home, file), `# Mine${CRLF}Text.`)
  for (const file of ['GEMINI.md', '.github/copilot-instructions.md', 'AGENTS.md']) write(join(s.project, file), '# Ours\n')
  return s
}

describe.each(RULE_AIS as Ai[])('%s: the whole way (R15 to R17)', (ai) => {
  it.each([false, true])('install, the same again, update and remove, byte for byte; the inventory lists it (project: %s)', (project) => {
    const s = withEveryAi()
    const own = (rel: string) => rel.startsWith('home/.specialist-agent')
    const before = snapshot(s.root, own)
    const install = (text: string) => planRuleInstall(s.env, rule(text), { ais: [ai], project })
    if (ai === 'cursor' && !project) return expect(problems(install('One.'))).toEqual([['cursor', 'noUserFile']])
    const plan = install('One.')
    expect(plan.problems).toEqual([])
    expect(applyRule(s.env, plan, { project })).toMatchObject([{ ok: true }])
    const { file, before: text } = plan.targets[0]!
    expect(read(file)).toContain('One.')
    if (text !== null) expect(read(file).startsWith(text)).toBe(true)
    const listed = readInstructions(createContextController({ ...s.env, catalog: null }), [ai]).ais.flatMap((r) => r.files.map((f) => f.path))
    expect(listed).toContain(file)
    expect(install('One.').targets[0]!.action).toBe('same')
    expect(applyRule(s.env, install('Two.'), { project })).toMatchObject([{ ok: true }])
    expect(read(file)).toContain('Two.')
    expect(read(file)).not.toContain('One.')
    expect(applyRule(s.env, planRuleRemoval(s.env, 'style', { ais: [ai], project }), { project })).toMatchObject([{ ok: true }])
    expect(snapshot(s.root, own)).toEqual(before)
  })
})

describe('install and remove (R16 to R19)', () => {
  it('planning writes nothing', () => {
    const s = setup()
    const before = snapshot(s.root)
    planRuleInstall(s.env, rule(), { ais: ['claude', 'cursor', 'codex'], project: true })
    planRuleRemoval(s.env, 'style', { ais: ['claude', 'codex'] })
    expect(snapshot(s.root)).toEqual(before)
  })

  it.each([
    ['a last line break', '# Mine\n\nText.\n'],
    ['no last line break', '# Mine'],
    ['Windows line breaks', `# Mine${CRLF}Text.${CRLF}`],
    ['a byte order mark', `${BOM}# Mine\n`],
    ['only a byte order mark', BOM],
    ['blank lines', '\n\n'],
    ['nothing in it', ''],
  ])('the text of the person comes back byte for byte: %s', (_what, text) => {
    const s = setup()
    write(s.codex, text)
    const plan = planRuleInstall(s.env, rule(), { ais: ['codex'] })
    expect(actions(plan)).toEqual([['codex', 'add']])
    const [done] = applyRule(s.env, plan)
    expect(done!.ok).toBe(true)
    expect(read(done!.copy!)).toBe(text)
    expect(read(s.codex).startsWith(text)).toBe(true)
    if (text.includes(CRLF)) expect(read(s.codex).replaceAll(CRLF, '')).not.toContain('\n')
    expect(actions(planRuleInstall(s.env, rule(), { ais: ['codex'] }))).toEqual([['codex', 'same']])
    const out = planRuleRemoval(s.env, 'style', { ais: ['codex'] })
    expect(actions(out)).toEqual([['codex', 'remove']])
    expect(applyRule(s.env, out)[0]!.ok).toBe(true)
    expect(read(s.codex)).toBe(text)
  })

  it('updates only its own part, between two texts of the person, next to another rule', () => {
    const s = setup()
    write(s.codex, 'Before.')
    applyRule(s.env, planRuleInstall(s.env, rule('One.', 'a'), { ais: ['codex'] }))
    applyRule(s.env, planRuleInstall(s.env, rule('Dotted.', 'a.b'), { ais: ['codex'] }))
    writeFileSync(s.codex, `${read(s.codex)}After.\n`)
    // In one plan, each is planned over what the one before it leaves, and the second writes only over that.
    const [c, d] = ['c', 'd'].map((n) => rule(`Text ${n}.`, n)) as [Rule, Rule]
    const first = planRuleInstall(s.env, c, { ais: ['codex'] })
    const second = planRuleInstall(s.env, d, { ais: ['codex'], written: new Map([[s.codex, first.targets[0]!.after!]]) })
    expect(second.targets[0]).toMatchObject({ action: 'add', before: first.targets[0]!.after })
    expect(applyRule(s.env, second)[0]).toMatchObject({ ok: false, error: 'changed' })
    const alone = readFileSync(s.codex, 'utf8')
    expect([...applyRule(s.env, first), ...applyRule(s.env, second)].map((r) => r.ok)).toEqual([true, true])
    for (const n of ['d', 'c']) applyRule(s.env, planRuleRemoval(s.env, n, { ais: ['codex'] }))
    expect(readFileSync(s.codex, 'utf8')).toBe(alone)
    const update = planRuleInstall(s.env, rule('Two.', 'a'), { ais: ['codex'] })
    expect(actions(update)).toEqual([['codex', 'update']])
    applyRule(s.env, update)
    expect(read(s.codex)).toMatch(/^Before\.\n\n<!--[^\n]*rule:a [^\n]*\nTwo\.\n[^\n]*\n\n<!--[^\n]*rule:a\.b [^\n]*\nDotted\.\n[^\n]*\nAfter\.\n$/)
    applyRule(s.env, planRuleRemoval(s.env, 'a', { ais: ['codex'] }))
    applyRule(s.env, planRuleRemoval(s.env, 'a.b', { ais: ['codex'] }))
    expect(read(s.codex)).toBe('Before.\nAfter.\n')
  })

  it('a file made for the rule leaves with it, but stays when the person wrote in it', () => {
    const s = setup()
    const file = join(s.project, '.cursor', 'rules', 'style.mdc')
    const install = () => applyRule(s.env, planRuleInstall(s.env, rule(), { ais: ['cursor'], project: true }), { project: true })
    const remove = () => {
      const plan = planRuleRemoval(s.env, 'style', { ais: ['cursor'], project: true })
      applyRule(s.env, plan, { project: true })
      return plan.targets[0]!.action
    }
    expect(install()[0]).toMatchObject({ ok: true })
    expect(remove()).toBe('deleteFile')
    expect(() => read(file)).toThrow('ENOENT')
    install()
    writeFileSync(file, `${read(file)}Mine.\n`)
    expect(remove()).toBe('remove')
    expect(read(file)).toBe('---\nalwaysApply: true\n---\n\nMine.\n')
  })

  it('brings a removed rule back: byte for byte in a file as it was left, only the rule in one that changed', () => {
    const s = setup()
    const out = (ai: Ai) => applyRule(s.env, planRuleRemoval(s.env, 'style', { ais: [ai] }))[0]!
    const back = (file: string, copy: string, ai: Ai) => planRuleReturn(s.env, { name: 'style', ais: [ai], file, copy })
    write(s.codex, `Before.${CRLF}`)
    applyRule(s.env, planRuleInstall(s.env, rule(), { ais: ['claude', 'codex'] }))
    writeFileSync(s.codex, `${read(s.codex)}After.`)
    const own = join(s.home, '.claude', 'rules', 'style.md')
    for (const [ai, file] of [['claude', own], ['codex', s.codex]] as const) {
      const was = read(file)
      const { copy } = out(ai)
      const plan = back(file, copy!, ai)!
      expect(plan.targets).toMatchObject([{ exact: true, after: was }])
      expect(applyRule(s.env, plan)[0]!.ok).toBe(true)
      expect(read(file)).toBe(was)
      expect(back(file, copy!, ai)!.targets[0]!.action).toBe('same')
    }
    const { copy } = out('codex')
    writeFileSync(s.codex, 'All new.\n')
    const plan = back(s.codex, copy!, 'codex')!
    expect(plan.targets[0]!.exact).toBeUndefined()
    applyRule(s.env, plan)
    expect(read(s.codex)).toMatch(/^All new\.\n[^]*Write short answers\.\nRun the tests\.\n/)
    // A copy that is gone, has no such rule or was changed by hand gives nothing back.
    const text = read(copy!)
    for (const bad of ['Mine.', text.replace('Run the tests.', 'Run all.'), null]) {
      if (bad === null) rmSync(copy!)
      else writeFileSync(copy!, bad)
      expect(back(s.codex, copy!, 'codex')).toBeNull()
    }
  })

  it('stops at a file that is not ours, a part changed by hand, broken marks and an unreadable file', () => {
    const s = setup()
    const own = join(s.home, '.claude', 'rules', 'style.md')
    const install = (ai: Ai) => problems(planRuleInstall(s.env, rule('New.'), { ais: [ai] }))
    const remove = (ai: Ai) => problems(planRuleRemoval(s.env, 'style', { ais: [ai] }))
    expect(remove('claude')).toEqual([['claude', 'absent']])
    write(own, 'Mine.\n')
    expect(install('claude')).toEqual([['claude', 'taken']])
    expect(remove('claude')).toEqual([['claude', 'absent']])
    applyRule(s.env, planRuleInstall(s.env, rule(), { ais: ['codex'] }))
    const good = read(s.codex)
    writeFileSync(s.codex, good.replace('Run the tests.', 'Run all.'))
    expect([install('codex'), remove('codex')]).toEqual([[['codex', 'edited']], [['codex', 'edited']]])
    writeFileSync(s.codex, good.replace(/<!-- \/.*-->/, ''))
    expect([install('codex'), remove('codex')]).toEqual([[['codex', 'damaged']], [['codex', 'damaged']]])
    writeFileSync(s.codex, good + good)
    expect(remove('codex')).toEqual([['codex', 'damaged']])
    writeFileSync(s.codex, Buffer.from([0xc3, 0x28]))
    expect([install('codex'), remove('codex')]).toEqual([[['codex', 'unreadable']], [['codex', 'unreadable']]])
  })

  it('leaves alone a file that changed after the plan, or that showed up', () => {
    const s = setup()
    const plan = planRuleInstall(s.env, rule(), { ais: ['claude', 'codex'] })
    writeFileSync(s.codex, 'Changed.')
    write(join(s.home, '.claude', 'rules', 'style.md'), 'Mine.')
    const before = snapshot(s.root)
    expect(applyRule(s.env, plan).map((r) => r.error)).toEqual(['changed', 'changed'])
    expect(snapshot(s.root)).toEqual(before)
  })

  it('writes nothing when the copy cannot be made, and never replaces a copy', () => {
    const s = setup()
    const now = new Date(2027, 0, 1, 9, 0, 0)
    const folder = join(s.home, '.specialist-agent', 'removed', 'codex', 'rules')
    applyRule(s.env, planRuleInstall(s.env, rule('1'), { ais: ['codex'] }), { now })
    applyRule(s.env, planRuleInstall(s.env, rule('2'), { ais: ['codex'] }), { now })
    expect(readdirSync(folder)).toHaveLength(2)
    const other = setup()
    write(join(other.home, '.specialist-agent', 'removed', 'codex'), 'a file in the way')
    const before = snapshot(other.root)
    expect(applyRule(other.env, planRuleInstall(other.env, rule(), { ais: ['codex'] }))[0]!.ok).toBe(false)
    expect(snapshot(other.root)).toEqual(before)
  })

  it('does not follow a link out of the project', () => {
    const s = setup()
    const outside = join(s.root, 'outside')
    mkdirSync(outside)
    // `junction` needs no permission on Windows and is ignored elsewhere.
    rmSync(join(s.project, '.cursor'), { recursive: true, force: true })
    mkdirSync(join(s.project, '.cursor'))
    symlinkSync(outside, join(s.project, '.cursor', 'rules'), 'junction')
    expect(problems(planRuleInstall(s.env, rule(), { ais: ['cursor'], project: true }))).toEqual([['cursor', 'link']])
    expect(readdirSync(outside)).toEqual([])
  })

  it('says a link in the place of the file is a link, also when it leads nowhere', () => {
    for (const target of ['there', 'nowhere']) {
      const s = setup()
      mkdirSync(join(s.root, 'there'))
      const file = join(s.home, '.claude', 'rules', 'style.md')
      mkdirSync(join(s.home, '.claude', 'rules'), { recursive: true })
      symlinkSync(join(s.root, target), file, 'junction')
      expect(problems(planRuleInstall(s.env, rule(), { ais: ['claude'] })), target).toEqual([['claude', 'link']])
    }
  })
})
