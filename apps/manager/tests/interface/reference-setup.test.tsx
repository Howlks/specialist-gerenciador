/** @vitest-environment jsdom */
// Reference setups on the Packs screen (docs/specs/core/reference-setups.md R8 to R11, manager/packs-screen.md R19).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { REFERENCE_FORBIDDEN, REFERENCE_THEME } from '@specialist-agent/core/reference-setup'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { PacksBody, ReferenceSource } from '../../src/interface/src/features/packs/PacksScreen'
import { en, pt } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { Pack } from '../../src/shared/catalog'

const SETUP: Pack = {
  id: 'ref-test',
  name: 'Setup de teste',
  goal: 'Objetivo do teste.',
  tema: REFERENCE_THEME,
  mods: ['context7', 'chrome-devtools'],
  source: { author: 'Ada Lovelace', url: 'https://example.com/post', title: 'My setup', checked: '2026-12-01' },
  summary: 'Resumo da curadoria, com as palavras dela, de um setup público conferido.',
  missing: ['Tool One'],
  en: { name: 'Test setup', goal: 'Test goal.', summary: 'Curation summary, in its own words, of a public setup that was checked.' },
}

async function mount(extra: Pack[], lang: 'pt' | 'en' = 'pt') {
  const api = createDemoApi()
  const initial = initialState(await api.boot())
  const temas = { ...initial.catalog.temas, [REFERENCE_THEME]: 'Setups de referência' }
  const store = createStore({ ...initial, lang, catalog: { ...initial.catalog, temas, pacotes: [...initial.catalog.pacotes.filter((p) => !p.source), ...extra] } })
  const view = render(
    <AppProvider store={store} api={api}>
      <PacksBody />
    </AppProvider>,
  )
  return { api, store, view }
}

const cardOf = (name: RegExp) => screen.getByRole('heading', { name }).closest('article') as HTMLElement

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('the reference block on the card (R9, R10)', () => {
  test('tag, summary, source link in a new tab, date, what is missing and the fixed note', async () => {
    await mount([SETUP])
    const card = cardOf(/Setup de teste/)
    const text = card.textContent!
    expect(text).toContain('Setup de referência')
    expect(text).toContain(SETUP.summary)
    const link = within(card).getByRole('link', { name: 'Ada Lovelace, My setup' })
    expect(link.getAttribute('href')).toBe('https://example.com/post')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(text).toContain('Fonte: Ada Lovelace, My setup')
    expect(text).toMatch(/Conferido em .*2026/)
    expect(text).toContain('Fora do catálogo: Tool One')
    expect(text).toContain('Montado pela curadoria a partir de uma fonte pública. Não é um pack do autor nem foi aprovado por ele.')
    expect(card.querySelector('[data-stale]')).toBeNull()
    expect(card.querySelector('[data-reference] img, iframe')).toBeNull()
  })

  test('no click calls the agent nor fetches anything from the source', async () => {
    const { api } = await mount([SETUP])
    const spies = Object.keys(api).filter((k) => typeof (api as unknown as Record<string, unknown>)[k] === 'function').map((k) => vi.spyOn(api as unknown as Record<string, () => unknown>, k))
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const card = cardOf(/Setup de teste/)
    fireEvent.click(within(card).getByRole('link', { name: 'Ada Lovelace, My setup' }))
    fireEvent.click(card.querySelector('[data-reference]')!)
    for (const s of spies) expect(s).not.toHaveBeenCalled()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
  })

  test('after 180 days the stale warning; in English the English texts', async () => {
    const { store } = await mount([SETUP], 'en')
    const view = render(
      <AppProvider store={store} api={createDemoApi()}>
        <ReferenceSource p={SETUP} today={new Date('2027-06-15T12:00:00Z')} />
      </AppProvider>,
    )
    const block = view.container.querySelector('[data-reference]')!
    expect(block.textContent).toContain(SETUP.en!.summary)
    expect(block.textContent).toContain('Source: Ada Lovelace, My setup')
    expect(block.querySelector('[data-stale]')!.textContent).toBe('Checked more than 6 months ago: the setup may have changed.')
    expect(block.textContent).toContain('It is not a pack by the author')
  })

  test('a regular pack shows nothing new, and the reference theme is a regular chip', async () => {
    await mount([SETUP])
    const regular = screen.getAllByRole('article').find((a) => !a.textContent!.includes('Setup de teste'))!
    expect(regular.querySelector('[data-reference]')).toBeNull()
    const chip = screen.getByRole('button', { name: /Setups de referência/ })
    act(() => void fireEvent.click(chip))
    expect(screen.getAllByRole('article')).toHaveLength(1)
  })

  test('with no setup in the catalog there is no reference chip', async () => {
    await mount([])
    expect(screen.queryByRole('button', { name: /Setups de referência/ })).toBeNull()
  })
})

describe('texts (R11)', () => {
  test('in both languages, without the forbidden words', () => {
    const keys = Object.keys(pt).filter((k) => k.startsWith('ref.'))
    expect(keys.sort()).toEqual(['ref.checked', 'ref.missing', 'ref.newTab', 'ref.note', 'ref.source', 'ref.stale', 'ref.tag'])
    for (const k of keys) {
      const texts = [pt, en].map((d) => {
        const v = (d as Record<string, unknown>)[k]
        return typeof v === 'function' ? (v as (x: string) => string)('x') : String(v)
      })
      for (const w of REFERENCE_FORBIDDEN) expect(texts.join(' ').toLowerCase(), `${k}: ${w}`).not.toMatch(new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, 'u'))
    }
  })
})
