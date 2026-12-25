// The window says in the plan, before anything runs, that a program updates itself (core/install-plan.md R15).
import { expect, test } from 'vitest'
import { planWarnings } from '../../src/interface/src/features/plan/planWarnings'
import type { Catalog, CatalogItem } from '../../src/shared/catalog'
import type { Plan } from '../../src/shared/types'
import { screens as en } from '../../src/interface/src/i18n/en/screens'
import { screens as pt } from '../../src/interface/src/i18n/pt/screens'

test('items that install the newest version there is are named in one line, in the window language', () => {
  const byId = { a: { id: 'a', name: 'A' }, b: { id: 'b', name: 'B' } } as unknown as Record<string, CatalogItem>
  const plan = { warnings: [{ k: 'newest', ids: ['a', 'b'] }] } as unknown as Plan
  const say = (texts: object) => planWarnings(plan, byId, {} as Catalog, (i) => String(i.name), ((k: string, l: string) => (texts as Record<string, (l: string) => string>)[k]!(l)) as never)
  expect(say(pt)).toEqual(['Instalam a versão mais nova que houver na hora, que pode ser mais nova que a analisada: A, B.'])
  expect(say(en)).toEqual(['Install the newest version there is at that moment, which can be newer than the one analyzed: A, B.'])
})

test("a program that updates itself shows the item's note in the window language", () => {
  const m = { id: 'x', name: 'X', note: 'Se atualiza sozinho.', en: { note: 'It updates itself.' } } as unknown as CatalogItem
  const plan = { warnings: [{ k: 'updates', ids: ['x'] }] } as unknown as Plan
  const say = (en: boolean) => planWarnings(plan, { x: m }, {} as Catalog, (i, field) => String((en && (i.en as Record<string, unknown>)[field]) || i[field]), (() => '') as never)
  expect(say(false)).toEqual(['X: Se atualiza sozinho.'])
  expect(say(true)).toEqual(['X: It updates itself.'])
})
