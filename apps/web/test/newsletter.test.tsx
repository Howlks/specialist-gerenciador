// The newsletter pages: the list, one issue, the route that serves both, the metadata, the tab title, the sitemap, the
// footer link and the links to the feed (docs/specs/site/newsletter.md R1 to R9, R12). Every issue here is made up.
import { renderToStaticMarkup } from 'react-dom/server'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NewsletterIssue } from '@specialist-agent/core/newsletter'
import { buildPublicConfig } from '@/lib/config'
import { issueTitle, linkTarget, titleLang, weekLabel, weekParts } from '@/lib/newsletter'
import { changeState } from '@/lib/state'
import { newsletterMetadata, newsletterRoute } from '@/lib/seo'
import { TEXTS } from '@/lib/i18n/texts'
import { sitemapXml } from '@/features/files/public-files'
import { Footer } from '@/features/layout/Footer'
import { ROUTES } from '@/features/layout/Header'
import { PageTitle, titleOf } from '@/features/layout/PageTitle'
import { clearOwnTitle, ownTitle, setOwnTitle, subscribeOwnTitle } from '@/features/layout/page-title'
import { NewsletterIssuePage } from '@/features/newsletter/NewsletterIssue'
import { NewsletterList } from '@/features/newsletter/NewsletterList'
import { EN, PT, Providers } from './support'

const SITE = 'https://site.example'
const config = buildPublicConfig({ brand: { name: 'SA', url: SITE } })

const W51: NewsletterIssue = { week: '2026-W51', title: 'A mais nova', titleEn: 'The newest', blocks: [{ type: 'paragraph', content: [{ text: 'Texto.' }] }] }
const W50: NewsletterIssue = {
  week: '2026-W50',
  title: 'Selos da semana',
  titleEn: 'Seals of the week',
  blocks: [
    { type: 'heading', level: 2, content: [{ text: 'Segurança' }] },
    {
      type: 'paragraph',
      content: [
        { text: 'Veja ' },
        { text: 'Cache Tax', href: `${SITE}/items/cache-tax?lang=pt#top` },
        { text: ' e ' },
        { text: 'o repositório', href: 'https://github.com/a/b' },
        { text: ': ' },
        { text: 'ofuscado', code: true },
        { text: ' <b>não é HTML</b>' },
      ],
    },
    { type: 'heading', level: 3, content: [{ text: 'Detalhe' }] },
    { type: 'list', ordered: false, items: [[{ text: 'um' }], [{ text: 'dois ' }, { text: 'x', code: true }]] },
    { type: 'list', ordered: true, start: 3, items: [[{ text: 'três' }], [{ text: 'quatro' }]] },
    { type: 'list', ordered: true, items: [[{ text: 'primeiro' }]] },
    {
      type: 'paragraph',
      content: [{ text: 'golpe', href: 'javascript:alert(1)' }, { text: ' e ' }, { text: 'sem cadeado', href: 'http://site.example/x' }, { text: ' e ' }, { text: 'npx y', code: true, href: 'https://github.com/a/c' }],
    },
  ],
}
const W49: NewsletterIssue = { week: '2026-W49', title: 'Só em português', titleEn: '', blocks: [{ type: 'paragraph', content: [{ text: 'Texto.' }] }] }
const ISSUES = [W51, W50, W49]

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/newsletter/2026-W50',
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
}))
// jsdom cannot tell the router's link from a plain one: here the router's carries a mark.
vi.mock('next/link', async () => {
  const { createElement } = await import('react')
  return { default: ({ href, children, ...rest }: { href: string; children?: React.ReactNode }) => createElement('a', { href, 'data-router': '', ...rest }, children) }
})
// The route reads the real data file and the real config; here it gets the made-up issues (none, for the empty site)
// and the made-up site.
const data = vi.hoisted(() => ({ issues: [] as unknown[] }))
vi.mock('@/lib/newsletter.server', () => ({
  get NEWSLETTERS() {
    return data.issues
  },
}))
vi.mock('@/lib/data.server', async () => {
  const { buildPublicConfig: build } = await import('@/lib/config')
  return { publicConfig: () => build({ brand: { name: 'SA', url: 'https://site.example' } }) }
})

const english = () => act(() => changeState((s) => ({ ...s, lang: 'en' })))
const show = (ui: React.ReactNode) => render(<Providers config={config}>{ui}</Providers>)
/** The element that holds the blocks of the issue on the screen. */
const body = () => screen.getByRole('heading', { level: 2, name: 'Segurança' }).parentElement!
const hrefs = (el: HTMLElement) => within(el).getAllByRole('link').map((a) => a.getAttribute('href'))
const summary = ({ week, title, titleEn }: NewsletterIssue) => ({ week, title, titleEn })

afterEach(() => {
  setOwnTitle(null)
  data.issues = []
})

describe('the list, /newsletter (R1, R6)', () => {
  it('lists the issues in the order given, each as a link with its week and its title', () => {
    show(<NewsletterList issues={ISSUES} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Newsletter')
    const links = within(screen.getByRole('list')).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/newsletter/2026-W51', '/newsletter/2026-W50', '/newsletter/2026-W49'])
    expect(links.map((a) => a.textContent)).toEqual(['Semana 51 de 2026A mais nova', 'Semana 50 de 2026Selos da semana', 'Semana 49 de 2026Só em português'])
  })

  it('with an issue the list links to the feed, a plain link: the address is a file, not a page (R12)', () => {
    show(<NewsletterList issues={ISSUES} />)
    const feed = screen.getByRole('link', { name: 'Acompanhe pelo feed RSS' })
    expect(feed.getAttribute('href')).toBe('/newsletter.xml')
    expect(feed.hasAttribute('data-router')).toBe(false)
    expect(screen.getByRole('list').contains(feed)).toBe(false)
    cleanup()
    english()
    show(<NewsletterList issues={ISSUES} />)
    expect(screen.getByRole('link', { name: 'Follow the RSS feed' }).getAttribute('href')).toBe('/newsletter.xml')
  })

  it('in English: the week and `titleEn`, and `title` when there is no `titleEn`', () => {
    english()
    show(<NewsletterList issues={ISSUES} />)
    const links = within(screen.getByRole('list')).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['Week 51 of 2026The newest', 'Week 50 of 2026Seals of the week', 'Week 49 of 2026Só em português'])
    // The list says beforehand that the issues are in Portuguese.
    expect(document.body.textContent).toContain('What changed in the catalog each week')
    expect(document.body.textContent).toContain('The issues are written in Portuguese.')
    // A title with no English version is marked as Portuguese; the others, and all of them in Portuguese, are not.
    expect(links.map((a) => a.querySelector('[lang]')?.getAttribute('lang') ?? null)).toEqual([null, null, 'pt-BR'])
    cleanup()
    act(() => changeState((s) => ({ ...s, lang: 'pt' })))
    show(<NewsletterList issues={ISSUES} />)
    expect(screen.getByRole('list').querySelector('[lang]')).toBeNull()
    expect(document.body.textContent).not.toContain('Portuguese')
  })

  it('with no issue: it says so, and there is no list', () => {
    show(<NewsletterList issues={[]} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Newsletter')
    expect(screen.getByText('Nenhuma edição publicada ainda.')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryAllByRole('link')).toEqual([])
  })
})

describe('one issue, /newsletter/<week> (R2, R4 to R6)', () => {
  it('shows the trail, the week, the title as the page heading and each block as its element', () => {
    show(<NewsletterIssuePage issue={W50} />)
    const trail = screen.getByRole('navigation', { name: 'Você está em' })
    expect(within(trail).getByRole('link', { name: 'Newsletter' }).getAttribute('href')).toBe('/newsletter')
    expect(trail.querySelector('[aria-current="page"]')!.textContent).toBe('Semana 50 de 2026')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Selos da semana')
    expect([...body().children].map((el) => el.tagName)).toEqual(['H2', 'P', 'H3', 'UL', 'OL', 'OL', 'P'])
    expect([...body().querySelectorAll('ul > li')].map((li) => li.textContent)).toEqual(['um', 'dois x'])
    const [third, first] = [...body().querySelectorAll('ol')]
    expect(third.getAttribute('start')).toBe('3')
    expect([...third.children].map((li) => li.textContent)).toEqual(['três', 'quatro'])
    expect(first.hasAttribute('start')).toBe(false)
    expect([...body().querySelectorAll('code')].map((c) => c.textContent)).toEqual(['ofuscado', 'x', 'npx y'])
    // In Portuguese the body needs no language mark.
    expect(body().hasAttribute('lang')).toBe(false)
  })

  it('every text of the file is text: a tag typed in it is shown, not built', () => {
    show(<NewsletterIssuePage issue={W50} />)
    expect(body().querySelector('b')).toBeNull()
    expect(body().querySelector('p')!.textContent).toBe('Veja Cache Tax e o repositório: ofuscado <b>não é HTML</b>')
  })

  it('a link to this site goes by its path in the same tab; another one opens a new tab; one that is not https is text', () => {
    show(<NewsletterIssuePage issue={W50} />)
    const links = [...body().querySelectorAll('a')]
    expect(links.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')])).toEqual([
      ['Cache Tax', '/items/cache-tax?lang=pt#top', null, null],
      ['o repositório', 'https://github.com/a/b', '_blank', 'noopener'],
      ['npx y', 'https://github.com/a/c', '_blank', 'noopener'],
    ])
    // Code inside a link stays code.
    expect(links[2].querySelector('code')!.textContent).toBe('npx y')
    // The links of the body are plain links: one may point to an address of the site that is not a page.
    expect(links.filter((a) => a.hasAttribute('data-router'))).toEqual([])
    expect(screen.getByRole('link', { name: 'Newsletter' }).hasAttribute('data-router')).toBe(true)
    expect(body().lastElementChild!.textContent).toBe('golpe e sem cadeado e npx y')
  })

  it('linkTarget: the path for the same origin, the address for another https site, nothing for the rest', () => {
    expect(linkTarget(`${SITE}/items/x`, SITE)).toEqual({ path: '/items/x' })
    expect(linkTarget('https://SITE.example:443/packs/y/?lang=en#z', `${SITE}/`)).toEqual({ path: '/packs/y/?lang=en#z' })
    expect(linkTarget(SITE, SITE)).toEqual({ path: '/' })
    for (const out of ['https://github.com/a/b', 'https://site.example.evil.example/items/x', 'https://site.example:8443/items/x']) expect(linkTarget(out, SITE), out).toEqual({ href: out })
    // Without a site address every https link goes out.
    expect(linkTarget('https://site.example/items/x', '')).toEqual({ href: 'https://site.example/items/x' })
    // A path that starts with two slashes would leave the site: it comes out with one.
    expect(linkTarget(`${SITE}//evil.example/x?a=1#h`, SITE)).toEqual({ path: '/evil.example/x?a=1#h' })
    expect(linkTarget(`${SITE}/.//evil.example/y`, SITE)).toEqual({ path: '/evil.example/y' })
    expect(linkTarget(`${SITE}/a/..///evil.example`, SITE)).toEqual({ path: '/evil.example' })
    expect(linkTarget(`${SITE}//items/cache-tax`, SITE)).toEqual({ path: '/items/cache-tax' })
    for (const bad of ['javascript:alert(1)', 'http://site.example/x', '/items/x', '//site.example/x', 'data:text/html,x', '', 'https://', ' https://site.example/x']) expect(linkTarget(bad, SITE), bad).toBeNull()
  })

  it('in English: `titleEn` as the heading and a note that the body is in Portuguese; in Portuguese, no note', () => {
    const note = 'This issue is written in Portuguese.'
    const pt = show(<NewsletterIssuePage issue={W50} />)
    expect(pt.container.textContent).not.toContain(note)
    expect(pt.container.textContent).not.toContain(TEXTS['nl.inPt'][0])
    expect(screen.getByRole('heading', { level: 1 }).hasAttribute('lang')).toBe(false)
    cleanup()
    english()
    const en = show(<NewsletterIssuePage issue={W50} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Seals of the week')
    expect(en.container.textContent).toContain(note)
    expect(screen.getByRole('navigation', { name: 'You are here' }).querySelector('[aria-current="page"]')!.textContent).toBe('Week 50 of 2026')
    // The body stays as it was written, and says in which language.
    expect(body().querySelector('h3')!.textContent).toBe('Detalhe')
    expect(body().getAttribute('lang')).toBe('pt-BR')
    // The title is in English, so it is not marked; one with no English version is.
    expect(screen.getByRole('heading', { level: 1 }).hasAttribute('lang')).toBe(false)
    cleanup()
    show(<NewsletterIssuePage issue={W49} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Só em português')
    expect(screen.getByRole('heading', { level: 1 }).getAttribute('lang')).toBe('pt-BR')
  })

  it('weekParts, weekLabel and issueTitle', () => {
    expect(weekParts('2026-W50')).toEqual({ year: 2026, number: 50 })
    expect(weekParts('2027-W01')).toEqual({ year: 2027, number: 1 })
    for (const bad of ['2026-50', 'latest', '', '2026-W5', '2026-W54', '2026-W00', 'x2026-W50', '2026-W50x']) expect(weekParts(bad), bad).toBeNull()
    expect(weekLabel(PT, '2026-W50')).toBe('Semana 50 de 2026')
    expect(weekLabel(EN, '2027-W01')).toBe('Week 1 of 2027')
    // A week it cannot read comes out as it is.
    expect(weekLabel(PT, 'latest')).toBe('latest')
    expect(issueTitle(W50, false)).toBe('Selos da semana')
    expect(issueTitle(W50, true)).toBe('Seals of the week')
    expect(issueTitle(W49, true)).toBe('Só em português')
    expect([titleLang(W50, false), titleLang(W50, true), titleLang(W49, false), titleLang(W49, true)]).toEqual([undefined, undefined, undefined, 'pt-BR'])
  })

  it('links to the issue before and to the issue after, each only when there is one', () => {
    const both = show(<NewsletterIssuePage issue={W50} older={W49} newer={W51} />)
    const more = screen.getByRole('navigation', { name: 'Outras edições' })
    expect(within(more).getAllByRole('link').map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      ['/newsletter/2026-W49', 'Edição anteriorSó em português'],
      ['/newsletter/2026-W51', 'Edição seguinteA mais nova'],
    ])
    expect(within(more).getAllByRole('link').every((a) => a.hasAttribute('data-router'))).toBe(true)
    expect(more.querySelector('[lang]')).toBeNull()
    both.unmount()
    const oldest = show(<NewsletterIssuePage issue={W49} newer={W50} />)
    expect(within(screen.getByRole('navigation', { name: 'Outras edições' })).getAllByRole('link').map((a) => [a.getAttribute('href'), a.textContent])).toEqual([['/newsletter/2026-W50', 'Edição seguinteSelos da semana']])
    oldest.unmount()
    show(<NewsletterIssuePage issue={W50} />)
    expect(screen.queryByRole('navigation', { name: 'Outras edições' })).toBeNull()
  })

  it('in English the links around say so, with `titleEn`, and a title with no English version is marked as Portuguese', () => {
    english()
    show(<NewsletterIssuePage issue={W50} older={W49} newer={W51} />)
    const links = within(screen.getByRole('navigation', { name: 'Other issues' })).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['Previous issueSó em português', 'Next issueThe newest'])
    expect(links.map((a) => a.querySelector('[lang]')?.getAttribute('lang') ?? null)).toEqual(['pt-BR', null])
    cleanup()
    // The issue before, when it has an English title.
    show(<NewsletterIssuePage issue={W51} older={W50} />)
    expect(within(screen.getByRole('navigation', { name: 'Other issues' })).getAllByRole('link').map((a) => a.textContent)).toEqual(['Previous issueSeals of the week'])
  })
})

describe('the route that serves both (R1 to R3, R7)', () => {
  const route = () => import('@/app/(site)/newsletter/[[...week]]/page')
  const params = (...week: string[]) => ({ params: Promise.resolve(week.length ? { week } : {}) })

  it('generates the list first and then one page per issue; with no issue, the list alone', async () => {
    const { generateStaticParams, dynamicParams } = await route()
    expect(dynamicParams).toBe(false)
    expect(generateStaticParams()).toEqual([{ week: [] }])
    data.issues = ISSUES
    expect(generateStaticParams()).toEqual([{ week: [] }, { week: ['2026-W51'] }, { week: ['2026-W50'] }, { week: ['2026-W49'] }])
  })

  it('renders the list with every issue, and an issue with the ones around it', async () => {
    data.issues = ISSUES
    const { default: Page } = await route()
    show(await Page(params()))
    expect(hrefs(screen.getByRole('list'))).toEqual(['/newsletter/2026-W51', '/newsletter/2026-W50', '/newsletter/2026-W49'])
    cleanup()
    show(await Page(params('2026-W50')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Selos da semana')
    expect(hrefs(screen.getByRole('navigation', { name: 'Outras edições' }))).toEqual(['/newsletter/2026-W49', '/newsletter/2026-W51'])
    cleanup()
    // The newest has nothing after it, and the oldest nothing before it.
    show(await Page(params('2026-W51')))
    expect(hrefs(screen.getByRole('navigation', { name: 'Outras edições' }))).toEqual(['/newsletter/2026-W50'])
    cleanup()
    show(await Page(params('2026-W49')))
    expect(hrefs(screen.getByRole('navigation', { name: 'Outras edições' }))).toEqual(['/newsletter/2026-W50'])
  })

  it('the list gets no body, and an issue gets its own body and only the titles of the ones around it', async () => {
    data.issues = ISSUES
    const { default: Page } = await route()
    expect((await Page(params())).props).toEqual({ issues: ISSUES.map(summary) })
    expect((await Page(params('2026-W50'))).props).toEqual({ issue: W50, older: summary(W49), newer: summary(W51) })
    expect((await Page(params('2026-W51'))).props).toEqual({ issue: W51, older: summary(W50), newer: undefined })
    expect((await Page(params('2026-W49'))).props).toEqual({ issue: W49, older: undefined, newer: summary(W50) })
  })

  it('with no issue the route still renders the list, which says that there is none', async () => {
    const { default: Page } = await route()
    show(await Page(params()))
    expect(screen.getByText('Nenhuma edição publicada ainda.')).toBeTruthy()
  })

  it('a week that is not published, and an address with more than one part, are not found', async () => {
    data.issues = ISSUES
    const { default: Page, generateMetadata } = await route()
    await expect(Page(params('2026-W48'))).rejects.toThrow('NOT_FOUND')
    await expect(Page(params('2026-W50', 'x'))).rejects.toThrow('NOT_FOUND')
    expect(await generateMetadata(params('2026-W48'))).toEqual({})
    expect(await generateMetadata(params('2026-W50', 'x'))).toEqual({})
    data.issues = []
    await expect(Page(params('2026-W50'))).rejects.toThrow('NOT_FOUND')
  })

  it('the metadata: the list with its title and description, an issue with its title and its week', async () => {
    data.issues = ISSUES
    const { generateMetadata } = await route()
    const list = await generateMetadata(params())
    expect(list.title).toBe('Newsletter')
    // In English like the HTML (site/language.md R4).
    expect(list.description).toMatch(/^What changed in the catalog each week/)
    expect(list.alternates).toEqual({ canonical: '/newsletter', languages: { 'pt-BR': '/pt/newsletter', en: '/newsletter', 'x-default': '/newsletter' } })
    expect(list.openGraph).toMatchObject({ title: 'Newsletter · SA', url: '/newsletter', description: list.description })
    expect(list.robots).toBeUndefined()
    const issue = await generateMetadata(params('2026-W50'))
    expect(issue).toEqual(newsletterMetadata(config.brand, W50))
    expect(newsletterRoute('2026-W50')).toBe('/newsletter/2026-W50')
    expect(issue.title).toBe('Seals of the week')
    expect(issue.description).toBe('Newsletter for week 50 of 2026.')
    // An issue with no English title keeps its Portuguese one (site/language.md R10).
    expect((await generateMetadata(params('2026-W49'))).title).toBe('Só em português')
    expect(issue.alternates).toEqual({ canonical: '/newsletter/2026-W50', languages: { 'pt-BR': '/pt/newsletter/2026-W50', en: '/newsletter/2026-W50', 'x-default': '/newsletter/2026-W50' } })
    expect(issue.openGraph).toMatchObject({ title: 'Seals of the week · SA', url: '/newsletter/2026-W50', description: 'Newsletter for week 50 of 2026.' })
  })

  it('with no issue the list asks the search engines not to keep it', async () => {
    const { generateMetadata } = await route()
    const list = await generateMetadata(params())
    expect(list.title).toBe('Newsletter')
    expect(list.robots).toEqual({ index: false, follow: true })
  })
})

describe('the tab title, the sitemap and the footer (R7 to R9)', () => {
  it('the list has its title in both languages', () => {
    expect(titleOf('/newsletter', PT, 'SA')).toBe('Newsletter · SA')
    expect(titleOf('/newsletter/', EN, 'SA')).toBe('Newsletter · SA')
  })

  it('an issue gives its own title for its route; before it does, the title of the HTML stays', () => {
    // null: the tab keeps the title that came in the HTML.
    expect(titleOf('/newsletter/2026-W50', PT, 'SA')).toBeNull()
    expect(titleOf('/newsletter/2026-W50', PT, 'SA', null)).toBeNull()
    const own = { route: '/newsletter/2026-W50', pt: 'Selos da semana', en: 'Seals of the week' }
    expect(titleOf('/newsletter/2026-W50', PT, 'SA', own)).toBe('Selos da semana · SA')
    expect(titleOf('/newsletter/2026-W50/', EN, 'SA', own)).toBe('Seals of the week · SA')
    expect(titleOf('/newsletter/2026-W49', EN, 'SA', { route: '/newsletter/2026-W49', pt: 'Só em português', en: '' })).toBe('Só em português · SA')
    // The title of another route is not used: the page that gave it is gone.
    expect(titleOf('/newsletter/2026-W49', PT, 'SA', own)).toBeNull()
    expect(titleOf('/explore', PT, 'SA', own)).toBe('Explorar · SA')
    expect(titleOf('/', PT, 'SA', own)).toBe('SA')
  })

  it('the issue page gives its title while it is on the screen, and takes it back when it leaves', () => {
    expect(ownTitle()).toBeNull()
    const page = show(<NewsletterIssuePage issue={W50} />)
    expect(ownTitle()).toEqual({ route: '/newsletter/2026-W50', pt: 'Selos da semana', en: 'Seals of the week' })
    page.unmount()
    expect(ownTitle()).toBeNull()
  })

  it('the tab: the title of the HTML stays until the issue gives its own, which then follows the language', async () => {
    // usePathname answers /newsletter/2026-W50 in this file.
    document.title = 'Do HTML'
    const alone = show(<PageTitle />)
    expect(document.title).toBe('Do HTML')
    alone.unmount()
    const both = show(
      <>
        <PageTitle />
        <NewsletterIssuePage issue={W50} />
      </>,
    )
    expect(document.title).toBe('Selos da semana · SA')
    // The issue leaves and the next page brings its title: the tab is not put back to the issue's.
    both.rerender(
      <Providers config={config}>
        <PageTitle />
      </Providers>,
    )
    document.title = 'Da próxima página'
    await new Promise((done) => setTimeout(done, 0))
    expect(document.title).toBe('Da próxima página')
    both.unmount()
    english()
    show(
      <>
        <PageTitle />
        <NewsletterIssuePage issue={W50} />
      </>,
    )
    expect(document.title).toBe('Seals of the week · SA')
  })

  it('a page that leaves late does not take back the title the next page gave', () => {
    const a = { route: '/newsletter/2026-W50', pt: 'A', en: '' }
    const b = { route: '/newsletter/2026-W49', pt: 'B', en: '' }
    const heard = vi.fn()
    const stop = subscribeOwnTitle(heard)
    setOwnTitle(a)
    setOwnTitle(b)
    clearOwnTitle(a.route)
    expect(ownTitle()).toEqual(b)
    expect(heard).toHaveBeenCalledTimes(2)
    clearOwnTitle(b.route)
    expect(ownTitle()).toBeNull()
    expect(heard).toHaveBeenCalledTimes(3)
    stop()
    setOwnTitle(a)
    expect(heard).toHaveBeenCalledTimes(3)
  })

  it('the sitemap has /newsletter and one address per issue, each with its alternates, only when there is an issue', () => {
    expect(sitemapXml(SITE, '2026-12-10')).not.toContain('/newsletter')
    expect(sitemapXml(SITE, '2026-12-10', [])).not.toContain('/newsletter')
    const sm = sitemapXml(SITE, '2026-12-10', ['2026-W51', '2026-W50'])
    expect(sm.match(/<loc>[^<]*\/newsletter[^<]*<\/loc>/g)).toEqual([`<loc>${SITE}/newsletter</loc>`, `<loc>${SITE}/pt/newsletter</loc>`, `<loc>${SITE}/newsletter/2026-W51</loc>`, `<loc>${SITE}/pt/newsletter/2026-W51</loc>`, `<loc>${SITE}/newsletter/2026-W50</loc>`, `<loc>${SITE}/pt/newsletter/2026-W50</loc>`])
    expect(sm).toContain(`<loc>${SITE}/newsletter</loc><lastmod>2026-12-10</lastmod>\n    <xhtml:link rel="alternate" hreflang="pt-BR" href="${SITE}/pt/newsletter"/>`)
    expect(sm).toContain(`hreflang="en" href="${SITE}/newsletter/2026-W50"`)
    expect(sm).toContain(`hreflang="x-default" href="${SITE}/newsletter/2026-W51"`)
  })

  it('the sitemap route and the layout take the issues from the data: with one, the addresses and the footer link; with none, neither', async () => {
    const { GET } = await import('@/app/sitemap.xml/route')
    const { default: Layout } = await import('@/app/(site)/layout')
    const page = () => renderToStaticMarkup(<Layout>x</Layout>)
    expect(await GET().text()).not.toContain('/newsletter')
    expect(page()).not.toContain('href="/newsletter"')
    data.issues = ISSUES
    const sm = await GET().text()
    expect(sm.match(/<loc>[^<]*\/newsletter[^<]*<\/loc>/g)).toEqual(['', '/2026-W51', '/2026-W50', '/2026-W49'].flatMap((w) => [`<loc>${SITE}/newsletter${w}</loc>`, `<loc>${SITE}/pt/newsletter${w}</loc>`]))
    expect(page()).toContain('href="/newsletter"')
    // The feed is a file, not a page: it never goes into the sitemap (R12).
    expect(sm).not.toContain('newsletter.xml')
  })

  it('the head names the newsletter feed only when there is a published issue (R12)', async () => {
    const { default: Layout } = await import('@/app/(site)/layout')
    const head = () => /<head>([\s\S]*?)<\/head>/.exec(renderToStaticMarkup(<Layout>x</Layout>))?.[1] ?? ''
    expect(head()).toContain('href="/feed.xml"')
    expect(head()).not.toContain('newsletter.xml')
    data.issues = ISSUES
    expect(head()).toContain('<link rel="alternate" type="application/rss+xml" title="SA · Newsletter" href="/newsletter.xml"/>')
    expect(head()).toContain('href="/feed.xml"')
  })

  it('the footer links to the newsletter only when there is a published issue, and the header has no link', () => {
    const without = show(<Footer />)
    expect(screen.queryByRole('link', { name: 'Newsletter' })).toBeNull()
    without.unmount()
    show(<Footer newsletter />)
    expect(screen.getByRole('link', { name: 'Newsletter' }).getAttribute('href')).toBe('/newsletter')
    expect(ROUTES.map((r) => r.href)).not.toContain('/newsletter')
  })
})
