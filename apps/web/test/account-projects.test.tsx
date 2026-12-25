// The account page's section for authors, "Seus projetos e packs" (docs/specs/site/account-page.md R15 to R21): the
// GitHub username kept only in this browser, the items by claim and by repository owner, the community packs by author,
// the public numbers from the catalog, the Traffic guide, no request, and links that send GitHub the site's address.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEYS } from '@specialist-agent/core/storage-keys'
import { CATALOG, ITEMS, type Item } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { changeState } from '@/lib/state'
import { TEXTS } from '@/lib/i18n/texts'
import { AccountPage } from '@/features/account/AccountPage'
import { AuthorSection } from '@/features/account/AuthorSection'
import type { CommunityPack } from '@/features/community/data'
import { EN, PT, Providers } from './support'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src')
const off = buildPublicConfig({})
const KEY = STORAGE_KEYS.githubLogin

// Real catalog items with the author fields of the test: the names, ids and routes stay real.
const [A, B, C, D, E, F] = ITEMS
const gh = (x: Partial<Item['gh']>): Item['gh'] => ({ stars: 0, contributors: 0, funding: false, license: null, push: null, created: null, archived: false, ...x })
const FAKE: Item[] = [
  { ...A!, repo: 'ana-dev/alpha', claim: { login: 'Ana-Dev', since: '2026-11-01', reviewedAt: '2026-11-20' }, gh: gh({ stars: 1234, contributors: 1, license: 'MIT', push: '2026-11-09', archived: true }), trending: -3 },
  { ...B!, repo: 'some-org/beta', claim: { login: 'ana-dev', since: '2026-11-02' }, gh: { ...gh({}), stars: null as unknown as number, contributors: undefined as unknown as number }, trending: undefined },
  { ...C!, repo: 'ANA-DEV/gamma', claim: undefined, gh: gh({ stars: 7, contributors: 2 }), trending: 12 },
  { ...D!, repo: 'ana-dev/delta', claim: { login: 'bruno', since: '2026-11-03' } },
  { ...E!, repo: 'bruno/epsilon', claim: undefined },
  { ...F!, repo: 'carla/zeta', claim: undefined },
]
const PACKS: CommunityPack[] = [
  { number: 9, title: 'Pack da Ana', author: { login: 'ANA-dev', avatar: '' }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/9', createdAt: '2026-11-15', items: [A!.id, C!.id] },
  { number: 8, title: 'Pack do Bruno', author: { login: 'bruno', avatar: '' }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/8', createdAt: '2026-11-10', items: [E!.id] },
]

const section = () => screen.getByRole('region', { name: 'Seus projetos e packs' })
const field = () => screen.getByLabelText('Seu usuário no GitHub') as HTMLInputElement
function type(login: string) {
  fireEvent.change(field(), { target: { value: login } })
  fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }))
}
const author = (cfg = off) => render(<Providers config={cfg}><AuthorSection items={FAKE} packs={PACKS} /></Providers>)
/** The list right after a heading of the section. */
const listUnder = (heading: string) => screen.getByRole('heading', { level: 3, name: heading }).parentElement!

afterEach(() => vi.unstubAllGlobals())

describe('the GitHub username (R15)', () => {
  it('shows in every state of the page, even with the account off, and asks nothing until a username is typed', () => {
    render(<Providers config={off}><AccountPage /></Providers>)
    expect(screen.getByText('A conta está desligada neste site.')).toBeTruthy()
    expect(section()).toBeTruthy()
    expect(field().value).toBe('')
    expect(screen.queryByRole('heading', { level: 3, name: 'Seus projetos' })).toBeNull()
    expect(within(section()).getByText(/não confere se a conta é sua/)).toBeTruthy()
    expect(within(section()).getByText(/O usuário fica só neste navegador: não vai para o seu Drive nem para nós/)).toBeTruthy()
  })

  it('an invalid username is refused and not stored; a valid one, with @ and spaces, is stored only under its key; Esquecer removes it', () => {
    author()
    type('ana dev')
    expect(screen.getByRole('alert').textContent).toBe(PT.t('account.au.invalid'))
    expect(field().getAttribute('aria-invalid')).toBe('true')
    expect(localStorage.getItem(KEY)).toBeNull()
    type('  @Ana-Dev ')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(localStorage.getItem(KEY)).toBe('"Ana-Dev"')
    expect(field().value).toBe('Ana-Dev')
    // only its own key: nothing goes into the site state or the Drive profile
    expect(Object.keys(localStorage)).toEqual([KEY])
    fireEvent.click(screen.getByRole('button', { name: 'Esquecer' }))
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(field().value).toBe('')
  })

  it('a stored username shows its lists when the page opens; a broken stored value is ignored', () => {
    localStorage.setItem(KEY, '"ana-dev"')
    const first = author()
    expect(field().value).toBe('ana-dev')
    expect(screen.getByRole('heading', { level: 3, name: 'Seus projetos' })).toBeTruthy()
    first.unmount()
    // not JSON: read as no username, and the page still opens
    localStorage.setItem(KEY, 'ana-dev')
    author()
    expect(field().value).toBe('')
    expect(screen.queryByRole('heading', { level: 3, name: 'Seus projetos' })).toBeNull()
  })

  it('a stored value that is not a GitHub login counts as none', () => {
    localStorage.setItem(KEY, '"-bad login"')
    author()
    expect(field().value).toBe('')
    expect(screen.queryByRole('heading', { level: 3, name: 'Seus projetos' })).toBeNull()
  })
})

describe('the projects and packs (R16 to R18)', () => {
  it('Seus projetos: the items claimed by the login, ignoring case, with "O autor revisou" only when reviewed', () => {
    author()
    type('ana-dev')
    const mine = within(listUnder('Seus projetos'))
    const links = mine.getAllByRole('link').filter((a) => a.getAttribute('href')!.startsWith('/items/'))
    expect(links.map((a) => a.getAttribute('href'))).toEqual([`/items/${A!.id}`, `/items/${B!.id}`])
    expect(mine.getAllByText('O autor revisou')).toHaveLength(1)
    // claimed by another login: in neither list
    expect(screen.queryByRole('link', { name: PT.name(D!) })).toBeNull()
  })

  it('no claim for the login: the empty text pointing to the empty claim form, and no list of unclaimed items when there is none', () => {
    author()
    type('nobody-here')
    expect(screen.getByText(/^Nenhum item do catálogo tem pedido de autoria aprovado para @nobody-here\./)).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'No seu GitHub, sem pedido de autoria' })).toBeNull()
    const form = within(listUnder('Seus projetos')).getByRole('link', { name: 'Pedir a autoria de um item no GitHub' })
    const url = new URL(form.getAttribute('href')!)
    expect(`${url.origin}${url.pathname}`).toBe('https://github.com/Howlks/specialist-gerenciador/issues/new')
    expect(url.searchParams.get('template')).toBe('claim.yml')
    expect(url.searchParams.get('title')).toBe('Claim · Autoria: ')
    expect(url.searchParams.has('item')).toBe(false)
    expect(form.getAttribute('target')).toBe('_blank')
    expect(form.getAttribute('rel')).toBe('noopener')
    expect(screen.getByText('Nenhum pack da comunidade aberto por @nobody-here foi aprovado ainda.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enviar meu pack' })).toBeTruthy()
  })

  it('no claim but items in the owner\'s repositories: the empty text points to Reivindicar in the list below', () => {
    author()
    type('carla')
    const mine = within(listUnder('Seus projetos'))
    expect(mine.getByText('Nenhum item do catálogo tem pedido de autoria aprovado para @carla. Para pedir a autoria de um item seu, use “Reivindicar” na lista abaixo.')).toBeTruthy()
    expect(mine.queryByRole('link', { name: 'Pedir a autoria de um item no GitHub' })).toBeNull()
    expect(within(listUnder('No seu GitHub, sem pedido de autoria')).getByRole('link', { name: `Reivindicar: ${PT.name(F!)}` })).toBeTruthy()
  })

  it('No seu GitHub, sem pedido de autoria: the owner\'s unclaimed items, each with Reivindicar filled with its /items/<id> address', () => {
    author(buildPublicConfig({ brand: { url: 'https://example.org/' } }))
    type('ana-dev')
    const list = within(listUnder('No seu GitHub, sem pedido de autoria'))
    expect(list.getByRole('link', { name: PT.name(C!) }).getAttribute('href')).toBe(`/items/${C!.id}`)
    const claim = list.getByRole('link', { name: `Reivindicar: ${PT.name(C!)}` })
    const url = new URL(claim.getAttribute('href')!)
    expect(`${url.origin}${url.pathname}`).toBe('https://github.com/Howlks/specialist-gerenciador/issues/new')
    expect(url.searchParams.get('template')).toBe('claim.yml')
    expect(url.searchParams.get('item')).toBe(`https://example.org/items/${C!.id}`)
    expect(claim.getAttribute('target')).toBe('_blank')
    expect(claim.getAttribute('rel')).toBe('noopener')
    expect(list.getAllByRole('link', { name: /^Reivindicar/ })).toHaveLength(1)
  })

  it('without brand.url the claim link uses the public site address', () => {
    author()
    type('ana-dev')
    const claim = screen.getByRole('link', { name: `Reivindicar: ${PT.name(C!)}` })
    expect(new URL(claim.getAttribute('href')!).searchParams.get('item')).toBe(`https://specialistagent.com.br/items/${C!.id}`)
  })

  it('Seus packs: the approved community packs the login opened, ignoring case, with items, date and issue link', () => {
    author()
    type('ana-dev')
    const packs = within(listUnder('Seus packs'))
    expect(packs.getByText('Pack da Ana')).toBeTruthy()
    expect(packs.queryByText('Pack do Bruno')).toBeNull()
    expect(packs.getByText(PT.data('2026-11-15'))).toBeTruthy()
    expect(packs.getByRole('link', { name: PT.name(A!) }).getAttribute('href')).toBe(`/items/${A!.id}`)
    expect(packs.getByRole('link', { name: PT.name(C!) }).getAttribute('href')).toBe(`/items/${C!.id}`)
    expect(packs.getByRole('link', { name: 'Ver no GitHub' }).getAttribute('href')).toBe('https://github.com/Howlks/specialist-gerenciador/issues/9')
    expect(packs.getByRole('button', { name: 'Enviar meu pack' })).toBeTruthy()
  })

  it('the real catalog: an owner with catalog repositories sees them as unclaimed', () => {
    const owner = ITEMS.find((m) => !m.claim)!.repo.split('/')[0]!
    localStorage.setItem(KEY, JSON.stringify(owner.toUpperCase()))
    render(<Providers config={off}><AccountPage /></Providers>)
    const list = within(listUnder('No seu GitHub, sem pedido de autoria'))
    const expected = ITEMS.filter((m) => !m.claim && m.repo.split('/')[0]!.toLowerCase() === owner.toLowerCase())
    expect(list.getAllByRole('link', { name: /^Reivindicar: / })).toHaveLength(expected.length)
  })
})

describe('the public numbers (R19)', () => {
  it('stars, the weekly gain with its sign, contributors, last push, license and archived, from the catalog fields', () => {
    author()
    type('ana-dev')
    const mine = within(listUnder('Seus projetos'))
    expect(mine.getByText(`1.234 estrelas · -3 na última medição semanal · 1 contribuidor · último push em ${PT.data('2026-11-09')} · licença MIT · arquivado`)).toBeTruthy()
    const unclaimed = within(listUnder('No seu GitHub, sem pedido de autoria'))
    expect(unclaimed.getByText('7 estrelas · +12 na última medição semanal · 2 contribuidores')).toBeTruthy()
  })

  it('a missing number is hidden, never shown as 0; the catalog date is said', () => {
    author()
    type('ana-dev')
    const item = within(listUnder('Seus projetos')).getByRole('link', { name: PT.name(B!) }).closest('li')!
    expect(item.textContent).not.toMatch(/estrela|contribuidor|push|licença|medição/)
    // "this section": the header's star link on the same page asks api.github.com (github-stars.md R3)
    expect(screen.getByText(new RegExp(`Números do catálogo de ${PT.data(CATALOG.updatedAt)}\\. Esta seção não consulta o GitHub e não mede nada\\.`))).toBeTruthy()
  })

  it('no text says that a star or a visit came from the site', () => {
    for (const [key, [pt, en]] of Object.entries(TEXTS)) {
      if (!key.startsWith('account.au.')) continue
      expect(pt).not.toMatch(/estrelas? (vieram|veio) d[oa] site|graças ao site/i)
      expect(en).not.toMatch(/stars? (came|come) from the site|thanks to the site/i)
    }
  })
})

describe('visits from the site: the Traffic guide (R20)', () => {
  it('each project links to its Traffic page; the guide says where, who sees it, the 14 days and top 10, and that we count nothing', () => {
    author(buildPublicConfig({ brand: { url: 'https://example.org' } }))
    type('ana-dev')
    const traffic = screen.getByRole('link', { name: 'Ver o Traffic no GitHub: ana-dev/alpha' })
    expect(traffic.getAttribute('href')).toBe('https://github.com/ana-dev/alpha/graphs/traffic')
    expect(traffic.getAttribute('target')).toBe('_blank')
    expect(screen.getAllByRole('link', { name: /^Ver o Traffic no GitHub: / })).toHaveLength(3)
    const guide = within(listUnder('Visitas vindas do site'))
    expect(guide.getByText('No GitHub, em Insights > Traffic, a lista “Referring sites” mostra example.org quando as visitas vieram dos nossos links.')).toBeTruthy()
    expect(guide.getByText('Só quem tem acesso de escrita ao repositório vê essa página.')).toBeTruthy()
    expect(guide.getByText('Ela cobre os últimos 14 dias e as 10 maiores origens.')).toBeTruthy()
    expect(guide.getByText(/Quem conta essas visitas é o GitHub; nós não contamos nada\./)).toBeTruthy()
  })
})

describe('no request and the referrer (R19, R21)', () => {
  it('the page sends no request, beacon or cookie, with or without a username', () => {
    const f = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', f)
    const beacon = vi.fn(() => true)
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true })
    const xhr = vi.spyOn(XMLHttpRequest.prototype, 'open')
    try {
      localStorage.setItem(KEY, '"ana-dev"')
      render(<Providers config={off}><AccountPage /></Providers>)
      type('anthropics')
      expect(screen.getByRole('heading', { level: 3, name: 'No seu GitHub, sem pedido de autoria' })).toBeTruthy()
      expect(f).not.toHaveBeenCalled()
      expect(beacon).not.toHaveBeenCalled()
      expect(xhr).not.toHaveBeenCalled()
      expect(document.cookie).toBe('')
    } finally {
      xhr.mockRestore()
      Reflect.deleteProperty(navigator, 'sendBeacon')
    }
  })

  it('every github.com link of the section opens in a new tab with noopener and never noreferrer', () => {
    author()
    type('ana-dev')
    const links = [...section().querySelectorAll<HTMLAnchorElement>('a[href^="https://github.com/"]')]
    expect(links.length).toBeGreaterThan(5)
    for (const a of links) {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toBe('noopener')
      expect(a.hasAttribute('referrerpolicy')).toBe(false)
    }
  })

  it('the links to repositories elsewhere (item header, setup, the star link) never use noreferrer, and no layout hides the referrer', () => {
    const files = ['features/drawer/ItemDrawer.tsx', 'features/setup/SetupGroups.tsx', 'features/layout/GitHubStars.tsx', 'features/account/AuthorSection.tsx', 'features/layout/SiteRoot.tsx']
    for (const f of files) expect(readFileSync(join(SRC, f), 'utf8'), f).not.toMatch(/noreferrer|no-referrer/)
    const layouts = readdirSync(join(SRC, 'app'), { recursive: true, encoding: 'utf8' }).filter((f) => /(^|[\\/])layout\.tsx$/.test(f))
    expect(layouts).toContain(join('(site)', 'layout.tsx'))
    for (const f of layouts) expect(readFileSync(join(SRC, 'app', f), 'utf8'), f).not.toMatch(/referrer/i)
  })
})

describe('both languages (R14, R15)', () => {
  it('the section in English, and every new text without seguro, segura, safe or secure', () => {
    // the language is read when the page opens
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    author()
    expect(screen.getByRole('region', { name: 'Your projects and packs' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Your GitHub username'), { target: { value: 'ana-dev' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show' }))
    expect(screen.getByRole('heading', { level: 3, name: 'Your projects' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'On your GitHub, with no claim' })).toBeTruthy()
    expect(screen.getByText(`1,234 stars · -3 in the last weekly run · 1 contributor · last push on ${EN.data('2026-11-09')} · license MIT · archived`)).toBeTruthy()
    expect(screen.getByRole('link', { name: `Claim: ${EN.name(C!)}` })).toBeTruthy()
    for (const [key, [pt, en]] of Object.entries(TEXTS)) {
      if (!key.startsWith('account.au.')) continue
      expect(pt, key).not.toMatch(/segur[oa]/i)
      expect(en, key).not.toMatch(/\b(safe|secure)\b/i)
      expect(pt, key).not.toBe(en)
    }
  })
})
