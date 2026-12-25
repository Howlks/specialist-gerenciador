// The page of each creator of the catalog videos (docs/specs/site/creator-page.md).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CreatorVideo } from '@specialist-agent/core/media'
import { ITEMS } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { community } from '@/lib/i18n/texts/community'
import { changeState } from '@/lib/state'
import { creatorMetadata, creatorRoute } from '@/lib/seo'
import { sitemapXml } from '@/features/files/public-files'
import { creatorPages, creatorSlug, creatorVideos, type Creator } from '@/features/community/creator-list'
import { CREATORS, CREATOR_PAGES, creatorBySlug, packsOf, videosOf } from '@/features/community/creator-pages'
import { CreatorPage } from '@/features/community/CreatorPage'
import { titleOf } from '@/features/layout/PageTitle'
import { generateMetadata, generateStaticParams } from '@/app/(site)/creators/[slug]/page'
import { EN, PT, Providers } from './support'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/creators/deborahfolloni',
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

const creator = (name: string, channel: string): Creator => ({ name, channel, items: ['a'], videos: 1 })
const video = (channel: string, url = 'https://www.youtube.com/watch?v=abcdefghijk', title = 'Um vídeo'): CreatorVideo => ({ url, title, creator: 'Ana', channel, checked: '2026-11-09' })
const SLUG = 'deborahfolloni'
const realConfig = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'data/config.json'), 'utf8'))

describe('the page name (R1)', () => {
  it('is the last part of the channel, without "@", decoded, without accents, in lowercase, with "-" for the rest', () => {
    expect(creatorSlug('https://www.youtube.com/@deborahfolloni')).toBe('deborahfolloni')
    expect(creatorSlug('https://www.youtube.com/@vcp2.0')).toBe('vcp2-0')
    expect(creatorSlug('https://www.youtube.com/@eduardoci%C3%AAnciadosdados')).toBe('eduardocienciadosdados')
    expect(creatorSlug('https://www.youtube.com/@ABC_Dev/')).toBe('abc-dev')
    expect(creatorSlug('https://www.instagram.com/bob')).toBe('bob')
    expect(creatorSlug('https://www.youtube.com/@%E0%A4')).toBe('e0-a4')
    expect(creatorSlug('https://www.youtube.com/@___')).toBe('')
  })

  it('the same name on another platform gets the platform; a name still taken or empty has no page', () => {
    const pages = creatorPages([
      creator('Ana', 'https://www.youtube.com/@ana'),
      creator('Ana IG', 'https://www.instagram.com/ana'),
      creator('Ana 2', 'https://www.instagram.com/Ana'),
      creator('Vazio', 'https://www.youtube.com/@___'),
    ])
    expect(pages.map((p) => [p.slug, p.creator.name])).toEqual([
      ['ana', 'Ana'],
      ['ana-instagram', 'Ana IG'],
    ])
  })

  it('every creator of the real catalog has a page, with a unique name of letters, digits and "-"', () => {
    expect(CREATOR_PAGES.length).toBe(CREATORS.length)
    expect(new Set(CREATOR_PAGES.map((p) => p.slug)).size).toBe(CREATOR_PAGES.length)
    for (const p of CREATOR_PAGES) expect(p.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    expect(generateStaticParams()).toEqual(CREATOR_PAGES.map((p) => ({ slug: p.slug })))
  })
})

describe('the videos (R2)', () => {
  it('only the channel\'s videos (case and trailing slash ignored) that the site plays, in catalog order, with the title or the address', () => {
    const items = [
      { id: 'a', videos: [video('https://www.youtube.com/@Ana/'), video('https://www.youtube.com/@bob')] },
      { id: 'b', videos: [video('https://www.youtube.com/@ana', 'https://example.com/v'), video('https://www.youtube.com/@ana', 'https://www.youtube.com/watch?v=bbbbbbbbbbb', '  ')] },
    ]
    expect(creatorVideos(items, 'https://www.youtube.com/@ana')).toEqual([
      { item: 'a', title: 'Um vídeo', url: 'https://www.youtube.com/watch?v=abcdefghijk' },
      { item: 'b', title: 'https://www.youtube.com/watch?v=bbbbbbbbbbb', url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb' },
    ])
  })

  it('the real creator has as many videos on the page as the community card counts', () => {
    const page = creatorBySlug(SLUG)!
    expect(videosOf(page).length).toBe(page.creator.videos)
  })
})

describe('the route, the title and the sitemap (R1, R4)', () => {
  it('metadata: the name, the counts, the canonical and the default image; another name gives none', async () => {
    const page = creatorBySlug(SLUG)!
    const meta = await generateMetadata({ params: Promise.resolve({ slug: SLUG }) })
    expect(meta).toEqual(creatorMetadata(buildPublicConfig(realConfig).brand, SLUG, page.creator))
    expect(meta.title).toBe(page.creator.name)
    expect(meta.alternates?.canonical).toBe('/creators/deborahfolloni')
    expect(meta.openGraph?.images).toEqual(['/og.png'])
    // In English like the HTML (site/language.md R4).
    expect(meta.description).toMatch(new RegExp(`^\\d+ videos? by ${page.creator.name} about \\d+ projects? in the catalog\\.$`))
    expect(creatorMetadata(buildPublicConfig({}).brand, SLUG, { name: 'Ana', videos: 1, items: ['a'] }).description).toBe('1 video by Ana about 1 project in the catalog.')
    expect(creatorMetadata(buildPublicConfig({}).brand, SLUG, { name: 'Ana', videos: 3, items: ['a', 'b'] }).description).toBe('3 videos by Ana about 2 projects in the catalog.')
    expect(await generateMetadata({ params: Promise.resolve({ slug: 'nao-existe' }) })).toEqual({})
  })

  it('the tab title is the creator\'s name; the sitemap has one entry per creator', () => {
    const name = creatorBySlug(SLUG)!.creator.name
    expect(titleOf('/creators/deborahfolloni', PT, 'SA')).toBe(`${name} · SA`)
    expect(titleOf('/creators/deborahfolloni/', EN, 'SA')).toBe(`${name} · SA`)
    expect(titleOf('/creators/nao-existe', PT, 'SA')).toBe('SA')
    const sm = sitemapXml('https://example.org', '2026-12-12')
    for (const p of CREATOR_PAGES) expect(sm).toContain(`<loc>https://example.org${creatorRoute(p.slug)}</loc>`)
    expect(sm).toContain('hreflang="en" href="https://example.org/creators/deborahfolloni?lang=en"')
  })
})

describe('the page (R2, R3, R5, R6)', () => {
  it('shows the name, the channel in a new tab, the videos, the projects, the packs and the request to fix', () => {
    const page = creatorBySlug(SLUG)!
    render(<Providers><CreatorPage slug={SLUG} /></Providers>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(page.creator.name)
    const trail = within(screen.getByRole('navigation', { name: 'Você está em' }))
    expect(trail.getByRole('link', { name: 'Criadores' }).getAttribute('href')).toBe('/creators')
    const channel = screen.getByRole('link', { name: 'Abrir o canal no YouTube (abre numa nova aba)' })
    expect(channel.getAttribute('href')).toBe(page.creator.channel)
    expect(channel.getAttribute('target')).toBe('_blank')
    expect(channel.getAttribute('rel')).toBe('noopener noreferrer')

    const videos = within(screen.getByRole('region', { name: 'Vídeos' })).getAllByRole('listitem')
    expect(videos.length).toBe(videosOf(page).length)
    const watch = within(videos[0]!).getAllByRole('link')
    expect(watch[0]!.getAttribute('href')).toBe(videosOf(page)[0]!.url)
    expect(watch[0]!.getAttribute('target')).toBe('_blank')
    expect(watch[1]!.getAttribute('href')).toBe(`/items/${videosOf(page)[0]!.item}`)

    const items = within(screen.getByRole('region', { name: 'Projetos dos vídeos' })).getAllByRole('link')
    expect(items.map((a) => a.getAttribute('href'))).toEqual(page.creator.items.map((id) => `/items/${id}`))

    const packs = packsOf(page)
    const packRegion = screen.queryByRole('region', { name: 'Packs com esses projetos' })
    if (packs.length) expect(within(packRegion!).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(packs.map((p) => `/packs/${p.id}`))
    else expect(packRegion).toBeNull()

    const fix = screen.getByRole('link', { name: /^Pedir correção ou remoção/ })
    const url = new URL(fix.getAttribute('href')!)
    expect(url.origin + url.pathname).toMatch(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/new$/)
    expect(url.searchParams.get('title')).toBe(`Creator page · Página do criador: ${page.creator.name}`)
    // A form that exists: a blank issue is off in this repository, so a link without one is a dead end.
    expect(url.searchParams.get('template')).toBe('report.yml')
    expect([...url.searchParams.values()].join(' ')).toContain('/creators/deborahfolloni')
    expect(fix.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('a creator with no pack has no pack section', () => {
    const lonely = CREATOR_PAGES.find((p) => packsOf(p).length === 0)
    if (!lonely) return
    render(<Providers><CreatorPage slug={lonely.slug} /></Providers>)
    expect(screen.queryByRole('region', { name: 'Packs com esses projetos' })).toBeNull()
  })

  it('in English', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><CreatorPage slug={SLUG} /></Providers>)
    expect(screen.getByRole('link', { name: 'Open the channel on YouTube (opens in a new tab)' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Projects in the videos' })).toBeTruthy()
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  })

  it('a name outside the list draws nothing', () => {
    const { container } = render(<Providers><CreatorPage slug="nao-existe" /></Providers>)
    expect(container.textContent).toBe('')
  })

  it('the new texts exist in both languages and do not promise safety', () => {
    const texts = Object.entries(community).filter(([k]) => k.startsWith('cp.'))
    expect(texts.length).toBeGreaterThan(5)
    for (const [, [pt, en]] of texts) {
      expect(pt && en).toBeTruthy()
      expect(`${pt} ${en}`).not.toMatch(/segur[oa]|\bsafe\b|\bsecure\b/i)
    }
  })
})

it('the real catalog has items with videos (otherwise the route would have no page)', () => {
  expect(ITEMS.some((m) => (m.videos ?? []).length > 0)).toBe(true)
})
