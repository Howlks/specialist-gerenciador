// The creators of the catalog videos on the community page (docs/specs/site/community-hub.md R15).
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CreatorVideo } from '@specialist-agent/core/media'
import { ITEMS } from '@/lib/catalog'
import { changeState } from '@/lib/state'
import { CREATORS_SHOWN, creatorPlatform, creatorSlug, creatorsFor, creatorsOf } from '@/features/community/creator-list'
import { CommunityHub } from '@/features/community/CommunityHub'
import { Providers } from './support'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/community',
}))

const video = (creator: string, channel: string, language?: 'pt' | 'en', id = 'abcdefghijk'): CreatorVideo => ({ url: `https://www.youtube.com/watch?v=${id}`, title: 't', creator, channel, language, checked: '2026-11-09' })

describe('creatorsOf (R15)', () => {
  it('groups by channel (case and trailing slash ignored), counts videos and keeps each item once, in catalog order', () => {
    const out = creatorsOf([
      { id: 'a', videos: [video('Ana', 'https://www.youtube.com/@ana', 'pt'), video('Ana', 'https://www.youtube.com/@ana', 'pt', 'bbbbbbbbbbb')] },
      { id: 'b', videos: [video('Ana', 'https://www.youtube.com/@ANA/', 'pt')] },
      { id: 'c', videos: [video('Bob', 'https://www.instagram.com/bob', 'en')] },
    ])
    expect(out).toEqual([
      { name: 'Ana', channel: 'https://www.youtube.com/@ana', lang: 'pt', items: ['a', 'b'], videos: 3 },
      { name: 'Bob', channel: 'https://www.instagram.com/bob', lang: 'en', items: ['c'], videos: 1 },
    ])
    expect(creatorPlatform(out[0]!.channel)).toBe('YouTube')
    expect(creatorPlatform(out[1]!.channel)).toBe('Instagram')
  })

  it('drops a video with no name, a channel outside YouTube or Instagram, a query or a space, or a link the site does not play', () => {
    const bad = [
      video('  ', 'https://www.youtube.com/@x'),
      video('X', 'http://www.youtube.com/@x'),
      video('X', 'https://youtube.com/@x'),
      video('X', 'https://www.youtube.com/@x?si=1'),
      video('X', 'https://www.youtube.com/@x y'),
      video('X', 'https://example.com/@x'),
      { ...video('X', 'https://www.youtube.com/@x'), url: 'https://youtu.be/abcdefghijk' },
    ]
    expect(creatorsOf([{ id: 'a', videos: bad }, { id: 'b' }])).toEqual([])
  })

  it('most items first, then most videos, then by name; the page language first, keeping that order', () => {
    const out = creatorsOf([
      { id: 'a', videos: [video('Zé', 'https://www.youtube.com/@ze', 'pt'), video('Amy', 'https://www.youtube.com/@amy', 'en'), video('Bia', 'https://www.youtube.com/@bia', 'pt')] },
      { id: 'b', videos: [video('Zé', 'https://www.youtube.com/@ze', 'pt'), video('Cal', 'https://www.youtube.com/@cal')] },
    ])
    expect(out.map((c) => c.name)).toEqual(['Zé', 'Amy', 'Bia', 'Cal'])
    expect(creatorsFor(out, 'en').map((c) => c.name)).toEqual(['Amy', 'Zé', 'Bia', 'Cal'])
    expect(creatorsFor(out, 'pt').map((c) => c.name)).toEqual(['Zé', 'Bia', 'Amy', 'Cal'])
  })

  it('the real catalog has more creators than the first screen shows', () => {
    expect(creatorsOf(ITEMS).length).toBeGreaterThan(CREATORS_SHOWN)
  })
})

describe('the creators section (R15, R11, R12)', () => {
  const region = () => screen.getByRole('region', { name: 'Criadores que mostram os itens' })

  it('shows the first 12: the name opens the creator page, the platform opens the channel in a new tab without referrer, and links to the item pages', () => {
    render(<Providers><CommunityHub /></Providers>)
    const cards = within(region()).getAllByRole('listitem')
    expect(cards.length).toBe(CREATORS_SHOWN)
    const first = creatorsFor(creatorsOf(ITEMS), 'pt')[0]!
    const [page, channel] = within(cards[0]!).getAllByRole('link')
    expect(page!.textContent).toBe(first.name)
    expect(page!.getAttribute('href')).toBe(`/creators/${creatorSlug(first.channel)}`)
    expect(page!.getAttribute('target')).toBeNull()
    expect(channel!.textContent).toContain('YouTube')
    expect(channel!.getAttribute('href')).toBe(first.channel)
    expect(channel!.getAttribute('target')).toBe('_blank')
    expect(channel!.getAttribute('rel')).toBe('noopener noreferrer')
    expect(cards[0]!.textContent).toMatch(/YouTube \(abre numa nova aba\) · \d+ vídeos?/)
    const itemLinks = within(cards[0]!).getAllByRole('link').slice(2)
    expect(itemLinks.map((a) => a.getAttribute('href'))).toEqual(first.items.map((id) => `/items/${id}`))
  })

  it('"Ver todos" shows every creator and goes away', () => {
    render(<Providers><CommunityHub /></Providers>)
    const total = creatorsOf(ITEMS).length
    fireEvent.click(within(region()).getByRole('button', { name: `Ver todos os ${total} criadores` }))
    expect(within(region()).getAllByRole('listitem').length).toBe(total)
    expect(within(region()).queryByRole('button')).toBeNull()
  })

  it('in English: the English creators first', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><CommunityHub /></Providers>)
    const list = within(screen.getByRole('region', { name: 'Creators who show the items' })).getAllByRole('listitem')
    expect(list[0]!.textContent).toContain(creatorsFor(creatorsOf(ITEMS), 'en')[0]!.name)
    expect(list[0]!.textContent).toMatch(/About:/)
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  })
})
