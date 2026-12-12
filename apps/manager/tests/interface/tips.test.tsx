/** @vitest-environment jsdom */
// Community tips in the window drawer (docs/specs/operations/community-tips.md R14, R16, R17, R20, R22): the block in the
// "Detalhes" tab, plain text, links through the agent, the tips event, and nothing when the file is off.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { TipsFile } from '../../src/shared/types'
import { screens as pt } from '../../src/interface/src/i18n/pt/screens'
import { screens as en } from '../../src/interface/src/i18n/en/screens'

const tip = (n: number, text = `Comece pelo modelo menor, dica ${n}.`) => ({ number: n, about: { kind: 'item' as const, id: '' }, text, author: 'ana-dev', url: `https://github.com/Howlks/specialist-gerenciador/issues/${n}`, createdAt: '2026-12-10' })

async function mount({ lang = 'pt', tips }: { lang?: 'pt' | 'en'; tips?: (id: string) => TipsFile } = {}) {
  const api = createDemoApi()
  const boot = await api.boot()
  const base = initialState(boot)
  const item = boot.catalog.itens[0]!
  const open = vi.spyOn(api, 'open').mockResolvedValue(undefined as never)
  // Not the demo: the links go through the agent's open call, as in the real app.
  const store = createStore({ ...base, demo: false, lang, ...(tips ? { tips: tips(item.id) } : {}) })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  store.set({ drawer: { id: item.id } })
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('tab', { name: lang === 'en' ? 'Details' : 'Detalhes' }))
  return { store, item, open, panel: () => within(screen.getByRole('dialog')).getByRole('tabpanel') }
}

const fileFor = (extra: Partial<TipsFile> = {}) => (id: string): TipsFile => ({
  version: 1,
  generatedAt: '2026-12-12T00:00:00.000Z',
  enabled: true,
  repository: 'Howlks/specialist-gerenciador',
  tips: [tip(4), tip(3, 'Use <b>isto</b> quando a placa for fraca.')].map((t) => ({ ...t, about: { kind: 'item' as const, id } })),
  ...extra,
})

afterEach(cleanup)

describe('community tips in the window drawer (R16)', () => {
  test('"Detalhes": the heading, each tip as plain text, the login, the date and the links through the agent', async () => {
    const { panel, open, item } = await mount({ tips: fileFor() })
    const p = panel()
    expect(within(p).getByRole('heading', { name: 'Dicas da comunidade' }).tagName).toBe('H3')
    const items = within(p).getAllByRole('listitem').filter((li) => li.textContent?.includes('ana-dev'))
    expect(items.map((li) => li.querySelector('p')!.textContent)).toEqual(['Comece pelo modelo menor, dica 4.', 'Use <b>isto</b> quando a placa for fraca.'])
    expect(p.querySelector('li b')).toBeNull()
    expect(items[0]!.textContent).toContain('por ana-dev')
    expect(items[0]!.textContent).toContain('10 de dezembro de 2026')
    fireEvent.click(within(items[0]!).getByRole('link', { name: 'Ver no GitHub' }))
    expect(open).toHaveBeenCalledWith({ url: 'https://github.com/Howlks/specialist-gerenciador/issues/4' })
    fireEvent.click(within(p).getByRole('link', { name: /Enviar uma dica/ }))
    const sent = new URL((open.mock.calls.at(-1)![0] as { url: string }).url)
    expect(sent.searchParams.get('template')).toBe('tip.yml')
    expect(sent.searchParams.get('about')).toBe(`item:${item.id}`)
  })

  test('English labels; the tip text is not translated', async () => {
    const { panel } = await mount({ lang: 'en', tips: fileFor() })
    const p = panel()
    expect(within(p).getByRole('heading', { name: 'Community tips' })).toBeTruthy()
    expect(p.textContent).toContain('by ana-dev')
    expect(p.textContent).toContain('Comece pelo modelo menor, dica 4.')
    expect(within(p).getByRole('link', { name: /Send a tip/ })).toBeTruthy()
  })

  test('no tip for the item: the empty line and the button; off or from an older agent: no block (R14)', async () => {
    const empty = await mount({ tips: fileFor({ tips: [] }) })
    expect(empty.panel().textContent).toContain('Ainda sem dicas para este item.')
    expect(within(empty.panel()).getByRole('link', { name: /Enviar uma dica/ })).toBeTruthy()
    cleanup()
    const off = await mount({ tips: fileFor({ enabled: false }) })
    expect(within(off.panel()).queryByRole('heading', { name: 'Dicas da comunidade' })).toBeNull()
    cleanup()
    const old = await mount()
    expect(within(old.panel()).queryByRole('heading', { name: 'Dicas da comunidade' })).toBeNull()
  })

  test('the tips event from the agent updates the open drawer (R17)', async () => {
    const { store, panel, item } = await mount({ tips: fileFor({ tips: [] }) })
    expect(panel().textContent).toContain('Ainda sem dicas para este item.')
    act(() => store.set({ tips: fileFor()(item.id) }))
    expect(panel().textContent).toContain('Comece pelo modelo menor, dica 4.')
  })

  test('every new text in both languages, without "seguro", "segura", "safe" or "secure" (R22)', () => {
    const keys = Object.keys(pt).filter((k) => k.startsWith('tips.'))
    expect(keys.sort()).toEqual(['tips.by', 'tips.empty', 'tips.github', 'tips.h', 'tips.send'])
    for (const k of keys) {
      const a = (pt as Record<string, unknown>)[k]
      const b = (en as Record<string, unknown>)[k]
      const text = (v: unknown) => (typeof v === 'function' ? String(v('x')) : String(v))
      expect(b).toBeDefined()
      expect(`${text(a)} ${text(b)}`).not.toMatch(/\bsegur[oa]\b|\bsafe\b|\bsecure\b/i)
    }
  })
})
