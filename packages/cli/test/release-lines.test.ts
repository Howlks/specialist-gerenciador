// What a new version changes, in the terminal: the same sentences as the window's (core/cli-update-and-list.md R5), in both languages.
import { afterEach, describe, expect, it } from 'vitest'
import type { InstructionWhy, ReleaseView } from '@specialist-agent/manager/shared/types'
import { resources as en } from '../../../apps/manager/src/interface/src/i18n/en/resources.ts'
import { resources as pt } from '../../../apps/manager/src/interface/src/i18n/pt/resources.ts'
import { useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { notesLines, releaseLines } from '../src/release-lines.ts'
import { fmtDate } from '../src/ui.ts'

const [FROM, TO] = ['a'.repeat(40), 'b'.repeat(40)]
const view: ReleaseView = {
  commit: TO,
  from: 'c'.repeat(40),
  partial: true,
  summary: { from: FROM, at: '2026-12-01', findings: ['nothing-we-know'], rulesChanged: true, instructions: { files: ['SKILL.md'], lines: 3 }, added: 2, removed: 1, scripts: [{ file: 'package.json', name: 'postinstall' }], access: { tools: [], hooks: ['Stop'] } },
  asks: { internet: [{ kind: 'tool', value: 'WebFetch' }], terminal: [{ kind: 'hook', value: 'Stop' }], outside: [] },
  text: { files: [{ path: 'SKILL.md', status: 'changed', before: { text: 'Old\u001b[31m.', cut: false }, after: { text: null, cut: false } }], more: 2 },
}
const read = (v: ReleaseView, explain = false) => releaseLines(v, { explain }).map((l) => l.text)

afterEach(() => useManagerLanguage(process.env, 'pt'))

describe.each([['pt', pt], ['en', en]] as const)('the summary of a new version in %s', (lang, dict) => {
  const w = dict as unknown as Record<string, string & ((...a: unknown[]) => string)>

  it("has the window's sentences, in its order", () => {
    useManagerLanguage(process.env, lang)
    expect(read(view)).toEqual([
      `${w['cl.asks.internet']} ${w['cl.because']} WebFetch`,
      `${w['cl.asks.terminal']} ${w['cl.because']} ${w['cl.hookEvent']!('Stop')}`,
      w['cl.releasedOn']!('bbbbbbb', fmtDate('2026-12-01')),
      w['cl.partial']!('aaaaaaa', 'ccccccc'),
      w['cl.instructions']!(1, 3),
      w['cl.files']!(2, 1),
      w['cl.scripts']!('package.json: postinstall'),
      w['cl.rulesChanged'],
      w['cl.findings'],
      '- nothing-we-know',
      w['cl.textH'],
      `- SKILL.md (${w['cl.st.changed']})`,
      w['cl.more']!(2),
    ])
    expect(read({ ...view, from: null })).toContain(w['cl.partial']!('aaaaaaa', ''))
    for (const why of ['no-commit', 'no-git', 'no-net', 'fetch-failed', 'too-many-files'] satisfies InstructionWhy[]) expect(read({ ...view, text: { why } }).at(-1)).toBe(w[`cl.why.${why}`])
    expect(read({ ...view, text: { files: [], more: 0 } }).at(-1)).toBe(w['cl.noText'])
  })

  it('--explain brings the text of both sides, without control characters', () => {
    useManagerLanguage(process.env, lang)
    const lines = read(view, true)
    expect(lines).toContain(`${w['cl.before']}:`)
    expect(lines).toContain(w['cl.tooBig'])
    expect(lines.find((l) => l.includes('Old'))).toBeDefined()
    expect(lines.join('\n')).not.toContain('\u001b')
  })
})

it('without a reviewed version, the start of the notes and where the rest is', () => {
  const notes = Array.from({ length: 20 }, (_, i) => `line ${i}`).join('\n')
  const lines = notesLines({ title: 'v2', notes, url: 'https://github.com/a/b/releases/v2' } as never).map((l) => l.text)
  expect(lines.slice(0, 2)).toEqual(['v2', 'line 0'])
  expect(lines).toContain('...')
  expect(lines.at(-1)).toContain('https://github.com/a/b/releases/v2')
})
