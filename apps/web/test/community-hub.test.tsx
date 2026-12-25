// The community page (docs/specs/site/community-hub.md) and the invitation to send the first pack (docs/specs/site/community.md).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Avatar } from '@/components/Avatar'
import { buildPublicConfig, discordInvite } from '@/lib/config'
import { changeState } from '@/lib/state'
import { routeMetadata, SITE_ROUTES } from '@/lib/seo'
import { sitemapXml } from '@/features/files/public-files'
import { CommunityHub } from '@/features/community/CommunityHub'
import { CreatorsIndex } from '@/features/community/CreatorsIndex'
import { CREATORS } from '@/features/community/creator-pages'
import { readContributors } from '@/features/community/hub'
import { communityPeople } from '@/features/community/people'
import { takePartLevels } from '@/features/community/TakePart'
import { Header, ROUTES } from '@/features/layout/Header'
import { titleOf } from '@/features/layout/PageTitle'
import { metadata } from '@/app/(site)/community/page'
import { EN, PT, Providers } from './support'

// One router for the whole file, so a test can see where the submit button sends an empty setup (community.md R11).
const router = vi.hoisted(() => ({ push: vi.fn() }))
const path = vi.hoisted(() => ({ now: '/' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: router.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => path.now,
}))

const ROOT = join(__dirname, '..', '..', '..')
const realConfig = JSON.parse(readFileSync(join(ROOT, 'data/config.json'), 'utf8'))
const AVATAR = 'https://avatars.githubusercontent.com/u/1?v=4'
const people = [
  { login: 'HerbertJulio', avatar: AVATAR, roles: ['code', 'pack'] },
  { login: 'maria-dev', avatar: 'https://avatars.githubusercontent.com/u/2', roles: ['pack'] },
]
const section = (name: string) => screen.queryByRole('region', { name })

describe('community page: route, title and header (R1, R2)', () => {
  it('the page has its title, canonical and alternates, and is in SITE_ROUTES and the sitemap', () => {
    expect(metadata.title).toBe('Community')
    expect(metadata.alternates?.canonical).toBe('/community')
    expect(metadata).toEqual(routeMetadata(buildPublicConfig(realConfig).brand, '/community', 'Community'))
    expect(SITE_ROUTES).toContain('/community')
    const sm = sitemapXml('https://example.org', '2026-12-05')
    expect(sm).toContain('<loc>https://example.org/community</loc>')
    expect(sm).toContain('hreflang="en" href="https://example.org/community"')
  })
  it('the tab title follows the language', () => {
    expect(titleOf('/community', PT, 'SA')).toBe('Comunidade · SA')
    expect(titleOf('/community/', EN, 'SA')).toBe('Community · SA')
  })
  it('the header has "Comunidade" between Novidades and Meu setup, in the row and in the menu', () => {
    expect(ROUTES.map((r) => r.href)).toEqual(['/', '/explore', '/news', '/community', '/setup', '/how-it-works', '/help'])
    render(<Providers><Header /></Providers>)
    const row = screen.getByRole('navigation', { name: 'Seções' })
    expect(within(row).getByRole('link', { name: 'Comunidade' }).getAttribute('href')).toBe('/community')
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    const menu = document.getElementById('site-menu')!
    expect(within(menu).getByRole('link', { name: 'Comunidade' }).getAttribute('href')).toBe('/community')
  })
})

describe('header: the packs are a tab of Explore (site-header.md R4)', () => {
  afterEach(() => {
    path.now = '/'
  })
  it('Explore stays marked on /packs and on a pack page; Novidades on /news', () => {
    for (const [at, marked] of [['/packs', 'Explorar'], ['/packs/agencia', 'Explorar'], ['/explore', 'Explorar'], ['/news', 'Novidades'], ['/packsx', null]] as const) {
      path.now = at
      const { unmount } = render(<Providers><Header /></Providers>)
      const row = screen.getByRole('navigation', { name: 'Seções' })
      expect(within(row).queryAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page').map((a) => a.textContent)).toEqual(marked ? [marked] : [])
      expect(within(row).queryByRole('link', { name: 'Packs' })).toBeNull()
      unmount()
    }
  })
})

describe('community page: sections (R3 to R12)', () => {
  it('with an empty config and no community pack: no showcase, how to take part, the creators, the creator courses, the invitation with the submit button and the shared packs; no discussions, Discord or contributors', () => {
    render(<Providers><CommunityHub /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Comunidade' })).toBeTruthy()
    expect(section('Vitrine da comunidade')).toBeNull()
    expect(section('Criadores que mostram os itens')).toBeTruthy()
    const invite = section('Mostre o seu setup')!
    expect(within(invite).getByRole('button', { name: 'Enviar meu pack' })).toBeTruthy()
    const shared = section('Recebeu um pack de alguém?')!
    expect(within(shared).getByRole('link', { name: /Colar um código/ }).getAttribute('href')).toBe('/pack')
    expect(within(shared).getByRole('link', { name: 'Compartilhar meu setup' }).getAttribute('href')).toBe('/setup')
    expect(section('Discussões no GitHub')).toBeNull()
    expect(section('Discord')).toBeNull()
    expect(section('Quem contribui')).toBeNull()
    const order = [...document.querySelectorAll('section h2')].map((h) => h.textContent)
    expect(order).toEqual(['Como participar', 'Criadores que mostram os itens', 'Cursos dos criadores', 'Mostre o seu setup', 'Recebeu um pack de alguém?', 'Perfis por tarefa'])
    // The profile showcase links from here, not from the header (site/profile-showcase.md R10).
    expect(within(section('Perfis por tarefa')!).getByRole('link', { name: /Ver os perfis/ }).getAttribute('href')).toBe('/profiles')
  })

  it('the discussions: the main link and one per category, outside links in a new tab without referrer (R6, R11)', () => {
    render(<Providers config={buildPublicConfig(realConfig)}><CommunityHub /></Providers>)
    const disc = section('Discussões no GitHub')!
    const links = within(disc).getAllByRole('link')
    // No categories read by the build: the new English slugs.
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://github.com/Howlks/specialist-gerenciador/discussions',
      ...['q-a', 'ideas', 'show-and-tell', 'announcements', 'packs'].map((slug) => `https://github.com/Howlks/specialist-gerenciador/discussions/categories/${slug}`),
    ])
    expect(links.map((a) => a.textContent?.replace(/\s*\(abre numa nova aba\)/, ''))).toEqual(['Abrir as discussões', 'Dúvidas', 'Ideias', 'Mostre seu setup', 'Novidades', 'Comentários dos itens'])
    for (const a of links) {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    }
  })

  it('the category links follow the slugs the build read, before and after the owner renames them (R6, R14)', () => {
    const before = { contributors: null, discussions: { slugs: { questions: 'duvidas', ideas: 'ideias', showSetup: 'mostre-seu-setup', news: 'novidades', itemComments: 'pacotes' }, giscusCategory: 'Pacotes' } }
    const { unmount } = render(<Providers config={buildPublicConfig(realConfig, {}, before)}><CommunityHub /></Providers>)
    const hrefs = () => within(section('Discussões no GitHub')!).getAllByRole('link').slice(1).map((a) => a.getAttribute('href')!.split('/categories/')[1])
    expect(hrefs()).toEqual(['duvidas', 'ideias', 'mostre-seu-setup', 'novidades', 'pacotes'])
    unmount()
    // A slug that is not a GitHub slug falls back to the new English one.
    render(<Providers config={buildPublicConfig(realConfig, {}, { discussions: { slugs: { questions: 'q-a', ideas: '../evil', showSetup: 'Show and tell' } } })}><CommunityHub /></Providers>)
    expect(hrefs()).toEqual(['q-a', 'ideas', 'show-and-tell', 'announcements', 'packs'])
  })

  it('giscus uses the category name the build read by its id; without it, the config name (R14)', () => {
    expect(buildPublicConfig(realConfig).community.giscus.category).toBe(realConfig.community.giscus.category)
    expect(buildPublicConfig(realConfig, {}, { discussions: { giscusCategory: 'Packs' } }).community.giscus.category).toBe('Packs')
    expect(buildPublicConfig(realConfig, {}, { discussions: { giscusCategory: '' } }).community.giscus.category).toBe(realConfig.community.giscus.category)
    // Without the category id the build has nothing to look up: the config name stays.
    const noId = { ...realConfig, community: { ...realConfig.community, giscus: { ...realConfig.community.giscus, categoryId: '' } } }
    expect(buildPublicConfig(noId, {}, { discussions: { giscusCategory: 'Packs' } }).community.giscus.category).toBe(realConfig.community.giscus.category)
  })

  it('Discord: only discord.gg or discord.com/invite with a code; anything else hides the section (R7)', () => {
    expect(discordInvite('https://discord.gg/abc-123')).toBe('https://discord.gg/abc-123')
    expect(discordInvite('  https://discord.com/invite/AbC9  ')).toBe('https://discord.com/invite/AbC9')
    for (const bad of ['', 'http://discord.gg/abc', 'https://discord.gg/a', 'https://discord.gg/abc/def', 'https://discord.gg/abc?x=1', 'https://discord.com/abc', 'https://evil.example/discord.gg/abc', 'https://discord.gg.evil.example/abc', 'javascript:alert(1)', 42, null])
      expect(discordInvite(bad), String(bad)).toBe('')

    const { unmount } = render(<Providers config={buildPublicConfig({ community: { discord: 'https://discord.gg/specialist' } })}><CommunityHub /></Providers>)
    const join = within(section('Discord')!).getByRole('link', { name: /Entrar no Discord/ })
    expect(join.getAttribute('href')).toBe('https://discord.gg/specialist')
    expect(join.getAttribute('target')).toBe('_blank')
    expect(join.getAttribute('rel')).toBe('noopener noreferrer')
    // An outside link only: no frame or script from Discord.
    expect(document.querySelector('iframe')).toBeNull()
    expect(document.querySelectorAll('[src*="discord"]')).toHaveLength(0)
    unmount()

    render(<Providers config={buildPublicConfig({ community: { discord: 'https://discord.gg/abc/../evil' } })}><CommunityHub /></Providers>)
    expect(section('Discord')).toBeNull()
  })

  it('a picture that does not load gives its place to the plain circle, and a new address is tried again (R10)', () => {
    const plain = <i data-testid="plain" />
    const { container, rerender } = render(<Avatar src={AVATAR} size={32} fallback={plain} />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByTestId('plain')).toBeTruthy()
    rerender(<Avatar src={`${AVATAR}&s=64`} size={32} fallback={plain} />)
    expect(container.querySelector('img')!.getAttribute('src')).toBe(`${AVATAR}&s=64`)
    rerender(<Avatar src="" fallback={plain} />)
    expect(container.querySelector('img')).toBeNull()
  })

  it('a picture that failed before the page was live also gives its place (R10)', () => {
    const complete = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    const { container } = render(<Avatar src={AVATAR} fallback={<i data-testid="plain" />} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByTestId('plain')).toBeTruthy()
    complete.mockRestore()
  })

  it('the contributors: a link to each GitHub profile, the avatar at s=64 with no referrer and the marks (R9, R10)', () => {
    render(<Providers config={buildPublicConfig({}, {}, { contributors: people })}><CommunityHub /></Providers>)
    const list = section('Quem contribui')!
    const links = within(list).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://github.com/HerbertJulio', 'https://github.com/maria-dev', '/creators'])
    expect(links[0]!.getAttribute('rel')).toBe('noopener noreferrer')
    expect(links[0]!.textContent).toMatch(/HerbertJulio\s*código, pack/)
    const img = links[0]!.querySelector('img')!
    expect(img.getAttribute('src')).toBe(`${AVATAR}&s=64`)
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(img.getAttribute('alt')).toBe('')
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(links[1]!.querySelector('img')!.getAttribute('src')).toBe('https://avatars.githubusercontent.com/u/2?s=64')
  })

  it('the browser checks the list again; nothing left, not a list or null hides the section (R9)', () => {
    const list = readContributors([
      { login: 'ok-person', avatar: 'https://evil.example/a.png', roles: ['code'] },
      { login: 'OK-PERSON', avatar: AVATAR, roles: ['pack'] },
      { login: 'dependabot[bot]', avatar: AVATAR, roles: ['code'] },
      { login: '-starts-with-hyphen', avatar: AVATAR, roles: ['code'] },
      { login: 'a'.repeat(40), avatar: AVATAR, roles: ['code'] },
      { login: 'no-role', avatar: AVATAR, roles: ['admin'] },
      { login: 'tipper', avatar: AVATAR, roles: ['tip', 'profile'] },
      { login: 'twice', avatar: AVATAR, roles: ['code', 'code', 'pack'] },
      'text',
      null,
    ])
    expect(list).toEqual([
      { login: 'ok-person', avatar: '', roles: ['code'] },
      { login: 'tipper', avatar: AVATAR, roles: ['tip', 'profile'] },
      { login: 'twice', avatar: AVATAR, roles: ['code', 'pack'] },
    ])
    expect(readContributors(Array.from({ length: 150 }, (_, i) => ({ login: `p${i}`, avatar: '', roles: ['code'] })))).toHaveLength(100)
    for (const empty of [null, undefined, {}, [], [{ login: 'x[bot]', roles: ['code'] }]]) expect(readContributors(empty)).toBeNull()

    render(<Providers config={buildPublicConfig({}, {}, { contributors: [{ login: 'bad login', roles: ['code'] }] })}><CommunityHub /></Providers>)
    expect(section('Quem contribui')).toBeNull()
  })

  it('in English (R12)', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers config={buildPublicConfig({ ...realConfig, community: { ...realConfig.community, discord: 'https://discord.gg/specialist' } }, {}, { contributors: people })}><CommunityHub /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Community' })).toBeTruthy()
    expect(within(section('Show your setup')!).getByRole('button', { name: 'Submit my pack' })).toBeTruthy()
    expect(section('Creators who show the items')).toBeTruthy()
    expect(within(section('Got a pack from someone?')!).getByRole('link', { name: /Paste a code/ })).toBeTruthy()
    expect(within(section('Discussions on GitHub')!).getAllByRole('link').map((a) => a.textContent?.replace(/\s+/g, ' '))).toContain('Q&A (opens in a new tab)')
    expect(within(section('Discord')!).getByRole('link', { name: /Join the Discord/ })).toBeTruthy()
    expect(within(section('Contributors')!).getAllByRole('link')[0]!.textContent).toMatch(/code, pack/)
  })
})

describe('how to take part (R16)', () => {
  const FORMS = join(ROOT, '.github/ISSUE_TEMPLATE')
  it('three levels; each form a link names exists, each outside link opens apart and the tips step follows the tips', () => {
    const args = { product: 'o/p', repository: 'o/r' }
    const levels = takePartLevels({ ...args, tips: true })
    expect(levels.map((l) => l.level)).toEqual(['quick', 'share', 'build'])
    const steps = levels.flatMap((l) => l.steps)
    const forms = steps.map((x) => (x.href.startsWith('https://') ? new URL(x.href).searchParams.get('template') : null)).filter((x) => x !== null)
    expect(forms.length).toBeGreaterThanOrEqual(4)
    for (const form of forms) expect(existsSync(join(FORMS, form)), form).toBe(true)
    // A site step goes to a page of the site.
    for (const x of steps.filter((y) => y.href.startsWith('/'))) expect(SITE_ROUTES as readonly string[], x.href).toContain(x.href.split('#')[0])
    expect(takePartLevels({ ...args, tips: false }).flatMap((l) => l.steps).map((x) => x.id)).not.toContain('tip')
    expect(takePartLevels({ ...args, tips: false }).flatMap((l) => l.steps)).toHaveLength(steps.length - 1)

    render(<Providers><CommunityHub /></Providers>)
    for (const a of within(section('Como participar')!).getAllByRole('link').filter((x) => x.getAttribute('href')!.startsWith('https://'))) {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    }
  })
})

describe('the creators page (creator-page.md R8, R9)', () => {
  const pack = { number: 1, title: 'Meu pack', author: { login: 'Maria-Dev', avatar: '' }, url: 'https://github.com/o/r/issues/1', createdAt: '', items: ['ollama'] }
  const tip = { number: 2, about: { kind: 'item' as const, id: 'ollama' }, text: 'x', author: 'joao', url: 'https://github.com/o/r/issues/2', createdAt: '' }
  it('joins what each person has by login, without case, and invents nobody', () => {
    const list = communityPeople(readContributors(people), { packs: [pack], profiles: [], tips: [tip] })
    expect(list.map((p) => [p.login, p.roles, p.packs.length, p.tips.length])).toEqual([
      ['HerbertJulio', ['code', 'pack'], 0, 0],
      ['maria-dev', ['pack'], 1, 0],
      ['joao', ['tip'], 0, 1],
    ])
    expect(communityPeople(null, { packs: [], profiles: [], tips: [] })).toEqual([])
  })
  it('every creator, a language filter, the people with links to their work and a way in', () => {
    render(<Providers><CreatorsIndex people={communityPeople(null, { packs: [pack], profiles: [], tips: [tip] })} /></Providers>)
    const videos = within(section('Criadores que mostram os itens')!)
    expect(videos.getAllByRole('listitem')).toHaveLength(CREATORS.length)
    fireEvent.click(videos.getByRole('button', { name: /^Em inglês/ }))
    expect(videos.getAllByRole('listitem')).toHaveLength(CREATORS.filter((c) => c.lang === 'en').length)
    const contributors = within(section('Quem contribui')!)
    const hrefs = contributors.getAllByRole('link').map((a) => a.getAttribute('href')!)
    expect(hrefs).toEqual(expect.arrayContaining(['https://github.com/Maria-Dev', 'https://github.com/joao', '/items/ollama', '/community#hubTakePart']))
    expect(hrefs.some((h) => h.startsWith('/pack?c=SA-'))).toBe(true)
  })
  it('with nobody yet there is only the invitation', () => {
    render(<Providers><CreatorsIndex people={[]} /></Providers>)
    expect(within(section('Quem contribui')!).queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getByText(PT.t('cr.peopleInvite'))).toBeTruthy()
  })
})

describe('the invitation to send the first pack (community.md R9 to R11)', () => {
  it('with an empty setup the button warns and goes to /explore; with items it opens the issue titled with the names', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    router.push.mockClear()
    try {
      render(<Providers><CommunityHub /></Providers>)
      const button = screen.getByRole('button', { name: 'Enviar meu pack' })
      fireEvent.click(button)
      expect(screen.getByRole('status').textContent).toMatch(/Adicione alguns itens antes de enviar\./)
      expect(open).not.toHaveBeenCalled()
      expect(router.push).toHaveBeenCalledWith('/explore')
      router.push.mockClear()
      act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
      fireEvent.click(button)
      const url = new URL(String(open.mock.calls[0]![0]))
      expect(url.pathname).toBe('/Howlks/specialist-gerenciador/issues/new')
      expect(url.searchParams.get('title')).toBe('Pack: Ollama')
      expect(url.searchParams.get('template')).toBe('pack.yml')
      // The form the link names exists (github-surfaces R5).
      expect(existsSync(join(ROOT, '.github/ISSUE_TEMPLATE', url.searchParams.get('template')!))).toBe(true)
      expect(router.push).not.toHaveBeenCalled()
    } finally {
      open.mockRestore()
    }
  })
})
