/** @vitest-environment jsdom */
// Plano de instalação na janela: os avisos vêm do núcleo e o texto usa o limite de estrelas do catálogo.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { SecuritySection } from '../../src/interface/src/features/drawer/SecuritySection'
import { PlanModal } from '../../src/interface/src/features/plan/PlanModal'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { CatalogItem, Pack } from '../../src/shared/catalog'
import type { Plan } from '../../src/shared/types'

afterEach(cleanup)

type Boot = Awaited<ReturnType<ReturnType<typeof createDemoApi>['boot']>>

async function montar(ui: (boot: Boot) => React.ReactElement, lang: 'pt' | 'en' = 'pt', prep?: (boot: Boot) => void) {
  const api = createDemoApi()
  const boot = await api.boot()
  boot.catalog.limiteEstrelas = 300
  prep?.(boot)
  const store = createStore({ ...initialState(boot), lang })
  render(
    <AppProvider store={store} api={api}>
      {ui(boot)}
    </AppProvider>,
  )
  return boot
}

test('os avisos do plano saem do que o agente mandou: risco, PyTorch, não sei e projeto novo com o limite do catálogo', async () => {
  await montar((boot) => {
    const [a, b] = boot.catalog.itens
    const plan: Plan = {
      steps: [],
      items: [a!, b!].map((m) => ({ id: m.id, name: m.name, status: 'install' as const, reason: null, why: null })),
      prereqs: [],
      warnings: [
        { k: 'risco', ids: [a!.id] },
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

test('a segurança da gaveta usa o limite de estrelas do catálogo, nos dois idiomas', async () => {
  for (const lang of ['pt', 'en'] as const) {
    await montar((boot) => <SecuritySection item={boot.catalog.itens.find((m) => m.seg)!} />, lang)
    expect(screen.getByText(lang === 'pt' ? '300 estrelas ou mais no GitHub' : '300+ stars on GitHub')).toBeTruthy()
    cleanup()
  }
})

test('cada pré-requisito diz ao leitor de tela se já tem, se falta ou se não foi verificado', async () => {
  for (const lang of ['pt', 'en'] as const) {
    await montar((boot) => {
      const m = boot.catalog.itens[0]!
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
    const nomes = screen.getAllByRole('img').map((el) => el.getAttribute('aria-label'))
    expect(nomes).toEqual(lang === 'pt' ? ['já tem', 'falta', 'não verificado'] : ['already there', 'missing', 'not checked'])
    cleanup()
  }
})
test('item de uso avançado só pelo pack leva no plano o aviso de rede dele, sem risco próprio', async () => {
  await montar(
    (boot) => {
      const plan: Plan = { steps: [], items: [{ id: 'so-pack', name: 'Só pack', status: 'install', reason: null, why: null }], prereqs: [], warnings: [], torch: 'cpu', base: '/casa/SpecialistAgent' }
      expect(boot.catalog.itens.some((m) => m.id === 'so-pack')).toBe(true)
      return <PlanModal plan={plan} from="app" />
    },
    'pt',
    (boot) => {
      const base = boot.catalog.itens[0]!
      boot.catalog.itens.push({ ...base, id: 'so-pack', name: 'Só pack', avancado: undefined, risco: 'risco próprio que não deve aparecer', rede: 'Abre a porta 7860 na rede.' } as CatalogItem)
      boot.catalog.pacotes.push({ id: 'pack-avancado', name: 'Pack avançado', goal: '', tema: 'x', mods: ['so-pack'], avancado: 1, risco: 'Risco do pack.' } as Pack)
    },
  )
  expect(screen.getByText(/Risco do pack\./)).toBeTruthy()
  expect(screen.getByText(/Abre a porta 7860 na rede\./)).toBeTruthy()
  expect(screen.queryByText(/risco próprio que não deve aparecer/)).toBeNull()
})