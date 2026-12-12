// Reference setups on the site (docs/specs/core/reference-setups.md R8 to R11): the block on the pack card and on the pack
// page, the link that only opens on the click, nothing fetched from the source, the stale warning and the texts.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PACKS, THEMES, packById, type Pack } from '@/lib/catalog'
import { changeState } from '@/lib/state'
import { TEXTS } from '@/lib/i18n/texts'
import { PackCard } from '@/features/packs/PackCard'
import { PackPage } from '@/features/packs/PackPage'
import { Packs } from '@/features/packs/Packs'
import { REFERENCE_FORBIDDEN, REFERENCE_THEME } from '@specialist-agent/core/reference-setup'
import { Providers } from './support'

const REAL = PACKS.filter((p) => p.source)
const SETUP: Pack = {
  id: 'ref-test',
  name: 'Setup de teste',
  goal: 'Objetivo do teste.',
  theme: REFERENCE_THEME,
  mods: ['context7', 'chrome-devtools'],
  source: { author: 'Ada Lovelace', url: 'https://example.com/post', title: 'My setup', checked: '2026-12-01' },
  summary: 'Resumo da curadoria, com as palavras dela, de um setup público conferido.',
  missing: ['Tool One', 'Tool Two'],
  en: { name: 'Test setup', goal: 'Test goal.', summary: 'Curation summary, in its own words, of a public setup that was checked.' },
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  act(() => changeState((e) => ({ ...e, lang: 'pt', theme: '' })))
})

describe('the reference block on the card (R9, R10)', () => {
  it('tag, summary, source link, date, what is missing and the fixed note', () => {
    const { container } = render(<Providers><PackCard pack={SETUP} /></Providers>)
    const card = container.querySelector('article')!
    expect(card.textContent).toContain('Setup de referência')
    const block = within(card.querySelector('[data-reference]') as HTMLElement)
    expect(block.getByText(SETUP.summary!)).toBeTruthy()
    const link = block.getByRole('link', { name: /Ada Lovelace, My setup/ })
    expect(link.getAttribute('href')).toBe('https://example.com/post')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(card.textContent).toContain('Fonte: Ada Lovelace, My setup')
    expect(card.textContent).toMatch(/Conferido em 1 de dezembro de 2026/)
    expect(card.textContent).toContain('Fora do catálogo: Tool One, Tool Two')
    expect(card.textContent).toContain('Montado pela curadoria a partir de uma fonte pública. Não é um pack do autor nem foi aprovado por ele.')
    expect(card.querySelector('[data-stale]')).toBeNull()
  })

  it('without a title, the host; nothing from the source is loaded: no image, frame or request, even on the click', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const pack = { ...SETUP, source: { author: 'Ada Lovelace', url: 'https://www.example.org/x', checked: '2026-12-01' } }
    const { container } = render(<Providers><PackCard pack={pack} /></Providers>)
    const link = screen.getByRole('link', { name: /Ada Lovelace, www\.example\.org/ })
    fireEvent.click(link)
    expect(container.querySelector('iframe')).toBeNull()
    // The only pictures are the pack cover and the items' own video thumbnails: none comes from the source.
    const loaded = [...container.querySelectorAll('img, source, link, video, audio, object, embed')]
      .flatMap((e) => ['src', 'href', 'data', 'poster', 'srcset'].map((a) => e.getAttribute(a)).filter((v): v is string => !!v))
      .flatMap((v) => v.split(',').map((part) => part.trim().split(/\s+/)[0]))
      .map((v) => new URL(v, window.location.href).hostname)
    expect(loaded).not.toContain('www.example.org')
    expect(container.querySelector('[data-reference] img')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
  })

  it('after 180 days, the stale warning', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-06-15T12:00:00Z'))
    const { container } = render(<Providers><PackCard pack={SETUP} /></Providers>)
    expect(container.querySelector('[data-stale]')!.textContent).toBe('Conferido há mais de 6 meses: o setup pode ter mudado.')
  })

  it('in English, the English summary and texts', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    const { container } = render(<Providers><PackCard pack={SETUP} /></Providers>)
    const text = container.textContent!
    expect(text).toContain('Reference setup')
    expect(text).toContain(SETUP.en!.summary!)
    expect(text).toContain('Source: Ada Lovelace, My setup')
    expect(text).toContain('Not in the catalog: Tool One, Tool Two')
    expect(text).toContain('It is not a pack by the author')
  })

  it('a regular pack shows nothing new', () => {
    const { container } = render(<Providers><PackCard pack={packById('agencia')!} /></Providers>)
    expect(container.querySelector('[data-reference]')).toBeNull()
    expect(container.textContent).not.toContain('Setup de referência')
  })
})

describe('the real catalog (R8)', () => {
  it('has reference setups, each with the block on its card and on its page', () => {
    expect(REAL.length).toBeGreaterThanOrEqual(1)
    for (const p of REAL) {
      const card = render(<Providers><PackCard pack={p} /></Providers>)
      expect(card.container.querySelector('[data-reference] a')!.getAttribute('href')).toBe(p.source!.url)
      card.unmount()
      const page = render(<Providers><PackPage id={p.id} /></Providers>)
      expect(page.container.querySelector('header [data-reference]')).toBeTruthy()
      page.unmount()
    }
  })

  it('the reference theme is a regular chip of the Packs page, the last one, and lists only the setups', () => {
    expect(THEMES.at(-1)).toBe(REFERENCE_THEME)
    render(<Providers><Packs /></Providers>)
    const chips = within(screen.getByRole('group', { name: 'Filtrar packs por tema' }))
    fireEvent.click(chips.getByRole('button', { name: /Setups de referência/ }))
    const ids = [...document.querySelectorAll('article[id^="pack-"]')].map((a) => a.id.slice(5))
    expect(ids.sort()).toEqual(REAL.map((p) => p.id).sort())
  })

  it('a theme with no pack has no chip: the rule the reference theme follows when the catalog has no setup', () => {
    expect(THEMES.every((t) => PACKS.some((p) => p.theme === t))).toBe(true)
  })
})

describe('texts (R11)', () => {
  it('in both languages, without the forbidden words', () => {
    const keys = Object.keys(TEXTS).filter((k) => k.startsWith('ref.'))
    expect(keys.sort()).toEqual(['ref.checked', 'ref.missing', 'ref.newTab', 'ref.note', 'ref.source', 'ref.stale', 'ref.tag'])
    for (const k of keys) {
      const [pt, en] = TEXTS[k as keyof typeof TEXTS] as readonly [string, string]
      expect(pt && en, k).toBeTruthy()
      for (const w of REFERENCE_FORBIDDEN) expect(`${pt} ${en}`.toLowerCase(), `${k}: ${w}`).not.toMatch(new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, 'u'))
    }
  })
})
