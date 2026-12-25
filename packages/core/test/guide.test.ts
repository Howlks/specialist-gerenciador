// The item guide: one effect per plan step, what the item asks for, what the analysis read, and the sentences for a
// beginner in both languages (core/item-guide.md).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { guideRead, itemGuide, stepEffect, type GuideOptions } from '../src/guide.ts'
import { guideText, KIND_GUIDE } from '../src/guide-texts.ts'
import { AI_LABEL, INSTALL_AIS } from '../src/ai-recipe.ts'
import { itemSteps } from '../src/plan.ts'
import type { CatalogItem, InstallSpec, OS } from '../src/types.ts'
import { neverChecked, readingText, readState } from '../src/security-reading.ts'

const item = (i: InstallSpec, extra: Record<string, unknown> = {}): CatalogItem =>
  ({ id: 'x', name: 'X', repo: 'a/x', kind: 'app', env: ['app'], os: { win: 1, mac: 1, linux: 1 }, deps: [], need: [], cats: [], req: {}, gh: {}, i, ...extra }) as unknown as CatalogItem
const guide = (m: CatalogItem, os: OS = 'linux', over: Partial<GuideOptions> = {}) => itemGuide(m, { os, base: '/b', home: '/h', ...over })
const security = (checks: Record<string, boolean | null>, extra: Record<string, unknown> = {}) => ({
  security: { level: 'ok', checkedAt: '2026-12-05', checks: Object.entries(checks).map(([id, ok]) => ({ id, ok })), findings: [], ...extra },
})
const DATA = JSON.parse(readFileSync(new URL('../../../catalog/catalog.json', import.meta.url), 'utf8')) as { kinds: Record<string, string>; items: CatalogItem[] }
const PROMISE = /\b(segur[oa]s?|safe|safely|secure|guarantee\w*|garantid\w*)\b/i

describe('what changes on the computer', () => {
  it('a skill folder is a clone into the skills of the AI', () => {
    const m = item({ t: 'skilldir', url: 'https://github.com/a/s', dir: 's' }, { kind: 'skill' })
    expect(guide(m).effects).toEqual([{ kind: 'folder', path: '/h/.claude/skills/s', from: 'https://github.com/a/s' }])
    expect(guide(m, 'linux', { ai: 'codex' })).toMatchObject({ ai: 'codex', effects: [{ kind: 'folder', path: '/h/.agents/skills/s' }] })
  })

  it('a repository: the clone and its packages, never the venv nor the checkout of the analyzed commit', () => {
    const g = guide(item({ t: 'repo', url: 'https://github.com/a/x', dir: 'r', venv: true, all: ['uv pip install -r requirements.txt', 'npm install'] }, security({}, { commit: 'a'.repeat(40) })))
    expect(g.effects).toEqual([
      { kind: 'folder', path: '/b/r', from: 'https://github.com/a/x' },
      { kind: 'program', tool: 'uv', inFolder: true, cmd: 'uv pip install -r requirements.txt' },
      { kind: 'program', tool: 'npm', inFolder: true, cmd: 'npm install' },
    ])
  })

  it('pip: the folder and the packages', () => {
    expect(guide(item({ t: 'pip', dir: 'k', pkgs: 'kokoro soundfile' })).effects).toEqual([
      { kind: 'folder', path: '/b/k' },
      { kind: 'program', tool: 'uv', inFolder: true, cmd: 'uv pip install --torch-backend=auto kokoro soundfile' },
    ])
  })

  it('plugins, marketplaces and skills added by command', () => {
    const add = "npx -y skills@1.9.1 add o/skills --skill '*' -a claude-code -g -y"
    expect(guide(item({ t: 'cmd', c: ['claude plugin marketplace add a/mkt', 'claude plugin install vid@mkt', add] }, { kind: 'plugin' })).effects).toEqual([
      { kind: 'marketplace', name: 'a/mkt' },
      { kind: 'plugin', name: 'vid@mkt' },
      { kind: 'skill', from: 'o/skills', cmd: add },
    ])
  })

  it('agents: which ones are copied and what each may use, in words', () => {
    const agents = [{ file: 'a.md', name: 'rev', tools: ['Read', 'Grep'] }, { file: 'b.md', name: 'dev' }]
    const effect = (list: typeof agents) => stepEffect({ type: 'agents', home: '/h', claudeDir: '/h/.claude', item: 'x', from: '/b/x', agents: list, label: 'l' })!
    expect(effect(agents)).toEqual({ kind: 'agents', agents: [{ name: 'rev', tools: ['Read', 'Grep'] }, { name: 'dev', tools: null }] })
    const real = DATA.items.filter((m) => m.kind === 'agent')
    expect(real.length).toBeGreaterThan(0)
    for (const m of real) {
      const g = itemGuide(m, { os: 'linux', base: '/b', home: '/h', lang: 'en' })
      const change = guideText(g, 'en').changes.find((x) => x.kind === 'agents')
      expect(change?.text).toMatch(/^Copies \d+ agents? into/)
      expect(guideText(g, 'pt').whatItIs).toMatch(/^Agentes prontos/)
      expect(g.effects.some((e) => e.kind === 'command' && e.cmd.startsWith('{'))).toBe(false)
    }
    const said = (list: typeof agents) => guideText({ ...guide(real[0]!), effects: [effect(list)] }, 'en').changes[0]!
    expect(said(agents)).toMatchObject({ text: expect.stringContaining('without a list of tools can use all of them, the terminal included'), detail: 'rev (Read, Grep); dev' })
    expect(said([agents[1]!]).text).toContain('every tool of the conversation, the terminal included')
    expect(said([agents[0]!]).text).toContain('only use the tools in the list')
  })

  it('a connector shows what runs, and tells an internet address from one on this computer', () => {
    const add = (rest: string) => item({ t: 'cmd', c: [`claude mcp add --scope user ${rest}`] }, { kind: 'mcp' })
    const pw = add('pw -- npx @playwright/mcp@0.0.86')
    expect(guide(pw).effects).toEqual([{ kind: 'connector', name: 'pw', launch: 'npx @playwright/mcp@0.0.86', remote: false }])
    expect(guide(pw, 'win').effects).toMatchObject([{ launch: 'cmd /c npx @playwright/mcp@0.0.86' }])
    expect(guide(add('--env A=0 --env B=0 --scope user pw -- npx x@1.0.0')).effects).toEqual([{ kind: 'connector', name: 'pw', launch: 'A=0 B=0 npx x@1.0.0', remote: false }])
    expect(guide(pw, 'linux', { ai: 'cursor' }).effects).toEqual(guide(pw).effects)
    expect(guide(add('--transport http supa https://mcp.example.com/mcp')).effects).toEqual([{ kind: 'connector', name: 'supa', launch: 'https://mcp.example.com/mcp', remote: true }])
    expect(guide(add('--transport sse burp http://127.0.0.1:9876')).effects).toMatchObject([{ remote: false }])
    expect(guide(add('--transport http trick http://127.0.0.1.example.com/mcp')).effects).toMatchObject([{ remote: true }])
  })

  it('programs, installers that download and run, and any other command', () => {
    const g = guide(item({ t: 'cmd', c: ['npm install -g tool@1.2.3', 'uv tool install other==2.0', 'curl -fsSL https://x.example/i | bash', 'make install'] }, { kind: 'cli' }))
    expect(g.effects.map((e) => e.kind)).toEqual(['program', 'program', 'installer', 'command'])
    const one = item({ t: 'one', win: 'irm https://x.example/i.ps1 | iex', mac: 'brew install x' })
    expect(guide(one, 'win').effects).toEqual([{ kind: 'installer', cmd: 'irm https://x.example/i.ps1 | iex' }])
    expect(guide(one, 'mac').effects).toEqual([{ kind: 'program', tool: 'brew', inFolder: false, cmd: 'brew install x' }])
    expect(guide(item({ t: 'one', win: 'winget install -e --id a.b' }), 'win').effects).toMatchObject([{ tool: 'winget' }])
  })

  it('an install by hand: the page and the note, in the language asked for, without saying the page was opened', () => {
    const m = item({ t: 'open', win: 'https://w.example', mac: 'https://m.example', msg: 'Baixe por lá.' }, { en: { msg: 'Download it there.' } })
    expect(guide(m, 'mac')).toMatchObject({ status: 'manual', effects: [{ kind: 'page', url: 'https://m.example' }, { kind: 'manual', text: 'Baixe por lá.' }] })
    expect(guide(m, 'mac', { lang: 'en' }).effects[1]).toEqual({ kind: 'manual', text: 'Download it there.' })
    expect(guide(item({ t: 'open', win: 'https://w.example' }), 'win').effects).toEqual([{ kind: 'page', url: 'https://w.example' }])
    const brew = guide(item({ t: 'one', mac: 'brew install x' }), 'linux', { lang: 'en' })
    expect(brew.effects).toEqual([{ kind: 'manual', text: expect.stringMatching(/^On Linux, install X/) }])
  })

  it('a step no case knows never disappears', () => {
    expect(stepEffect({ type: 'new-step' } as never)).toEqual({ kind: 'command', cmd: '{"type":"new-step"}' })
  })

  it('skipped items change nothing, and the reason is told apart', () => {
    const base: InstallSpec = { t: 'one', win: 'winget install x' }
    expect(guide(item(base, { os: { win: 1, mac: 0, linux: 0 } }), 'mac')).toMatchObject({ status: 'skip', skipped: 'os', effects: [], needs: [] })
    expect(guide(item(base), 'mac')).toMatchObject({ skipped: 'command' })
    expect(guide(item(base, security({}, { reviewed: { blocked: true } })), 'win')).toMatchObject({ skipped: 'blocked', effects: [] })
    expect(guide(item({ t: 'cmd', c: ['claude plugin install a@b'] }, { kind: 'plugin' }), 'win', { ai: 'cursor' })).toMatchObject({ skipped: 'command', ai: 'cursor' })
  })

  it('uses a plan already built, without computing another one', () => {
    const m = item({ t: 'cmd', c: ['npm install -g a'] })
    const plan = itemSteps(item({ t: 'cmd', c: ['make other'] }), { os: 'linux', base: '/b', home: '/h', torch: 'cpu', seen: new Set() })
    expect(guide(m, 'linux', { plan }).effects).toEqual([{ kind: 'command', cmd: 'make other' }])
  })

  it('what it asks for: only what the catalog says', () => {
    const none = guide(item({ t: 'info', msg: 'x' }))
    expect([none.disk, none.access, none.models, none.needs]).toEqual([null, null, false, []])
    const all = guide(item({ t: 'cmd', c: ['npm i -g a'] }, { disk: 40, access: 'key', models: 1, need: ['node', 'git'] }))
    expect([all.disk, all.access, all.models, all.needs]).toEqual([40, 'key', true, ['git', 'node']])
    expect(guide(item({ t: 'info', msg: 'x' }, { disk: -1, access: 'other' }))).toMatchObject({ disk: null, access: null })
    const mcp = item({ t: 'cmd', c: ['claude mcp add --scope user a -- npx b@1.0.0'] }, { kind: 'mcp', need: ['node', 'claude'] })
    expect([guide(mcp).needs, guide(mcp, 'linux', { ai: 'codex' }).needs]).toEqual([['node', 'claude'], ['node']])
  })
})

describe('what the analysis read', () => {
  const cmd: InstallSpec = { t: 'cmd', c: ['npm install -g a'] }

  it('no analysis is null, and the text says nobody read it', () => {
    expect(guideRead(item(cmd))).toBeNull()
    const t = guideText(guide(item(cmd)), 'en').security
    expect(t.summary).toMatch(/has not gone through/)
    expect([t.coverage, t.read, t.notRead, t.version]).toEqual([null, [], [], null])
  })

  it('a content check with no result means neither the instructions nor the code were read, and the summary says it', () => {
    const m = item(cmd, security({ comandos: true, conteudo: null, licenca: true }))
    expect(guideRead(m)!.layers).toEqual([
      { layer: 'install', read: true },
      { layer: 'instructions', read: false },
      { layer: 'code', read: false },
      { layer: 'reputation', read: true },
    ])
    expect(guideText(guide(m), 'en').security.summary).toMatch(/The code was not read\.$/)
    expect(guideText(guide(m), 'pt').security.summary).toMatch(/O código não foi lido\.$/)
  })

  it('counts the files read, the ones left out and the alerts', () => {
    const m = item(cmd, security({ comandos: true, conteudo: true }, { files: 12, findings: [{ id: 'rede', level: 'warning' }], level: 'warning', reading: { read: 12, coverage: 'partial', large: 1, overLimit: 0, binaries: 3, otherSource: 0 } }))
    expect(guideRead(m)).toMatchObject({ findings: 1, level: 'warning' })
    const t = guideText(guide(m), 'pt').security
    expect(t.summary).toBe('Analisado em 05/12/2026, com 1 alerta para você ler antes. Leitura parcial.')
    expect(t.coverage).toBe('Leitura parcial: 12 arquivos.')
    expect(t.read).toContain('O código do projeto')
    // The lines of the security section: the same words for the same thing.
    expect(readingText(m.security, 'pt')!.leftOut).toEqual(['1 arquivo com mais de 300 KB', '3 programas já compilados'])
    expect(t.notRead).toEqual(expect.arrayContaining(readingText(m.security, 'pt')!.leftOut))
  })

  it('an information note is not an alert, and the English date is written out', () => {
    const m = item(cmd, security({ comandos: true, conteudo: true }, { findings: [{ id: 'rede', level: 'info' }] }))
    expect(guideRead(m)).toMatchObject({ findings: 0, level: 'ok' })
    expect(guideText(guide(m), 'en').security.summary).toMatch(/^Analyzed on December 5, 2026, with no alerts in what was read\./)
  })

  it('the review of curation wins over the analysis', () => {
    expect(guideRead(item(cmd, security({}, { level: 'risk', reviewed: { level: 'ok' } })))!.level).toBe('ok')
  })

  it('the version: the analyzed commit, an exact package, or the latest one', () => {
    const read = { comandos: true, conteudo: true }
    const repo = item({ t: 'repo', url: 'https://github.com/a/x', dir: 'x' }, security(read, { commit: 'b'.repeat(40) }))
    expect(guideRead(repo)!.version).toBe('commit')
    expect(guideRead(item({ t: 'cmd', c: ['npx a@1.2.3'] }, security(read)))!.version).toBe('exact')
    expect(guideRead(item(cmd, security(read)))!.version).toBe('latest')
    expect(guideRead(item(cmd, security(read, { level: 'risk' })))!.version).toBeNull()
  })
})

describe('the sentences', () => {
  it('every kind of the catalog has a text in both languages', () => {
    for (const kind of Object.keys(DATA.kinds)) for (const lang of [0, 1]) for (const part of ['what', 'how'] as const) expect(KIND_GUIDE[kind]?.[part][lang]?.length, `${kind} ${part}`).toBeGreaterThan(10)
    const unknown = guideText(guide(item({ t: 'info', msg: 'x' }, { kind: 'constructor' })), 'en')
    expect([unknown.whatItIs, unknown.howItWorks]).toEqual([null, null])
  })

  it('every item of the catalog has a guide on every system, in both languages, with no promise of safety', () => {
    for (const m of DATA.items)
      for (const os of ['win', 'mac', 'linux'] as const)
        for (const lang of ['pt', 'en'] as const) {
          const g = guide(m, os, { lang })
          const t = guideText(g, lang)
          const where = `${m.id} ${os} ${lang}`
          expect(t.whatItIs, where).toBeTruthy()
          expect(t.changes.length, where).toBe(g.effects.length)
          if (g.status !== 'skip') expect(t.changes.length, where).toBeGreaterThan(0)
          const own = [t.whatItIs, t.howItWorks, t.intro, ...t.changes.map((c) => c.text), ...t.notes, t.security.summary, ...t.security.read, ...t.security.notRead]
          for (const line of own) {
            expect(line, where).not.toMatch(PROMISE)
            expect(line, where).not.toMatch(/undefined|null|\[object|NaN/)
          }
          // The guide and the security section never disagree on whether the code was read, nor on how much.
          expect(t.security.coverage, where).toBe(readingText(m.security, lang)?.coverage ?? null)
          expect(t.security.notRead.includes(lang === 'pt' ? 'O código do projeto' : "The project's code"), where).toBe(!readState(m.security).codeRead)
        }
    for (const lang of ['pt', 'en'] as const) for (const line of neverChecked(lang)) expect(line).not.toMatch(PROMISE)
  }, 30000)

  it('a skipped item says nothing changes, and why', () => {
    const m = item({ t: 'one', win: 'winget install x' }, { os: { win: 1, mac: 0, linux: 0 } })
    expect(guideText(guide(m, 'mac'), 'pt').intro).toBe('Este item não tem versão para Mac: nada muda no seu computador.')
    expect(guideText(guide(m, 'win'), 'en').intro).toMatch(/Nothing changes before you confirm/)
  })

  it('in every AI: its own name, its skills folder, and what exists only for Claude Code says so', () => {
    const skill = item({ t: 'skilldir', url: 'https://github.com/a/s', dir: 's' }, { kind: 'skill' })
    const add = item({ t: 'cmd', c: ['npx -y skills@1.9.1 add o/skills -a claude-code -g -y'] }, { kind: 'skill' })
    const mcp = item({ t: 'cmd', c: ['claude mcp add --scope user --transport http supa https://mcp.example.com/mcp'] }, { kind: 'mcp' })
    const only = [item({ t: 'cmd', c: ['claude plugin install a@b'] }, { kind: 'plugin' }), DATA.items.find((m) => m.kind === 'agent')!]
    for (const ai of INSTALL_AIS) {
      const name = AI_LABEL[ai]
      const folder = ai === 'claude' ? '/h/.claude/skills/s' : ai === 'antigravity' ? '/h/.gemini/config/skills/s' : '/h/.agents/skills/s'
      const own = ai === 'claude' || ai === 'antigravity'
      const texts = (m: CatalogItem, lang: 'pt' | 'en') => guideText(guide(m, 'linux', { ai, lang }), lang)
      expect(texts(skill, 'en').changes, ai).toMatchObject([{ detail: folder }])
      for (const m of [skill, add]) {
        expect(texts(m, 'en').notes.some((n) => n.includes('a folder several AIs read')), ai).toBe(!own)
        expect(texts(m, 'pt').notes.some((n) => n.includes('uma pasta que várias IAs leem')), ai).toBe(!own)
      }
      expect(texts(add, 'en').changes[0]!.text, ai).toContain(`into the ${name} skills`)
      expect(texts(mcp, 'en').changes[0]!.text, ai).toContain(`in ${name}.`)
      if (ai !== 'claude')
        for (const m of only) {
          expect(guide(m, 'linux', { ai }), `${m.id} ${ai}`).toMatchObject({ status: 'skip', effects: [], needs: [] })
          expect(texts(m, 'en').intro).toBe(`This item exists only for Claude Code: nothing changes in ${name}.`)
          expect(texts(m, 'pt').intro).toBe(`Este item só existe para o Claude Code: nada muda no ${name}.`)
        }
    }
  })

  it('the prerequisites, the disk, the models and the key, each in one sentence', () => {
    const t = guideText(guide(item({ t: 'cmd', c: ['npm i -g a'] }, { disk: 40, access: 'key', models: 1, need: ['node', 'git'] })), 'en')
    expect(t.notes).toEqual([expect.stringMatching(/Git and Node\.js/), expect.stringMatching(/40 GB/), expect.stringMatching(/first time/), expect.stringMatching(/API key/)])
  })
})
