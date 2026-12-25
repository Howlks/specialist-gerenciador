// The window says in the plan, before anything runs, that a program updates itself (core/install-plan.md R15).
import { expect, test } from 'vitest'
import { planWarnings } from '../../src/interface/src/features/plan/planWarnings'
import type { Catalog, CatalogItem } from '../../src/shared/catalog'
import type { Plan } from '../../src/shared/types'

test("a program that updates itself shows the item's note in the window language", () => {
  const m = { id: 'x', name: 'X', note: 'Se atualiza sozinho.', en: { note: 'It updates itself.' } } as unknown as CatalogItem
  const plan = { warnings: [{ k: 'updates', ids: ['x'] }] } as unknown as Plan
  const say = (en: boolean) => planWarnings(plan, { x: m }, {} as Catalog, (i, field) => String((en && (i.en as Record<string, unknown>)[field]) || i[field]), (() => '') as never)
  expect(say(false)).toEqual(['X: Se atualiza sozinho.'])
  expect(say(true)).toEqual(['X: It updates itself.'])
})
