/** @vitest-environment jsdom */
// Install plan in the window: the warnings come from the core and the text uses the catalog's star threshold.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { SecuritySection } from '../../src/interface/src/features/drawer/SecuritySection'
import { PlanModal } from '../../src/interface/src/features/plan/PlanModal'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { Plan } from '../../src/shared/types'

afterEach(cleanup)

async function setup(ui: (boot: Awaited<ReturnType<ReturnType<typeof createDemoApi>['boot']>>) => React.ReactElement, lang: 'pt' | 'en' = 'pt') {
  const api = createDemoApi()
  const boot = await api.boot()
  boot.catalog.starThreshold = 300
  const store = createStore({ ...initialState(boot), lang })
  render(
    <AppProvider store={store} api={api}>
      {ui(boot)}
    </AppProvider>,
  )
  return boot
}

test('the plan warnings come from what the agent sent: risk, PyTorch, unknown and new project with the catalog threshold', async () => {
  await setup((boot) => {
    const [a, b] = boot.catalog.items
    const plan: Plan = {
      steps: [],
      items: [a!, b!].map((m) => ({ id: m.id, name: m.name, status: 'install' as const, reason: null, why: null })),
      prereqs: [],
      warnings: [
        { k: 'risk', ids: [a!.id] },
        { k: 'none', ids: [b!.id] },
        { k: 'new', ids: [b!.id] },
        { k: 'torch', ids: [a!.id] },
      ],
      torch: 'cuda',
      base: '/casa/SpecialistAgent',
    }
    return <PlanModal plan={plan} from="app" />
  })
  expect(screen.getByText(/A análise de segurança achou risco em:/)).toBeTruthy()
  expect(screen.getByText(/Não sei se rodam no seu PC:/)).toBeTruthy()
  expect(screen.getByText(/com menos de 300 estrelas/)).toBeTruthy()
  expect(screen.getByText(/placa NVIDIA \(cuda\)/)).toBeTruthy()
  expect(screen.queryByText(/500 estrelas/)).toBeNull()
})

test('the drawer security uses the catalog star threshold, in both languages', async () => {
  for (const lang of ['pt', 'en'] as const) {
    await setup((boot) => <SecuritySection item={boot.catalog.items.find((m) => m.security)!} />, lang)
    expect(screen.getByText(lang === 'pt' ? '300 estrelas ou mais no GitHub' : '300+ stars on GitHub')).toBeTruthy()
    cleanup()
  }
})

test('a package finding shows its package and up to 5 advisory ids, as on the site (drawer-and-media.md R12)', async () => {
  await setup((boot) => {
    const m = boot.catalog.items.find((x) => x.security)!
    const advisories = ['GHSA-aaaa-bbbb-cccc', 'CVE-2026-0001', 'CVE-2026-0002', 'CVE-2026-0003', 'CVE-2026-0004', 'CVE-2026-0005']
    const findings = [
      { id: 'pacote-vulneravel', level: 'warning' as const, package: 'left-pad', advisories },
      { id: 'pacote-recente', level: 'info' as const, package: 'novo-pacote' },
      { id: 'hooks', level: 'warning' as const, file: 'hooks/hooks.json' },
    ]
    return <SecuritySection item={{ ...m, security: { ...m.security!, level: 'warning', findings, packages: undefined } }} />
  })
  const codes = [...document.querySelectorAll('code')].map((c) => c.textContent)
  expect(codes).toEqual(['left-pad', 'GHSA-aaaa-bbbb-cccc', 'CVE-2026-0001', 'CVE-2026-0002', 'CVE-2026-0003', 'CVE-2026-0004', 'hooks/hooks.json', 'novo-pacote'])
})

test('each prerequisite tells the screen reader whether it is there, missing or not checked', async () => {
  for (const lang of ['pt', 'en'] as const) {
    await setup((boot) => {
      const m = boot.catalog.items[0]!
      const plan: Plan = {
        steps: [],
        items: [{ id: m.id, name: m.name, status: 'install', reason: null, why: null }],
        prereqs: [
          { id: 'git', label: 'Git', found: true },
          { id: 'node', label: 'Node.js', found: false },
          { id: 'uv', label: 'uv', found: null },
        ],
        warnings: [],
        torch: 'cpu',
        base: '/casa/SpecialistAgent',
      }
      return <PlanModal plan={plan} from="app" />
    }, lang)
    const names = screen.getAllByRole('img').map((el) => el.getAttribute('aria-label'))
    expect(names).toEqual(lang === 'pt' ? ['já tem', 'falta', 'não verificado'] : ['already there', 'missing', 'not checked'])
    cleanup()
  }
})

test('the plan shows the weight in the conversation of each item and the total, and says when some have no estimate (R23)', async () => {
  for (const lang of ['pt', 'en'] as const) {
    await setup((boot) => {
      const [a, b, c] = boot.catalog.items
      a!.tok = 1200
      b!.tok = 300
      delete c!.tok
      const plan: Plan = {
        steps: [],
        items: [
          ...[a!, b!, c!].map((m) => ({ id: m.id, name: m.name, status: 'install' as const, reason: null, why: null })),
          { id: 'skipped-x', name: 'Skipped', status: 'skip' as const, reason: 'x', why: null },
        ],
        prereqs: [],
        warnings: [],
        torch: null,
        base: '/casa/SpecialistAgent',
      } as unknown as Plan
      return <PlanModal plan={plan} from="app" />
    }, lang)
    if (lang === 'pt') {
      expect(screen.getByText(/~1,2 mil tokens na conversa/)).toBeTruthy()
      expect(screen.getByText(/Peso na conversa: cerca de 1,5 mil tokens a mais/)).toBeTruthy()
      expect(screen.getByText(/\(1 item não tem estimativa\.\)/)).toBeTruthy()
    } else {
      expect(screen.getByText(/~1\.2K tokens in the conversation/)).toBeTruthy()
      expect(screen.getByText(/Weight in the conversation: about 1\.5K more tokens/)).toBeTruthy()
      expect(screen.getByText(/\(1 item has no estimate\.\)/)).toBeTruthy()
    }
    cleanup()
  }
})

test('with no estimate at all, the plan shows no weight line (R23)', async () => {
  await setup((boot) => {
    const [a] = boot.catalog.items
    delete a!.tok
    const plan = { steps: [], items: [{ id: a!.id, name: a!.name, status: 'install', reason: null, why: null }], prereqs: [], warnings: [], torch: null, base: '/b' } as unknown as Plan
    return <PlanModal plan={plan} from="app" />
  })
  expect(screen.queryByText(/Peso na conversa/)).toBeNull()
  expect(screen.queryByText(/tokens na conversa/)).toBeNull()
})
