// The measured score (core/eval-score.md): the check of data/evaluations.json, what the screens show, the filter and the order.
import { describe, expect, it } from 'vitest'
import { evaluationField, evaluationProblems } from '../../../scripts/evaluations.mjs'
import { evaluationOf, evaluationView } from '../src/evaluation.ts'
import { activeFilterCount, emptyFilter, filterEntries, fromParams, hasFilterInUrl, hasScores, packAttributes, sortOrders, toParams, type Entry } from '../src/filters.ts'
import { orderLabel, scoreLabel } from '../src/filter-texts.ts'

const COMMIT = 'a'.repeat(40)
// A made-up measurement, only for the tests: the catalog has none until curation measures one.
const measured = {
  task: 'Crie uma página de preços com três planos.',
  taskEn: 'Build a pricing page with three plans.',
  model: 'test-model',
  evaluatedOn: '2026-12-20',
  commit: COMMIT,
  runs: 10,
  without: { success: 55, tokens: 12000 },
  with: { success: 90, tokens: 9000 },
}
const items = [{ id: 'a-skill', kind: 'skill' }, { id: 'an-app', kind: 'app' }]
const file = (e: unknown, id = 'a-skill') => ({ version: 1, items: { [id]: e } })
const problems = (e: unknown, id?: string) => evaluationProblems(file(e, id), items).join('\n')

describe('data/evaluations.json (R1 to R3)', () => {
  it('a complete evaluation passes, and no file is no problem', () => {
    expect(problems(measured)).toBe('')
    expect(evaluationProblems(undefined, items)).toEqual([])
  })
  it('refuses what is not a skill, an unknown field and numbers outside the limits', () => {
    expect(problems(measured, 'an-app')).toMatch(/only a skill/)
    expect(problems(measured, 'nothing')).toMatch(/no item with this id/)
    expect(problems({ ...measured, gain: 35 })).toMatch(/unknown field "gain"/)
    expect(problems({ ...measured, runs: 4 })).toMatch(/"runs"/)
    expect(problems({ ...measured, with: { success: 101, tokens: 1 } })).toMatch(/"with"/)
    expect(problems({ ...measured, without: { success: 1, tokens: 0 } })).toMatch(/"without"/)
    expect(problems({ ...measured, commit: 'abc' })).toMatch(/"commit"/)
    expect(problems({ ...measured, evaluatedOn: '2026-02-30' })).toMatch(/"evaluatedOn"/)
    expect(problems({ ...measured, taskEn: 'short' })).toMatch(/"taskEn"/)
    expect(problems(null)).toMatch(/not an object/)
    expect(evaluationProblems({ version: 2, items: {} }, items)).toHaveLength(1)
    expect(evaluationProblems({ ...file(measured), other: 1 }, items).join()).toMatch(/unknown field "other"/)
  })
  it('the gain is computed, and an item without a measurement gets nothing (R5)', () => {
    expect(evaluationField(file(measured), 'a-skill')).toEqual({ ...measured, gain: 35 })
    expect(evaluationField(file(measured), 'an-app')).toBeUndefined()
    expect(evaluationField(file(measured), 'constructor')).toBeUndefined()
    expect(evaluationField(undefined, 'a-skill')).toBeUndefined()
  })
})

const item = { evaluation: { ...measured, gain: 35 }, security: { commit: COMMIT } }

describe('what the screens show (R6, R12, R14)', () => {
  it('a malformed evaluation of a downloaded catalog counts as none', () => {
    expect(evaluationOf(item)?.gain).toBe(35)
    for (const bad of [undefined, null, 'x', { ...item.evaluation, gain: 200 }, { ...item.evaluation, with: null }, { ...item.evaluation, without: { success: '1', tokens: 1 } }, { ...item.evaluation, model: undefined }])
      expect(evaluationView({ evaluation: bad }, 'pt')).toBeNull()
    expect(evaluationOf(null)).toBeNull()
  })
  it('both sides, the gain, the token change and the source, in both languages', () => {
    const pt = evaluationView(item, 'pt')!
    expect(pt).toMatchObject({ title: 'Nota medida', task: measured.task, gain: '+35 pontos', tokenChange: '−25% de tokens', source: '10 rodadas, test-model, 20/12/2026', stale: null })
    expect(pt.rows).toEqual([
      { id: 'without', label: 'Sem a skill', success: '55%', tokens: '12.000' },
      { id: 'with', label: 'Com a skill', success: '90%', tokens: '9.000' },
    ])
    expect(evaluationView(item, 'en')).toMatchObject({ task: measured.taskEn, gain: '+35 points', tokenChange: '−25% tokens', source: '10 runs, test-model, 2026-12-20' })
  })
  it('a loss shows as a loss; another analyzed commit warns, and no analysis does not', () => {
    const worse = { ...item.evaluation, gain: -1 }
    expect(evaluationView({ evaluation: worse }, 'pt')!.gain).toBe('−1 ponto')
    expect(evaluationView({ ...item, security: { commit: 'b'.repeat(40) } }, 'pt')!.stale).toMatch(/mudou depois/)
    expect(evaluationView({ evaluation: worse }, 'pt')!.stale).toBeNull()
  })
})

describe('filter and order (R7 to R11)', () => {
  const attrs = packAttributes([])
  const entry = (id: string, score: number | null, stars: number): Entry =>
    ({ id, pack: false, name: id, nameEn: id, items: [id], search: { name: [], tags: [], text: [] }, attrs: { ...attrs, score, stars } })
  const entries = [entry('none', null, 900), entry('low', 5, 10), entry('high', 40, 20), entry('worse', -10, 30)]
  const ids = (change: object) => filterEntries(entries, { ...emptyFilter(), ...change }, { now: 0 }).list.map((e) => e.id)

  it('a minimum leaves out the unmeasured; the order puts them last', () => {
    expect(ids({ minScore: 10 })).toEqual(['high'])
    expect(ids({ order: 'score' })).toEqual(['high', 'low', 'worse', 'none'])
    expect(attrs.score).toBeNull()
    expect(activeFilterCount({ ...emptyFilter(), minScore: 10 })).toBe(1)
  })
  it('goes through the address, capped at 100; nonsense is off', () => {
    const p = toParams({ ...emptyFilter(), minScore: 25, order: 'score' })
    expect(p.toString()).toBe('score=25&order=score')
    expect(fromParams(p)).toMatchObject({ minScore: 25, order: 'score' })
    expect(fromParams(new URLSearchParams('score=900')).minScore).toBe(100)
    for (const bad of ['-5', '0', 'x']) expect(fromParams(new URLSearchParams({ score: bad })).minScore).toBe(0)
    expect(hasFilterInUrl(new URLSearchParams('score=10'))).toBe(true)
  })
  it('without any measured skill, no screen offers the order', () => {
    const none = entries.slice(0, 1)
    expect(hasScores(none)).toBe(false)
    expect(sortOrders(none)).not.toContain('score')
    expect(sortOrders(none, 'score')).toContain('score')
    expect(sortOrders(entries)).toContain('score')
    expect(orderLabel('score', 'pt')).toBe('Maior nota')
    expect(scoreLabel(10, 'pt')).toBe('+10 pontos ou mais')
    expect(scoreLabel(0, 'en')).toBe('Any')
  })
})
