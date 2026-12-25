/** @vitest-environment jsdom */
// Rules inside an install plan, on the demo (manager/install-plan-and-advanced-use.md R25): the file and the whole text
// before the button, the reason of the one that stays out, the check of the risk seal and the job.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { PlanModal } from '../../src/interface/src/features/plan/PlanModal'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { Lang, Plan } from '../../src/shared/types'

afterEach(cleanup)
const IDS = ['rule-focused-changes', 'rule-secure-code', 'caveman']

async function setup(lang: Lang = 'en') {
  const api = createDemoApi()
  const store = createStore({ ...initialState(await api.boot()), lang })
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={{ ids: IDS, from: 'site', action: 'install' }} />
    </AppProvider>,
  )
  return { api, store }
}

test('each rule shows its file and its whole text, and goes with the rest of the plan', async () => {
  const { api, store } = await setup()
  const box = await screen.findByRole('dialog', { name: /^Install 3 items/ })
  expect(within(box).getByRole('heading', { name: 'The 2 rules of this plan' })).toBeTruthy()
  expect(within(box).getByText('~/.claude/rules/rule-focused-changes.md')).toBeTruthy()
  expect(within(box).getAllByRole('region', { name: /^Whole text of the rule / })).toHaveLength(2)
  expect(box.textContent).not.toContain('rules install')
  fireEvent.click(within(box).getByRole('button', { name: 'Install 3 items' }))
  await waitFor(() => expect(store.get().view).toBe('activity'))
  await waitFor(async () => expect((await api.rules(null)).installed.map((r) => r.name)).toContain('rule-secure-code'), { timeout: 15_000 })
  // Now they are there: the plan of the same items skips them, and says why.
  const again = await api.plan(IDS)
  expect(again.items.map((i) => i.status).slice(0, 2)).toEqual(['skip', 'skip'])
}, 30_000)

test('an AI that has no file for the rule: skipped with the reason, in both languages', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const { store, api } = await setup(lang)
    const plan = await api.plan(IDS, 'cursor')
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan', plan: expect.anything() }))
    act(() => store.set((s) => ({ modal: { ...(s.modal as object), plan, ai: 'cursor' } as typeof s.modal })))
    expect(screen.getAllByText(lang === 'pt' ? /só lê regras de um projeto/ : /only reads the rules of a project/)).toHaveLength(2)
    expect(screen.queryByRole('heading', { name: /regras deste plano|rules of this plan/ })).toBeNull()
    cleanup()
  }
})

test('a rule with the risk seal enables the button only after the check', async () => {
  const api = createDemoApi()
  const store = createStore({ ...initialState(await api.boot()), lang: 'en' })
  const p = await api.plan(['rule-secure-code'])
  const plan: Plan = { ...p, rules: p.rules!.map((r) => ({ ...r, plan: { ...r.plan!, warn: true } })) }
  render(
    <AppProvider store={store} api={api}>
      <PlanModal plan={plan} from="app" />
    </AppProvider>,
  )
  const go = screen.getByRole('button', { name: /^Install 1 item/ }) as HTMLButtonElement
  expect(go.disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox'))
  expect(go.disabled).toBe(false)
})
