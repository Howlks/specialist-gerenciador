// The profile showcase page and the SAP- paste (docs/specs/site/profile-showcase.md R10, R12 to R21).
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { decodeProfile, encodeProfile, encodeSetup, type SharedProfile } from '@specialist-agent/core/codes'
import { TAKEN_PROFILE_IDS, type SharedCommunityProfile } from '@specialist-agent/core/profile-showcase'
import { buildPublicConfig } from '@/lib/config'
import { itemById } from '@/lib/catalog'
import { changeState, readState } from '@/lib/state'
import { routeMetadata, SITE_ROUTES } from '@/lib/seo'
import { TEXTS } from '@/lib/i18n/texts'
import { profiles as PROFILE_TEXTS } from '@/lib/i18n/texts/profiles'
import { sitemapXml } from '@/features/files/public-files'
import { CommunityHub } from '@/features/community/CommunityHub'
import { FindBox } from '@/features/find-pack/FindBox'
import { ROUTES } from '@/features/layout/Header'
import { titleOf } from '@/features/layout/PageTitle'
import { ImportCode } from '@/features/packs/ImportCode'
import { Packs } from '@/features/packs/Packs'
import { CURATED_PROFILES, previewSeal, profileView } from '@/features/profiles/data'
import { costText, ProfilePreview } from '@/features/profiles/ProfilePreview'
import { ReceivedPack } from '@/features/packs/ReceivedPack'
import { Profiles } from '@/features/profiles/Profiles'
import { profileIdOf, wordsOf } from '@/features/profiles/profile-maker'
import { metadata } from '@/app/(site)/profiles/page'
import { EN, PT, Providers } from './support'

const router = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: router.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/profiles',
}))

const toast = () => screen.getByRole('status').textContent
const cards = () => screen.queryAllByRole('article')
const chip = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}\\s*\\d*$`) })

// No request leaves the page: a fetch that fails, checked at the end of every test (R12, R18).
const fetchSpy = vi.fn(() => Promise.reject(new Error('no network in tests')))
beforeEach(() => {
  vi.stubGlobal('fetch', fetchSpy)
})
afterEach(() => {
  expect(fetchSpy).not.toHaveBeenCalled()
  vi.unstubAllGlobals()
  fetchSpy.mockClear()
  router.push.mockReset()
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
  history.replaceState(null, '', '/')
})

const profile: SharedProfile = {
  version: 1,
  id: 'meu-video',
  name: 'Meu vídeo',
  note: 'Vídeos com Remotion e legendas.',
  keywords: ['video'],
  categories: ['video'],
  enabled: ['remotion-skills', 'claude-motion'],
  stashed: ['comfyui-mcp'],
}

describe('route, title and links (R10)', () => {
  it('the page has its title, canonical and alternates, and is in SITE_ROUTES and the sitemap', () => {
    expect(metadata.title).toBe('Profiles')
    expect(metadata.description).toMatch(/^Profiles by task for Claude Code/)
    expect(metadata.alternates?.canonical).toBe('/profiles')
    expect(metadata.title).toEqual(routeMetadata(buildPublicConfig({}).brand, '/profiles', 'Profiles').title)
    expect(SITE_ROUTES).toContain('/profiles')
    const sm = sitemapXml('https://example.org', '2026-12-05')
    expect(sm).toContain('<loc>https://example.org/profiles</loc>')
    expect(sm).toContain('hreflang="en" href="https://example.org/profiles"')
  })
  it('in English, the items have their English names', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><ProfilePreview view={profileView({ enabled: ['emil'], stashed: ['vercel-skills'] })} /></Providers>)
    expect(screen.getByRole('button', { name: "Emil Kowalski's skills" })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Vercel skills' })).toBeTruthy()
  })
  it('the tab title follows the language', () => {
    expect(titleOf('/profiles', PT, 'SA')).toBe('Perfis · SA')
    expect(titleOf('/profiles/', EN, 'SA')).toBe('Profiles · SA')
  })
  it('no header entry: the community page and the packs page link to it', () => {
    expect(ROUTES.map((r) => r.href)).not.toContain('/profiles')
    const { unmount } = render(<Providers><CommunityHub /></Providers>)
    const section = screen.getByRole('region', { name: 'Perfis por tarefa' })
    expect(within(section).getByRole('link', { name: /Ver os perfis/ }).getAttribute('href')).toBe('/profiles')
    unmount()
    render(<Providers><Packs /></Providers>)
    expect(screen.getByRole('link', { name: 'Não sabe por onde começar? Veja os perfis por tarefa.' }).getAttribute('href')).toBe('/profiles')
  })
})

describe('chips and ?task= (R10)', () => {
  const total = CURATED_PROFILES.length
  const inTask = (task: string) => CURATED_PROFILES.filter((p) => p.task === task).length
  it('"Todas" lists every curated profile; each chip filters and goes to the URL', async () => {
    render(<Providers><Profiles /></Providers>)
    expect(cards()).toHaveLength(total)
    expect(chip('Todas').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(chip('Jogos'))
    expect(cards()).toHaveLength(inTask('games'))
    expect(within(cards()[0]!).getByRole('heading', { name: 'Jogos' })).toBeTruthy()
    await waitFor(() => expect(location.search).toBe('?task=games'))
    fireEvent.click(chip('Todas'))
    await waitFor(() => expect(location.search).toBe(''))
    expect(cards()).toHaveLength(total)
  })
  it('?task= picks the chip on open, keeping the other parameters; an unknown value counts as "Todas"', async () => {
    history.replaceState(null, '', '/profiles?x=1&task=video')
    const { unmount } = render(<Providers><Profiles /></Providers>)
    await waitFor(() => expect(chip('Vídeo').getAttribute('aria-pressed')).toBe('true'))
    expect(cards()).toHaveLength(inTask('video'))
    expect(location.search).toBe('?x=1&task=video')
    unmount()
    history.replaceState(null, '', '/profiles?task=jogos')
    render(<Providers><Profiles /></Providers>)
    await waitFor(() => expect(location.search).toBe(''))
    expect(chip('Todas').getAttribute('aria-pressed')).toBe('true')
    expect(cards()).toHaveLength(total)
  })
  it('a task with no profile says so', () => {
    render(<Providers><Profiles profiles={CURATED_PROFILES.filter((p) => p.task !== 'data')} /></Providers>)
    fireEvent.click(chip('Dados'))
    expect(cards()).toHaveLength(0)
    expect(screen.getByText('Ainda não há perfil para esta tarefa.')).toBeTruthy()
  })
})

describe('the card (R12 to R14)', () => {
  const web = CURATED_PROFILES.find((p) => p.task === 'web')!
  it('name, note, task, "Curado", counts, cost, preview with seals and the command; nothing is installed', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<Providers><Profiles profiles={[web]} /></Providers>)
    const card = cards()[0]!
    const c = within(card)
    expect(c.getByRole('heading', { name: 'Sites e apps web' })).toBeTruthy()
    expect(c.getByText(web.note)).toBeTruthy()
    expect(c.getByText('Curado')).toBeTruthy()
    expect(c.getByText('Web')).toBeTruthy()
    expect(c.getByText('4 ligados')).toBeTruthy()
    expect(c.getByText('5 guardados')).toBeTruthy()
    // The cost line of this profile's preview. The catalog's `tok` changes with every security scan, so the expected
    // text comes from the same preview; `costText` has its own cases, with fixed numbers, below.
    expect(c.getByText(costText(profileView(web).cost, PT))).toBeTruthy()
    expect(c.getByText('Fica ligado')).toBeTruthy()
    expect(c.getByRole('button', { name: 'Context7' })).toBeTruthy()
    expect(c.getByText('Fica guardado na biblioteca')).toBeTruthy()
    expect(c.getAllByText('Analisado').length).toBeGreaterThan(0)
    expect(c.getByText(/Só para o Claude Code/)).toBeTruthy()
    expect((c.getByLabelText('Comando para importar o perfil Sites e apps web') as HTMLTextAreaElement).value).toBe(`npx specialist-agent profile import ${web.code}`)
    fireEvent.click(c.getByRole('button', { name: 'Copiar comando' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`npx specialist-agent profile import ${web.code}`))
    await waitFor(() => expect(toast()).toBe(PT.t('pf.copied')))
    fireEvent.click(c.getByRole('button', { name: 'Copiar código' }))
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(web.code))
    // The code alone does nothing in a terminal: its toast only says it was copied.
    await waitFor(() => expect(toast()).toBe(PT.t('pf.codeCopied')))
    expect(readState().setup).toEqual([])
  })
  it('the preview says "Código não lido", never "Analisado", for an item nobody read', () => {
    // The daily reading decides which items were read, so the test takes the reading away from one.
    const item = itemById('impeccable')! as { security?: Record<string, unknown> }
    const security = item.security!
    item.security = { ...security, level: 'ok', reading: { read: 0, coverage: 'none', source: 'outside', large: 0, overLimit: 0, binaries: 0, otherSource: 0 } }
    onTestFinished(() => void (item.security = security))
    const view = profileView({ enabled: ['impeccable', 'context7'], stashed: [] })
    expect(view.enabled.map(previewSeal)).toEqual(['not-analyzed', 'ok'])
    expect(view.seals).toMatchObject({ 'not-analyzed': 1 })
    expect(Object.values(view.seals).reduce((a, b) => a + b, 0)).toBe(view.enabled.length + view.dependencies.length + view.stashed.length + view.programs.length)
  })
  it('without the clipboard, the field is selected for the user to copy', async () => {
    render(<Providers><Profiles profiles={[web]} /></Providers>)
    fireEvent.click(within(cards()[0]!).getByRole('button', { name: 'Copiar código' }))
    await waitFor(() => expect(toast()).toBe(PT.t('copy.sel')))
  })
  it('the programs a stashed item needs are listed apart; the dependencies of an enabled item stay enabled', () => {
    const video = CURATED_PROFILES.find((p) => p.task === 'video')!
    const view = profileView(video)
    expect(view.programs.map((i) => i.id)).toEqual(['comfyui'])
    expect(view.stashed.map((i) => i.id)).toEqual(['comfyui-mcp', 'emil'])
    expect(profileView({ enabled: ['claude-motion'], stashed: [] }).dependencies.map((i) => i.id)).toEqual(['remotion-skills'])
  })
  it('the cost: the number with ~, how many have no estimate, or "sem estimativa" (R14)', () => {
    expect(costText({ tokens: 1200, withoutEstimate: 0, estimated: true }, PT)).toBe('~1.200 tokens sempre ligados')
    expect(costText({ tokens: 1200, withoutEstimate: 2, estimated: true }, PT)).toBe('~1.200 tokens sempre ligados (2 sem estimativa)')
    expect(costText({ tokens: 1200, withoutEstimate: 0, estimated: true }, EN)).toBe('~1,200 tokens always on')
    expect(costText({ tokens: 0, withoutEstimate: 3, estimated: false }, PT)).toBe('sem estimativa')
  })
  it('in English, the curated name and note come in English (R12)', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><Profiles profiles={[web]} /></Providers>)
    const c = within(cards()[0]!)
    expect(c.getByRole('heading', { name: 'Websites and web apps' })).toBeTruthy()
    expect(c.getByText(web.en.note)).toBeTruthy()
    expect(c.getByText('Curated')).toBeTruthy()
    expect(c.getByRole('button', { name: 'Copy command' })).toBeTruthy()
  })
})

describe('texts (R16)', () => {
  it('Portuguese and English, without "seguro", "segura", "safe" or "secure"', () => {
    for (const [k, v] of Object.entries(PROFILE_TEXTS)) {
      expect(v, k).toHaveLength(2)
      expect(v.every((x) => x.trim().length > 0), k).toBe(true)
      expect(v.join(' '), k).not.toMatch(/segur[oa]|\bsafe|secure/i)
      expect(TEXTS).toHaveProperty(k)
    }
  })
})

describe('the community profiles (R11, R15, R21)', () => {
  const shared = (worked: { yes: number; no: number }): SharedCommunityProfile => ({ number: 7, author: { login: 'ana', avatar: '' }, url: 'https://github.com/o/r/issues/7', createdAt: '2026-12-20', task: 'video', code: encodeProfile(profile), worked, profile })
  it('with none, the page invites the first person and shows no made-up card', () => {
    render(<Providers><Profiles profiles={[]} community={[]} /></Providers>)
    expect(cards()).toHaveLength(0)
    expect(screen.getByText(PT.t('pf.firstH'))).toBeTruthy()
  })
  it('the card names the author, links to the submission and opens to share; the result needs 3 votes', () => {
    const { unmount } = render(<Providers><Profiles profiles={[]} community={[shared({ yes: 1, no: 1 })]} /></Providers>)
    const card = within(cards()[0]!)
    expect(card.getByRole('heading', { name: 'Meu vídeo' })).toBeTruthy()
    expect(cards()[0]!.textContent).toContain('ana')
    expect(card.queryByText('Curado')).toBeNull()
    expect(card.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(expect.arrayContaining(['https://github.com/o/r/issues/7', `/pack?c=${encodeProfile(profile)}`]))
    expect(cards()[0]!.textContent).not.toMatch(/\d+ de \d+/)
    unmount()
    render(<Providers><Profiles profiles={[]} community={[shared({ yes: 4, no: 1 })]} /></Providers>)
    expect(cards()[0]!.textContent).toMatch(/4 de 5/)
  })
})

describe('"Fazer o meu perfil" (R20)', () => {
  it('without a setup it sends the person to the catalog', () => {
    render(<Providers><Profiles /></Providers>)
    const make = within(screen.getByRole('region', { name: PT.t('pf.mk.h') }))
    expect(make.getByRole('link', { name: PT.t('pf.mk.pick') }).getAttribute('href')).toBe('/explore')
  })
  it('from the setup to a code that imports, a program left out, and the submission form filled in', () => {
    act(() => changeState((e) => ({ ...e, setup: ['remotion-skills', 'comfyui-mcp', 'ollama'] })))
    render(<Providers><Profiles /></Providers>)
    const region = screen.getByRole('region', { name: PT.t('pf.mk.h') })
    const make = within(region)
    expect(region.textContent).toContain(PT.t('pf.mk.need'))
    fireEvent.change(make.getByLabelText(PT.t('pf.mk.name')), { target: { value: 'Meu Vídeo' } })
    fireEvent.change(make.getByLabelText(PT.t('pf.mk.note')), { target: { value: 'Vídeos com legendas.' } })
    fireEvent.change(make.getByLabelText(PT.t('pf.mk.words')), { target: { value: 'video, legenda' } })
    const stash = within(make.getByRole('group', { name: /ComfyUI/ })).getByText(PT.t('pf.mk.stash'))
    fireEvent.click(stash)
    const send = new URL(make.getByRole('link', { name: new RegExp(PT.t('pf.mk.send')) }).getAttribute('href')!)
    expect(send.searchParams.get('template')).toBe('profile.yml')
    const made = decodeProfile(send.searchParams.get('code'))
    expect(made).toMatchObject({ id: 'meu-video', name: 'Meu Vídeo', keywords: ['video', 'legenda'], enabled: ['remotion-skills'], stashed: ['comfyui-mcp'] })
    expect(readState().setup).toEqual(['remotion-skills', 'comfyui-mcp', 'ollama'])
  })
  it('the id never takes a reserved word and the words fit the code', () => {
    for (const id of TAKEN_PROFILE_IDS) expect(TAKEN_PROFILE_IDS.has(profileIdOf(id))).toBe(false)
    expect(profileIdOf('Ação & Vídeo!')).toBe('acao-video')
    expect(profileIdOf('日本')).toBe('my-profile')
    expect(wordsOf(`A, a; b  ${'x'.repeat(30)}`)).toEqual(['a', 'b'])
  })
})

describe('the paste field reads SAP- (R17)', () => {
  const paste = (value: string) => {
    fireEvent.change(screen.getByLabelText('Recebeu um código de setup?'), { target: { value } })
    fireEvent.click(screen.getByRole('button', { name: 'Carregar' }))
  }
  const see = (value: string) => {
    fireEvent.change(screen.getByLabelText('Recebeu um código de setup?'), { target: { value } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver o pack' }))
  }
  it('a profile code shows the preview and the command and adds nothing to the setup', () => {
    history.replaceState(null, '', '/pack')
    render(<Providers><ReceivedPack /></Providers>)
    // The prefix in any case; the body is base64url, so only the prefix may change case.
    see('sap-' + encodeProfile(profile).slice(4))
    const received = screen.getByRole('region', { name: 'Meu vídeo' })
    const r = within(received)
    expect(r.getByText('Perfil recebido')).toBeTruthy()
    expect(r.getByText('Vídeos com Remotion e legendas.')).toBeTruthy()
    expect(r.getByText('2 ligados')).toBeTruthy()
    expect(r.getByText('1 guardado')).toBeTruthy()
    expect(r.getByText('Instala também, fora do contexto da IA')).toBeTruthy()
    expect(r.getByText(costText(profileView(profile).cost, PT))).toBeTruthy()
    expect((r.getByLabelText('Comando para importar o perfil Meu vídeo') as HTMLTextAreaElement).value).toBe(`npx specialist-agent profile import ${encodeProfile(profile)}`)
    expect(document.activeElement).toBe(r.getByRole('heading', { name: 'Meu vídeo' }))
    expect(readState().setup).toEqual([])
    fireEvent.click(r.getByRole('button', { name: 'Fechar o perfil' }))
    expect(screen.queryByRole('region', { name: 'Meu vídeo' })).toBeNull()
  })
  it('a newer version says to import it in the terminal; a broken code, an id outside the catalog or a program shows import.bad', () => {
    render(<Providers><ImportCode /></Providers>)
    const b64 = (body: unknown) => 'SAP-' + Buffer.from(JSON.stringify(body)).toString('base64url')

    const failing: [string, string][] = [
      [b64({ ...profile, version: 2 }), 'pf.update'],
      ['SAP-!!!', 'import.bad'],
      [encodeProfile({ ...profile, stashed: ['nao-existe'] }), 'import.bad'],
      // A program (app, cli, lib) cannot be enabled or stashed: profile import refuses it (core/shared-profiles.md R12).
      [encodeProfile({ ...profile, stashed: ['comfyui'] }), 'import.bad'],
      [encodeProfile({ ...profile, enabled: ['remotion-skills', 'comfyui'] }), 'import.bad'],
    ]
    for (const [code, key] of failing) {
      paste(code)
      expect(toast(), code).toBe(PT.t(key as 'import.bad'))
      expect(router.push, code).not.toHaveBeenCalled()
    }
    expect(PT.t('pf.update')).toMatch(/versão mais nova do que a deste site/)
    expect(readState().setup).toEqual([])
  })
  it('SA- and SAP- both open the shared pack page', () => {
    render(<Providers><ImportCode /></Providers>)
    paste(encodeSetup(['ollama']))
    expect(router.push).toHaveBeenLastCalledWith(`/pack?c=${encodeSetup(['ollama'])}`)
    paste(encodeProfile(profile))
    expect(router.push).toHaveBeenLastCalledWith(`/pack?c=${encodeProfile(profile)}`)
    expect(readState().setup).toEqual([])
  })
})

describe('"Ache o seu pack" links to the profiles of its task (R19)', () => {
  const find = (text: string) => {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
    fireEvent.submit(screen.getByRole('textbox').closest('form')!)
  }
  // jsdom has no showModal nor close: the open attribute is enough for the window to show.
  const dialog = HTMLDialogElement.prototype as { showModal?: () => void; close?: () => void }
  const original = { showModal: dialog.showModal, close: dialog.close }
  beforeEach(() => {
    dialog.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    dialog.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    }
  })
  afterEach(() => {
    for (const k of ['showModal', 'close'] as const) {
      if (original[k]) dialog[k] = original[k]
      else delete dialog[k]
    }
  })
  it('a games pack gets "Ver perfis de jogos"; a reverse engineering pack gets none', () => {
    const { unmount } = render(<Providers><FindBox /></Providers>)
    find('quero fazer jogos de Roblox')
    expect(screen.getByRole('link', { name: 'Ver perfis de jogos' }).getAttribute('href')).toBe('/profiles?task=games')
    unmount()
    render(<Providers><FindBox /></Providers>)
    find('engenharia reversa de um binário')
    expect(screen.getByText('O pack que mais combina')).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Ver perfis/ })).toBeNull()
  })
})
