/** @vitest-environment jsdom */
// The item guide in the "Instalar" tab (core/item-guide.md R11, R12): plain words in both languages, with this computer's
// folder, without the changes once the item is installed, and with no call to the agent.
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { CatalogItem } from '../../src/shared/catalog'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { CatalogInstall } from '../../src/interface/src/features/drawer/CatalogDetails'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(cleanup)

async function mount(id: string, { lang = 'pt', installed = false }: { lang?: 'pt' | 'en'; installed?: boolean } = {}) {
  const api = createDemoApi()
  const boot = await api.boot()
  const item = boot.catalog.items.find((m) => m.id === id) as CatalogItem
  const { container } = render(
    <AppProvider store={createStore({ ...initialState(boot), lang })} api={api}>
      <CatalogInstall item={item} installed={installed} manageKey={null} />
    </AppProvider>,
  )
  return { text: () => container.textContent!, base: boot.paths.base }
}

describe('the item guide in the manager', () => {
  test('says what it is, what changes in this computer and what the analysis found, in both languages', async () => {
    const pt = await mount('kokoro')
    expect(screen.getByRole('heading', { name: 'O que muda no seu computador' })).toBeTruthy()
    expect(pt.text()).toContain(pt.base)
    expect(pt.text()).toMatch(/Nada muda antes de você confirmar/)
    expect(pt.text()).not.toMatch(/\bsegur[oa]\b/i)
    expect(pt.text()).toContain('estão na aba Segurança')
    expect(pt.text()).not.toMatch(/Leitura (completa|parcial): |Ficou de fora/)
    cleanup()
    const en = await mount('kokoro', { lang: 'en' })
    expect(screen.getByRole('heading', { name: 'What changes on your computer' })).toBeTruthy()
    expect(en.text()).not.toMatch(/computador|\b(safe|secure)\b/i)
  })

  test('an installed item keeps the explanation and drops the changes', async () => {
    const { text } = await mount('kokoro', { installed: true })
    expect(screen.queryByRole('heading', { name: 'O que muda no seu computador' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'O que a análise achou' })).toBeTruthy()
    expect(text()).toMatch(/Um modelo ou ferramenta de IA/)
  })
})
