// "Compartilhar" on the item and pack pages (docs/specs/site/share.md R1 to R5).
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PACKS } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { changeState } from '@/lib/state'
import { ItemPage } from '@/features/items/ItemPage'
import { PackPage } from '@/features/packs/PackPage'
import { shareLinks, shareUrl } from '@/features/share/ShareMenu'
import { Providers } from './support'

const config = buildPublicConfig({ brand: { name: 'SA', url: 'https://site.example/' } })
const itemPage = () => render(<Providers config={config}><ItemPage id="superpowers" /></Providers>)
const summary = () => screen.getByText('Compartilhar').closest('summary')!
const details = () => summary().parentElement as HTMLDetailsElement

afterEach(() => {
  vi.unstubAllGlobals()
  act(() => changeState((e) => ({ ...e, lang: 'pt' })))
})

describe('the links (R1, R2)', () => {
  it('each network has its share page, in this order, with the address and the text encoded', () => {
    const links = shareLinks('https://site.example/items/a b', 'A & B')
    expect(links.map((l) => l.label)).toEqual(['WhatsApp', 'LinkedIn', 'X', 'Reddit', 'Facebook', 'Threads', 'Bluesky'])
    expect(links.map((l) => l.href)).toEqual([
      'https://wa.me/?text=A%20%26%20B%20https%3A%2F%2Fsite.example%2Fitems%2Fa%20b',
      'https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fsite.example%2Fitems%2Fa%20b',
      'https://x.com/intent/tweet?text=A%20%26%20B&url=https%3A%2F%2Fsite.example%2Fitems%2Fa%20b',
      'https://www.reddit.com/submit?url=https%3A%2F%2Fsite.example%2Fitems%2Fa%20b&title=A%20%26%20B',
      'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fsite.example%2Fitems%2Fa%20b',
      'https://www.threads.net/intent/post?text=A%20%26%20B%20https%3A%2F%2Fsite.example%2Fitems%2Fa%20b',
      'https://bsky.app/intent/compose?text=A%20%26%20B%20https%3A%2F%2Fsite.example%2Fitems%2Fa%20b',
    ])
  })
  it('the address is the page on the site domain, with no parameter', () => {
    expect(shareUrl('https://site.example/', '/packs/agencia')).toBe('https://site.example/packs/agencia')
    expect(shareUrl('', '/packs/agencia')).toBe('/packs/agencia')
  })
})

describe('the menu (R1 to R5)', () => {
  it('on the item page: the button beside the trail, the links in new tabs with no referrer, the text with the name and the brand', () => {
    itemPage()
    expect(details().open).toBe(false)
    fireEvent.click(summary())
    const menu = details().querySelector('div')!
    const links = within(menu).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('target'), a.getAttribute('rel')])).toEqual(
      ['WhatsApp', 'LinkedIn', 'X', 'Reddit', 'Facebook', 'Threads', 'Bluesky'].map((n) => [n, '_blank', 'noopener noreferrer']),
    )
    expect(links[0].getAttribute('href')).toBe(`https://wa.me/?text=${encodeURIComponent('Superpowers no SA https://site.example/items/superpowers')}`)
    expect(screen.getByRole('navigation', { name: 'Você está em' }).parentElement).toBe(details().parentElement)
  })
  it('on the pack page, with the pack address and name', () => {
    const pack = PACKS[0]
    render(<Providers config={config}><PackPage id={pack.id} /></Providers>)
    const li = within(details().querySelector('div')!).getByRole('link', { name: /LinkedIn/ })
    expect(li.getAttribute('href')).toBe(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`https://site.example/packs/${pack.id}`)}`)
  })
  it('Esc closes the menu and gives the focus back to the button; a click outside closes it', () => {
    itemPage()
    details().open = true
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(details().open).toBe(false)
    expect(document.activeElement).toBe(summary())
    details().open = true
    fireEvent.pointerDown(document.body)
    expect(details().open).toBe(false)
  })
  it('"Copiar link" copies the address and says so', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    itemPage()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copiar link' })))
    expect(writeText).toHaveBeenCalledWith('https://site.example/items/superpowers')
    expect(screen.getByText('Link copiado')).toBeTruthy()
  })
  it('a touch screen with the system share sheet opens the sheet, not the menu; a mouse opens the menu', () => {
    const share = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, share })
    const coarse = { value: true }
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' && coarse.value, media: q, addEventListener() {}, removeEventListener() {} }))
    itemPage()
    fireEvent.click(summary())
    expect(share).toHaveBeenCalledWith({ title: 'Superpowers', text: 'Superpowers no SA', url: 'https://site.example/items/superpowers' })
    expect(details().open).toBe(false)
    coarse.value = false
    fireEvent.click(summary())
    expect(share).toHaveBeenCalledTimes(1)
  })
  it('in English', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers config={config}><ItemPage id="superpowers" /></Providers>)
    expect(screen.getByText('Share')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /WhatsApp/ })[0].getAttribute('href')).toContain(encodeURIComponent('Superpowers on SA'))
  })
})
