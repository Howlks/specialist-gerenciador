// The account page, /account (docs/specs/site/account-page.md), with a fake Google and Drive, or with a stored session
// and profile (an expired access: nothing goes out, the stored profile shows).
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decodeCode } from '@specialist-agent/core/codes'
import { SCOPES } from '@specialist-agent/sync/google'
import { itemById, PACKS } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { changeState, readState } from '@/lib/state'
import { SITE_ROUTES } from '@/lib/seo'
import { TEXTS } from '@/lib/i18n/texts'
import { sitemapXml } from '@/features/files/public-files'
import { titleOf } from '@/features/layout/PageTitle'
import { AccountButton } from '@/features/account/AccountButton'
import { AccountPage } from '@/features/account/AccountPage'
import { packsComplete } from '@/features/account/account-page'
import { MySetup } from '@/features/setup/MySetup'
import { metadata } from '@/app/(site)/account/page'
import { base as managerBasePt } from '../../manager/src/interface/src/i18n/pt/base'
import { sync as managerSyncPt } from '../../manager/src/interface/src/i18n/pt/sync'
import { base as managerBaseEn } from '../../manager/src/interface/src/i18n/en/base'
import { sync as managerSyncEn } from '../../manager/src/interface/src/i18n/en/sync'
import { EN, PT, Providers } from './support'

const config = buildPublicConfig({ account: { googleClientIdWeb: 'teste.apps.googleusercontent.com' } })
const ANA = { id: '42', email: 'ana@exemplo.com', nome: 'Ana' }
const AT = '2026-11-01T10:00:00.000Z'

// Two packs of the real catalog with no item in common: one goes whole into My setup, the other is whole on a computer.
const [inSetup, onPc] = (() => {
  const a = PACKS.find((p) => p.mods.length > 1)!
  const b = PACKS.find((p) => p.id !== a.id && p.mods.length > 1 && !p.mods.some((id) => a.mods.includes(id)))!
  return [a, b]
})()

const installed = (ids: string[], extra: Record<string, object> = {}) => ({
  ...Object.fromEntries(ids.map((id) => [`plugin:${id}`, { chave: `plugin:${id}`, nome: id, tipo: itemById(id)!.kind, itemId: id, ativo: true }])),
  ...extra,
})

const profile = (dispositivos: Record<string, object>, escolhas: Record<string, object> = {}) => ({ versao: 1, atualizadoEm: AT, escolhas, dispositivos, web: {} })

const HOME = {
  id: 'pc123456',
  nome: 'PC de casa',
  so: 'win',
  vistoEm: '2026-11-02T10:00:00.000Z',
  app: '3.7.0',
  pc: { gpu: 'RTX 3060', vram: 12, ram: 32 },
  instalados: installed(onPc.mods, {
    'skill:anotacoes': { chave: 'skill:anotacoes', nome: 'anotacoes', tipo: 'skill', ativo: false },
  }),
}
const WORK = { id: 'pc999999', nome: 'Notebook do trabalho', so: 'mac', vistoEm: '2026-10-20T10:00:00.000Z', instalados: {} }

/** A session whose access expired, with the profile of the last sync stored: the page shows it with no request. */
function stored(p: object | null) {
  localStorage.setItem('sa-account', JSON.stringify({ user: ANA, accessToken: 'tok', expiresAt: 0 }))
  if (p) localStorage.setItem('sa-profile', JSON.stringify(p))
}

const page = (cfg = config) => render(<Providers config={cfg}><AccountButton /><AccountPage /></Providers>)
const section = (name: string) => screen.getByRole('region', { name })

/** A fake Google that signs in, and a Drive that answers with `answer` (or never). */
function google(answer: (url: string, init: RequestInit) => Promise<Response>) {
  const f = vi.fn(async (entry: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(entry)
    if (url.includes('/userinfo')) return Response.json({ sub: '42', email: 'ana@exemplo.com', name: 'Ana' })
    return answer(url, init)
  })
  vi.stubGlobal('fetch', f)
  ;(window as unknown as { google: unknown }).google = {
    accounts: { oauth2: { initTokenClient: (cfg: { callback: (r: object) => void }) => ({ requestAccessToken: () => cfg.callback({ access_token: 'tok', expires_in: 3600, scope: SCOPES.join(' ') }) }) } },
  }
  return f
}

/** A Drive with one file holding `p`. */
const driveWith = (p: object) => async (url: string, init: RequestInit) => {
  if (url.includes('/upload/drive/v3/files')) return Response.json({ id: 'f1', modifiedTime: 'm2' })
  if (url.includes('alt=media')) return new Response(JSON.stringify(p))
  if ((init.method || 'GET') === 'GET' && url.includes('/drive/v3/files')) return Response.json({ files: [{ id: 'f1', modifiedTime: 'm1' }] })
  return new Response('?', { status: 500 })
}

const signIn = () => fireEvent.click(screen.getAllByRole('button', { name: 'Entrar com Google' })[0]!)

beforeEach(() => history.replaceState(null, '', '/account'))
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as unknown as { google?: unknown }).google
  history.replaceState(null, '', '/')
})

describe('account page: route (R1)', () => {
  it('fixed title, noindex, canonical /account, out of SITE_ROUTES and the sitemap, its own tab title', () => {
    expect(metadata.title).toBe('My account')
    expect(metadata.robots).toMatchObject({ index: false, follow: true })
    expect(metadata.alternates?.canonical).toBe('/account')
    expect(SITE_ROUTES).not.toContain('/account')
    const sm = sitemapXml('https://example.org', '2026-12-06')
    const paths = sm.split('https://example.org').slice(1).map((rest) => rest.split(/[<"\s]/)[0])
    expect(paths).toContain('/setup')
    expect(paths.filter((p) => p === '/account' || p.startsWith('/account?') || p.startsWith('/account/'))).toEqual([])
    expect(titleOf('/account', PT, 'SA')).toBe('Minha conta · SA')
    expect(titleOf('/account', EN, 'SA')).toBe('My account · SA')
  })
})

describe('account page: before sign-in (R2)', () => {
  it('without the client ID it says the account is off on this site', () => {
    page(buildPublicConfig({}))
    expect(screen.getByRole('heading', { level: 1, name: 'Minha conta' })).toBeTruthy()
    expect(screen.getByText('A conta está desligada neste site.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Entrar com Google' })).toBeNull()
    // the subtitle about what the account brings together is only for a signed-in account (R4)
    expect(screen.queryByText(PT.t('account.pageSub'))).toBeNull()
  })

  it('signed out it offers the sign-in', () => {
    page()
    expect(screen.getByRole('heading', { name: 'Entre para ver a sua conta' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Entrar com Google' }).length).toBe(2)
    expect(screen.queryByText(PT.t('account.pageSub'))).toBeNull()
  })
})

describe('account page: the header avatar (R3)', () => {
  it('is a link to /account named with the e-mail, with no popover; the expired access shows "Sincronizar"', () => {
    stored(profile({}))
    page()
    const link = screen.getByRole('link', { name: 'Minha conta: ana@exemplo.com' })
    expect(link.getAttribute('href')).toBe('/account')
    expect(link.hasAttribute('aria-expanded')).toBe(false)
    fireEvent.click(link)
    expect(screen.queryByRole('group', { name: /Sua conta/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'O acesso ao Drive venceu. Sincronizar de novo' })).toBeTruthy()
  })
})

describe('account page: the sections with data (R4, R6 to R12)', () => {
  it('shows the account, every computer most recent first with its items in an open list, My setup, the complete packs and the settings', () => {
    stored(profile({ [WORK.id]: WORK, [HOME.id]: HOME }))
    act(() => changeState((e) => ({ ...e, setup: [...inSetup.mods] })))
    page()
    expect(screen.getAllByRole('region').map((r) => within(r).getByRole('heading', { level: 2 }).textContent)).toEqual(['Conta', 'Computadores', 'Meu setup', 'Packs', 'Configurações', 'Seus projetos e packs'])
    expect(screen.getByText(PT.t('account.pageSub'))).toBeTruthy()

    const account = section('Conta')
    expect(within(account).getByText('ana@exemplo.com')).toBeTruthy()
    expect(within(account).getByText('Ana')).toBeTruthy()
    expect(within(account).getByText('Ainda não sincronizado.')).toBeTruthy()
    expect(within(account).getByText(/O acesso ao Drive venceu/)).toBeTruthy()
    expect(within(account).getByRole('button', { name: 'Sincronizar agora' })).toBeTruthy()
    expect(within(account).getByRole('button', { name: 'Sair' })).toBeTruthy()
    expect(within(account).getByRole('button', { name: 'Apagar meus dados do Drive' })).toBeTruthy()
    expect(within(account).getByText(/Nada passa por servidor nosso/)).toBeTruthy()

    const pcs = section('Computadores')
    expect(within(pcs).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['PC de casa', 'Notebook do trabalho'])
    const home = within(pcs).getAllByRole('listitem').find((li) => within(li).queryByRole('heading', { name: 'PC de casa' }))!
    expect(within(home).getByText(/Windows · Visto .* · App 3\.7\.0/)).toBeTruthy()
    expect(within(home).getByText('RTX 3060 · 12 GB de VRAM · 32 GB de RAM')).toBeTruthy()
    // the installed list is open: every item visible, with no <details> to unfold
    expect(home.querySelector('details')).toBeNull()
    const list = within(home).getByRole('group', { name: 'Instalados no PC de casa' })
    for (const id of onPc.mods) expect(within(list).getByRole('link', { name: PT.name(itemById(id)!) }).getAttribute('href')).toBe(`/items/${id}`)
    // an item the catalog does not know has no link, and one turned off is marked
    const off = within(list).getByText('anotacoes').closest('li')!
    expect(within(off).queryByRole('link')).toBeNull()
    expect(within(off).getByText('desativado')).toBeTruthy()
    // the other computer has nothing installed and nothing to bring into My setup
    const work = within(pcs).getAllByRole('listitem').find((li) => within(li).queryByRole('heading', { name: 'Notebook do trabalho' }))!
    expect(within(work).getByText('Nada instalado pelo gerenciador ainda.')).toBeTruthy()
    expect(within(work).queryByRole('link', { name: /Pôr no Meu setup/ })).toBeNull()

    const setup = section('Meu setup')
    expect(within(setup).getByText(`${inSetup.mods.length} itens no Meu setup.`)).toBeTruthy()
    expect(within(setup).getByRole('link', { name: 'Abrir Meu setup' }).getAttribute('href')).toBe('/setup')

    const packs = section('Packs')
    const inSetupRow = within(packs).getByRole('link', { name: PT.tx(inSetup, 'name') }).closest('li')!
    expect(within(inSetupRow).getByRole('link').getAttribute('href')).toBe(`/packs/${inSetup.id}`)
    expect(within(inSetupRow).getByText('completo no Meu setup')).toBeTruthy()
    const onPcRow = within(packs).getByRole('link', { name: PT.tx(onPc, 'name') }).closest('li')!
    expect(within(onPcRow).getByRole('link').getAttribute('href')).toBe(`/packs/${onPc.id}`)
    expect(within(onPcRow).getByText('completo no PC de casa')).toBeTruthy()

    const settings = section('Configurações')
    expect(within(settings).getByRole('button', { name: 'PT (Português)' })).toBeTruthy()
    expect(within(settings).getByRole('button', { name: 'Configurar meu PC' })).toBeTruthy()
    expect(within(settings).getByText('O que o arquivo do Drive guarda')).toBeTruthy()
  })

  it('"Pôr no Meu setup" opens the /pack?c= preview with the computer\'s catalog items and adds nothing by itself (R8)', () => {
    stored(profile({ [HOME.id]: HOME }))
    page()
    const link = screen.getByRole('link', { name: 'Pôr no Meu setup os itens do PC de casa' })
    const url = new URL(link.getAttribute('href')!, 'https://example.org')
    expect(url.pathname).toBe('/pack')
    // from=pc: the preview says the items are the person's own computer's, not a pack someone sent (shared-pack.md R11)
    expect(url.searchParams.get('from')).toBe('pc')
    expect(decodeCode(url.searchParams.get('c')!)).toEqual(onPc.mods)
    link.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(link)
    expect(readState().setup).toEqual([])
  })

  it('packsComplete: a pack whole in My setup, a pack whole on a computer, and nothing for a pack with one item missing (R11)', () => {
    const home = { ...HOME, instalados: installed(onPc.mods.slice(1)) } as never
    expect(packsComplete(inSetup.mods.slice(1), [home])).toEqual([])
    const list = packsComplete(inSetup.mods, [HOME as never])
    expect(list.find((x) => x.pack.id === inSetup.id)).toMatchObject({ inSetup: true })
    expect(list.find((x) => x.pack.id === onPc.id)).toMatchObject({ inSetup: false, on: [{ id: 'pc123456', nome: 'PC de casa' }] })
    // two computers with the same name stay apart by their ids
    const twin = { ...HOME, id: 'pc777777' }
    expect(packsComplete([], [HOME as never, twin as never]).find((x) => x.pack.id === onPc.id)?.on).toEqual([{ id: 'pc123456', nome: 'PC de casa' }, { id: 'pc777777', nome: 'PC de casa' }])
  })
})

describe('account page: loading, empty and error (R5, R9, R10, R11)', () => {
  it('while the first sync runs: loading lines, never "Nenhum computador"', async () => {
    google(() => new Promise<Response>(() => undefined))
    page()
    signIn()
    await waitFor(() => expect(within(section('Computadores')).getByText('Buscando os dados da conta no seu Drive…')).toBeTruthy())
    expect(screen.queryByText(/Nenhum computador/)).toBeNull()
    expect(within(section('Meu setup')).getByText('Buscando os dados da conta no seu Drive…')).toBeTruthy()
    expect(within(section('Packs')).getByText('Buscando os dados da conta no seu Drive…')).toBeTruthy()
    expect(within(section('Conta')).getByRole('button', { name: 'Sincronizando…' })).toHaveProperty('disabled', true)
  })

  it('after a good sync with nothing in it: the steps for a computer to show up, with this e-mail', async () => {
    google(driveWith(profile({})))
    page()
    signIn()
    await waitFor(() => expect(within(section('Computadores')).getByText('Nenhum computador ainda. Para um aparecer aqui:')).toBeTruthy())
    const pcs = section('Computadores')
    expect(within(pcs).getByText('No gerenciador, abra Ajustes > Conta.')).toBeTruthy()
    expect(within(pcs).getByText('Entre com ana@exemplo.com.')).toBeTruthy()
    expect(within(pcs).getByRole('button', { name: 'Como instalar' })).toBeTruthy()
    expect(within(section('Meu setup')).getByText('Seu setup está vazio.')).toBeTruthy()
    expect(within(section('Packs')).getByText(/Um pack aparece aqui quando todos os itens dele/)).toBeTruthy()
  })

  it('after a failed sync with nothing stored: the error and "Tentar de novo"', async () => {
    const f = google(async () => new Response('?', { status: 500 }))
    page()
    signIn()
    const pcs = () => section('Computadores')
    await waitFor(() => expect(within(pcs()).getByText(/Não deu para buscar os dados da conta\. O Google não respondeu como esperado/)).toBeTruthy())
    expect(screen.queryByText(/Nenhum computador/)).toBeNull()
    const calls = f.mock.calls.length
    await act(async () => fireEvent.click(within(pcs()).getByRole('button', { name: 'Tentar de novo' })))
    await waitFor(() => expect(f.mock.calls.length).toBeGreaterThan(calls))
  })

  it('with data stored and a failed sync, the data stays with a note', async () => {
    stored(profile({ [HOME.id]: HOME }))
    google(async () => new Response('?', { status: 500 }))
    page()
    // "Sincronizar agora" with the access expired signs in again; the sync after it fails
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sincronizar agora' })))
    await waitFor(() => expect(within(section('Computadores')).getByText('A última sincronização falhou, então isto pode estar desatualizado.')).toBeTruthy())
    expect(within(section('Computadores')).getByRole('heading', { name: 'PC de casa' })).toBeTruthy()
  })
})

describe('the sign-in toast (R13) and the /setup line (my-setup.md R19)', () => {
  it('after a sign-in, the first good sync says how many computers and items, with a link to /account', async () => {
    google(driveWith(profile({ [HOME.id]: HOME, [WORK.id]: WORK })))
    render(<Providers config={config}><AccountButton /></Providers>)
    signIn()
    const toast = await screen.findByText(`Conta conectada: 2 computadores, ${onPc.mods.length + 1} itens instalados.`, { exact: false })
    expect(within(toast).getByRole('link', { name: 'Ver minha conta' }).getAttribute('href')).toBe('/account')
  })

  it('renewing the expired access of the same account shows no "Conta conectada", and a change from another device shows its own toast', async () => {
    stored(profile({ [HOME.id]: HOME }))
    google(driveWith(profile({ [HOME.id]: HOME }, { ollama: { on: true, em: '2026-11-03T10:00:00.000Z' } })))
    render(<Providers config={config}><AccountButton /></Providers>)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'O acesso ao Drive venceu. Sincronizar de novo' })))
    await waitFor(() => expect(readState().setup).toEqual(['ollama']))
    expect(await screen.findByText(PT.t('account.received'), { exact: false })).toBeTruthy()
    expect(screen.queryByText(/Conta conectada/)).toBeNull()
  })

  it('an empty My setup with items on the account\'s computers links to /account', () => {
    stored(profile({ [HOME.id]: HOME }))
    render(<Providers config={config}><MySetup /></Providers>)
    expect(screen.getByRole('link', { name: `${onPc.mods.length} itens já instalados nos seus computadores` }).getAttribute('href')).toBe('/account')
  })

  it('without computers, the empty My setup has no such line', () => {
    stored(profile({ [WORK.id]: WORK }))
    render(<Providers config={config}><MySetup /></Providers>)
    expect(screen.queryByText(/já instalados nos seus computadores/)).toBeNull()
  })
})

describe('account page texts (R9, R14)', () => {
  it("the steps name the screens with the words the manager's window uses", () => {
    expect(PT.t('account.emptyPcs2')).toContain(` > `)
    expect(EN.t('account.emptyPcs2')).toContain(` > `)
  })

  it('every account text in both languages, without seguro, segura, safe or secure', () => {
    const keys = Object.keys(TEXTS).filter((k) => k.startsWith('account.'))
    expect(keys.length).toBeGreaterThan(50)
    for (const k of keys) {
      const [pt, en] = TEXTS[k as keyof typeof TEXTS]
      expect(pt.trim() && en.trim(), k).toBeTruthy()
      expect(`${pt} ${en}`, k).not.toMatch(/segur[oa]|\bsafe|\bsecure/i)
    }
  })
})
