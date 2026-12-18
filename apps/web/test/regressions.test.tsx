// Bugs already fixed: each one has a test so it does not come back.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { changeState } from '@/lib/state'
import { packById } from '@/lib/catalog'
import { PageTitle, titleOf } from '@/features/layout/PageTitle'
import { Packs } from '@/features/packs/Packs'
import { EN, PT, Providers } from './support'

const route = vi.hoisted(() => ({ current: '/explore' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => route.current,
}))

describe('tab title', () => {
  it('follows the language on every page', () => {
    expect(titleOf('/explore', EN, 'Specialist Agent')).toBe('Explore · Specialist Agent')
    expect(titleOf('/setup/', EN, 'Specialist Agent')).toBe('My setup · Specialist Agent')
    expect(titleOf('/how-it-works', EN, 'SA')).toBe('How it works · SA')
    expect(titleOf('/badge', EN, 'SA')).toBe('README badge · SA')
    expect(titleOf('/support', EN, 'SA')).toBe('Support us · SA')
    expect(titleOf('/community', EN, 'SA')).toBe('Community · SA')
    expect(titleOf('/explore', PT, 'SA')).toBe('Explorar · SA')
    expect(titleOf('/', EN, 'SA')).toBe('SA')
  })

  it('with ?lang=en the tab stays in English and comes back when Next swaps the <title>', async () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    document.title = 'Explorar · Specialist Agent'
    render(<Providers><PageTitle /></Providers>)
    expect(document.title).toBe('Explore · Specialist Agent')
    document.title = 'Explorar · Specialist Agent'
    await act(() => new Promise((r) => setTimeout(r, 0)))
    expect(document.title).toBe('Explore · Specialist Agent')
  })
})

describe('PT and EN buttons', () => {
  // jsdom does not compute layout: the test reads the CSS and checks the minimum size at every screen width.
  it('are at least 24 × 24 px', () => {
    const css = readFileSync(join(__dirname, '..', 'src', 'features', 'layout', 'LanguageSelector.module.css'), 'utf8')
    const rules = [...css.matchAll(/\.language button\{([^}]*)\}/g)].map((m) => m[1]!)
    expect(rules.length).toBeGreaterThan(1)
    const px = (rule: string, prop: string) => Number(new RegExp(`(?:^|;)${prop}:([0-9]+)px`).exec(rule)?.[1] ?? NaN)
    expect(px(rules[0]!, 'min-height')).toBeGreaterThanOrEqual(24)
    for (const r of rules) {
      const width = Number.isNaN(px(r, 'min-width')) ? px(rules[0]!, 'min-width') : px(r, 'min-width')
      expect(width).toBeGreaterThanOrEqual(24)
      if (!Number.isNaN(px(r, 'min-height'))) expect(px(r, 'min-height')).toBeGreaterThanOrEqual(24)
    }
  })
})

describe('page headings', () => {
  /** Headings in page order: each one goes down at most one level and siblings do not become children. */
  const levels = (root: ParentNode) => Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((h) => Number(h.tagName[1]))
  const gaps = (ns: number[]) => ns.filter((n, i) => n > (i ? ns[i - 1]! : 0) + 1)
  it('Packs: theme (h3) > pack (h4) > preview and videos (h5, only with a preview), without skipping a level', () => {
    const { container } = render(<Providers><Packs /></Providers>)
    const ns = levels(container)
    expect(ns[0]).toBe(1)
    expect(gaps(ns)).toEqual([])
    const pack = container.querySelector('article[id^="pack-"]')!
    expect(pack.querySelector('h4')).toBeTruthy()
    expect(pack.querySelector('h3')).toBeNull()
    // Without a preview, the videos box is named by its summary and has no heading (preview-and-videos.md R8).
    for (const card of container.querySelectorAll('article[id^="pack-"]')) {
      expect(card.querySelectorAll('h5').length > 0, card.id).toBe(!!packById(card.id.slice(5))?.preview)
    }
  })
})

describe('touch targets', () => {
  // Standalone links and buttons (outside a sentence) at least 24 px tall, checked in the CSS.
  it('link, expandable summary, card title and the legal pages menu', () => {
    const css = (...p: string[]) => readFileSync(join(__dirname, '..', 'src', ...p), 'utf8')
    const rule = (text: string, selector: string) => new RegExp(`(^|\n)${selector.replace(/[.[\]]/g, '\$&')}\{[^}]*min-height:(2[4-9]|[3-9]\d)px`).test(text)
    expect(rule(css('app', 'globals.css'), '.link')).toBe(true)
    expect(rule(css('app', 'globals.css'), 'summary')).toBe(true)
    expect(rule(css('features', 'catalog', 'ItemCard.module.css'), '.name')).toBe(true)
    expect(rule(css('features', 'legal', 'LegalLayout.module.css'), '.nav a')).toBe(true)
  })
})
