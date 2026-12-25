// The shared pack page (docs/specs/site/shared-pack.md): /pack?c=<code> shows the pack and only adds it on the click.
import { useInsertionEffect } from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { encodeProfile } from '@specialist-agent/core/codes'
import { advancedItem, itemById, type Item } from '@/lib/catalog'
import { setupCode } from '@/lib/codes'
import { buildPublicConfig } from '@/lib/config'
import { changeState, readState } from '@/lib/state'
import { routeMetadata, SITE_ROUTES } from '@/lib/seo'
import { TEXTS } from '@/lib/i18n/texts'
import { sitemapXml } from '@/features/files/public-files'
import { titleOf } from '@/features/layout/PageTitle'
import { ReceivedPack, codeInUrl } from '@/features/packs/ReceivedPack'
import { packVerdict, verdict } from '@/features/my-pc/verdict'
import { securityLevel } from '@/features/security/security'
import { resolveSetup } from '@/features/setup/resolve'
import { LINK_NAME_MAX, cleanLinkName, packPath } from '@/features/share/pack-link'
import { metadata } from '@/app/(site)/pack/page'
import { EN, PT, Providers } from './support'

const router = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: router.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/pack',
}))
beforeEach(() => router.push.mockReset())

const realConfig = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'data/config.json'), 'utf8'))
const name = (id: string) => PT.name(itemById(id)!)
const toast = () => screen.getByRole('status').textContent
const rowOf = (id: string) => screen.getAllByRole('listitem').find((li) => within(li).queryByRole('button', { name: name(id) }))!

/** Opens /pack with the code in the URL (or none) and renders the page. */
function openPage(code: string | null) {
  history.replaceState(null, '', code === null ? '/pack' : `/pack?c=${encodeURIComponent(code)}`)
  return render(<Providers><ReceivedPack /></Providers>)
}

// An item at `risk`, only for the test: the catalog has none today.
const sealBefore = new Map<string, Item['security']>()
function atRisk(id: string) {
  const m = itemById(id)!
  sealBefore.set(id, m.security)
  ;(m as { security: unknown }).security = { ...(m.security ?? {}), level: 'risk', reviewed: undefined }
}
afterEach(() => {
  for (const [id, security] of sealBefore) (itemById(id) as { security: unknown }).security = security
  sealBefore.clear()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

describe('shared pack: reading the code (R1, R2)', () => {
  it('with no code: the title and the paste field, no error and nothing in the setup', () => {
    openPage(null)
    expect(screen.getByRole('heading', { level: 1, name: 'Pack compartilhado' })).toBeTruthy()
    expect(screen.getByLabelText('Recebeu um código de setup?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ver o pack' })).toBeTruthy()
    expect(screen.queryByText(PT.t('import.bad'))).toBeNull()
    expect(readState().setup).toEqual([])
  })

  it('an invalid code shows import.bad and the paste field; nothing goes in', () => {
    openPage('qualquer coisa')
    expect(screen.getByText(PT.t('import.bad'))).toBeTruthy()
    expect(screen.getByLabelText('Recebeu um código de setup?')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Pôr no meu setup' })).toBeNull()
    expect(readState().setup).toEqual([])
  })

  it('a code with no catalog id shows import.bad and how many no longer exist', () => {
    openPage(setupCode(['nao-existe', 'sumiu']))
    expect(screen.getByText(/Código inválido/).textContent).toContain('2 itens deste código não existem mais.')
    expect(screen.queryByRole('button', { name: 'Pôr no meu setup' })).toBeNull()
  })

  it('accepts the old PLUG- prefix and reads `setup` until the link handler rewrites the URL', () => {
    openPage('PLUG-' + Buffer.from('ollama').toString('base64').replace(/=+$/, ''))
    expect(screen.getByText('Este código traz 1 item.')).toBeTruthy()
    expect(codeInUrl('?setup=SA-x&lang=en')).toBe('SA-x')
    expect(codeInUrl('?c=SA-y&setup=SA-x')).toBe('SA-y')
    expect(codeInUrl('')).toBe('')
  })

  it('a code pasted here opens its preview and becomes the c of the URL; an invalid one stays in the field', () => {
    openPage(null)
    const field = screen.getByLabelText('Recebeu um código de setup?') as HTMLInputElement
    fireEvent.change(field, { target: { value: 'não é código' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver o pack' }))
    expect(toast()).toBe(PT.t('import.bad'))
    expect(field.value).toBe('não é código')
    const code = setupCode(['ollama'])
    fireEvent.change(field, { target: { value: ` ${code} ` } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver o pack' }))
    expect(screen.getByText('Este código traz 1 item.')).toBeTruthy()
    expect(location.pathname + location.search).toBe(`/pack?c=${code}`)
    expect(readState().setup).toEqual([])
  })

  it('from=pc: the items of the person\'s own computer, not a pack someone sent; a pasted code brings the shared header back (R11)', () => {
    history.replaceState(null, '', `/pack?c=${encodeURIComponent(setupCode(['ollama']))}&from=pc`)
    render(<Providers><ReceivedPack /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Itens do seu computador' })).toBeTruthy()
    expect(screen.getByText('Veja o que vem antes de pôr no seu setup.')).toBeTruthy()
    expect(screen.queryByText(/Alguém te mandou/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Pôr no meu setup' })).toBeTruthy()
    expect(readState().setup).toEqual([])
  })

  it('a link inside the site: the router writes the URL only after the first render, and the pack still opens', () => {
    history.replaceState(null, '', '/packs')
    const target = `/pack?c=${encodeURIComponent(setupCode(['ollama']))}&n=Setup%20da%20Ana`
    function Router() {
      useInsertionEffect(() => history.replaceState(null, '', target), [])
      return <ReceivedPack />
    }
    render(<Providers><Router /></Providers>)
    expect(screen.getByText('Este código traz 1 item.')).toBeTruthy()
    expect(screen.getByText(PT.t('rp.named', { x: 'Setup da Ana' }))).toBeTruthy()
  })

  it('from=pc with an invalid code keeps the shared header and the paste field; pasting drops from', () => {
    history.replaceState(null, '', '/pack?c=nada&from=pc')
    render(<Providers><ReceivedPack /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Pack compartilhado' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Recebeu um código de setup?'), { target: { value: setupCode(['ollama']) } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver o pack' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Pack compartilhado' })).toBeTruthy()
    expect(new URLSearchParams(location.search).get('from')).toBeNull()
  })

  it('a profile code pasted here shows the profile, becomes the c of the URL and never touches the setup', () => {
    openPage(null)
    const profile = { version: 1 as const, id: 'meu-video', name: 'Meu vídeo', note: 'Vídeos com Remotion.', keywords: ['video'], categories: ['video'], enabled: ['remotion-skills'], stashed: [] }
    fireEvent.change(screen.getByLabelText('Recebeu um código de setup?'), { target: { value: encodeProfile(profile) } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver o pack' }))
    const received = screen.getByRole('region', { name: 'Meu vídeo' })
    expect(within(received).getByText('Perfil recebido')).toBeTruthy()
    expect(new URLSearchParams(location.search).get('c')).toBe(encodeProfile(profile))
    expect(readState().setup).toEqual([])
  })

  it('a profile code in ?c= opens the profile, with its command and its link to pass on', () => {
    const code = encodeProfile({ version: 1, id: 'meu-video', name: 'Meu vídeo', note: 'x', keywords: ['video'], categories: [], enabled: ['remotion-skills'], stashed: [] })
    openPage(code)
    expect(screen.getByRole('heading', { level: 1, name: PT.t('pf.sharedTitle') })).toBeTruthy()
    expect((screen.getByLabelText('Comando para importar o perfil Meu vídeo') as HTMLTextAreaElement).value).toBe(`npx specialist-agent profile import ${code}`)
    expect(screen.getByLabelText(PT.t('share.link')).textContent).toBe(`${location.origin}/pack?c=${code}`)
    expect(screen.queryByRole('button', { name: 'Pôr no meu setup' })).toBeNull()
  })

  it('a profile code with an item outside the catalog shows import.bad and the paste field', () => {
    openPage(encodeProfile({ version: 1, id: 'meu-video', name: 'Meu vídeo', note: 'x', keywords: ['video'], categories: [], enabled: ['nao-existe'], stashed: [] }))
    expect(screen.getByText(PT.t('import.bad'))).toBeTruthy()
    expect(screen.getByLabelText('Recebeu um código de setup?')).toBeTruthy()
  })

  it('a whole link pasted counts as its code', () => {
    openPage(null)
    const code = setupCode(['ollama'])
    fireEvent.change(screen.getByLabelText('Recebeu um código de setup?'), { target: { value: `https://specialistagent.com.br/pack?c=${code}&n=Meu%20setup` } })
    fireEvent.click(screen.getByRole('button', { name: 'Ver o pack' }))
    expect(screen.getByText('Este código traz 1 item.')).toBeTruthy()
    expect(new URLSearchParams(location.search).get('c')).toBe(code)
  })
})

describe('shared pack: the name, making it mine and passing it on (R12 to R14)', () => {
  it('the name in the link shows as the sender\'s; a link, a control character or a long text does not get through', () => {
    const code = setupCode(['ollama'])
    history.replaceState(null, '', packPath(code, 'Meu setup de vídeo'))
    const { unmount } = render(<Providers><ReceivedPack /></Providers>)
    expect(screen.getByText(PT.t('rp.named', { x: 'Meu setup de vídeo' }))).toBeTruthy()
    unmount()
    expect(cleanLinkName('a'.repeat(200)).length).toBeLessThanOrEqual(LINK_NAME_MAX)
    expect(cleanLinkName('  um \n  nome ')).toBe('um nome')
  })

  it('"Fazer o meu a partir deste": at once with an empty setup, only after a confirmation when there is one', () => {
    const { unmount } = openPage(setupCode(['ollama', 'comfyui-mcp']))
    fireEvent.click(screen.getByRole('button', { name: PT.t('rp.mine') }))
    expect(readState().setup).toEqual(['ollama', 'comfyui-mcp'])
    expect(router.push).toHaveBeenCalledWith('/setup')
    unmount()
    router.push.mockReset()
    act(() => changeState((e) => ({ ...e, setup: ['frida'] })))
    openPage(setupCode(['ollama']))
    fireEvent.click(screen.getByRole('button', { name: PT.t('rp.mine') }))
    expect(readState().setup).toEqual(['frida'])
    expect(router.push).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: PT.t('rp.mineYes') }))
    expect(readState().setup).toEqual(['ollama'])
    expect(router.push).toHaveBeenCalledWith('/setup')
  })

  it('an item at risco goes neither into "make it mine" nor into the install command', () => {
    atRisk('ollama')
    history.replaceState(null, '', packPath(setupCode(['ollama', 'frida'])))
    render(<Providers config={buildPublicConfig(realConfig)}><ReceivedPack /></Providers>)
    const command = screen.queryByLabelText(PT.t('rp.termAria'))
    if (command) expect(command.textContent).toBe(`npx specialist-agent install ${setupCode(resolveSetup(['frida']).ids)}`)
    fireEvent.click(screen.getByRole('button', { name: PT.t('rp.mine') }))
    expect(readState().setup).toEqual(['frida'])
  })

  it('the link, the code and the networks to pass it on; not for the items of the person\'s own computer', () => {
    const code = setupCode(['ollama'])
    const { unmount } = openPage(code)
    const share = within(screen.getByRole('region', { name: PT.t('rp.shareH') }))
    expect(share.getByLabelText(PT.t('share.link')).textContent).toBe(`${location.origin}/pack?c=${code}`)
    expect(share.getByLabelText(PT.t('rp.codeAria')).textContent).toBe(code)
    const links = share.getAllByRole('link')
    expect(links.length).toBeGreaterThanOrEqual(4)
    for (const a of links) {
      expect(a.getAttribute('rel')).toBe('noopener noreferrer')
      expect(decodeURIComponent(a.getAttribute('href')!)).toContain(code)
    }
    unmount()
    history.replaceState(null, '', `/pack?c=${code}&from=pc`)
    render(<Providers><ReceivedPack /></Providers>)
    expect(screen.queryByRole('region', { name: PT.t('rp.shareH') })).toBeNull()
  })
})

describe('shared pack: the preview (R3)', () => {
  it('the count, each item with name, type, seal and advanced use, the dependencies, the missing ids, the verdict and the warning', () => {
    const ids = ['comfyui-mcp', 'frida', 'ollama']
    openPage(setupCode([...ids, 'sumiu']))
    expect(screen.getByText('Este código traz 3 itens.')).toBeTruthy()
    for (const id of ids) {
      const row = rowOf(id)
      const m = itemById(id)!
      expect(row.textContent, id).toContain(PT.kindL(m.kind))
      expect(row.textContent, id).toContain(securityLevel(m) ? PT.t(`security.b.${securityLevel(m) as 'ok'}`) : 'Sem selo')
    }
    expect(within(rowOf('frida')).getByText('Uso avançado')).toBeTruthy()
    expect(within(rowOf('ollama')).queryByText('Uso avançado')).toBeNull()
    const deps = resolveSetup(ids).ids.filter((id) => !ids.includes(id))
    expect(deps).toContain('comfyui')
    expect(screen.getByText(PT.tn('rp.deps', deps.length, { x: deps.map(name).join(', ') }))).toBeTruthy()
    expect(screen.getByText('1 item deste código não existe mais.')).toBeTruthy()
    // No PC set up in the test: the pack card's verdict asks for it.
    expect(screen.getByText(PT.t('pk.none'))).toBeTruthy()
    expect(screen.getByText(/Uso avançado neste pack:/)).toBeTruthy()
    expect(screen.queryByText(/ficou de fora|ficaram de fora/)).toBeNull()
  })
})

describe('shared pack: items at risco (R4)', () => {
  it('an item at risco shows marked, stays out of the setup and the page says how many', () => {
    atRisk('ollama')
    openPage(setupCode(['ollama', 'comfyui-mcp']))
    expect(within(rowOf('ollama')).getByText('Risco')).toBeTruthy()
    expect(within(rowOf('ollama')).getByText('Fica de fora')).toBeTruthy()
    expect(within(rowOf('comfyui-mcp')).queryByText('Fica de fora')).toBeNull()
    expect(screen.getByText(/1 item ficou de fora/).textContent).toContain('Pelo código de outra pessoa, nenhum item com o selo Risco entra no seu setup.')
    fireEvent.click(screen.getByRole('button', { name: 'Pôr no meu setup' }))
    expect(readState().setup).toEqual(['comfyui-mcp'])
  })

  it('an item that needs one at risco also stays out, and the dependencies, verdict and warning count only the rest', () => {
    // A weak PC, so the verdict of the left-out items differs from the verdict of the ones that go in.
    const pc = { os: 'win', brand: 'amd', vram: '2', ram: '4', disk: '200', gpu: '', lap: 0, note: '', src: 'manual' } as const
    act(() => changeState((e) => ({ ...e, pc })))
    atRisk('comfyui')
    const all = ['comfyui-mcp', 'frida', 'ollama']
    const accepted = ['frida', 'ollama']
    openPage(setupCode(all))
    expect(within(rowOf('comfyui-mcp')).getByText('Fica de fora')).toBeTruthy()
    for (const id of accepted) expect(within(rowOf(id)).queryByText('Fica de fora'), id).toBeNull()
    const resolved = resolveSetup(accepted).ids.map((id) => itemById(id)!)
    // Dependencies: only those of the items that go in; never the one at risco.
    const deps = resolved.filter((m) => !accepted.includes(m.id))
    const depsLine = screen.queryByText(/^E mais/)
    if (deps.length) expect(depsLine?.textContent).toBe(PT.tn('rp.deps', deps.length, { x: deps.map((m) => PT.name(m)).join(', ') }))
    else expect(depsLine).toBeNull()
    expect(depsLine?.textContent ?? '').not.toContain(name('comfyui'))
    // Advanced use: only the marked items that go in.
    const adv = screen.getByText(/Uso avançado neste pack:/).textContent
    expect(adv).toBe(PT.t('rp.adv', { x: resolved.filter(advancedItem).map((m) => PT.name(m)).join(', ') }))
    expect(adv).not.toContain(name('comfyui-mcp'))
    // The verdict of the items that go in, not the one with the left-out items.
    const levelOf = (ids: string[]) => packVerdict(resolveSetup(ids).ids.map((id) => verdict(itemById(id)!, pc, PT).k))
    expect(levelOf(accepted)).not.toBe(levelOf(all))
    expect(screen.getByText(PT.t(`pk.${levelOf(accepted)}`))).toBeTruthy()
    expect(screen.queryByText(PT.t(`pk.${levelOf(all)}`))).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pôr no meu setup' }))
    expect(readState().setup).toEqual(accepted)
  })

  it('with every item at risco there is no button to add', () => {
    atRisk('ollama')
    openPage(setupCode(['ollama']))
    expect(screen.queryByRole('button', { name: 'Pôr no meu setup' })).toBeNull()
    expect(screen.getByText('Nenhum item deste código pode entrar no seu setup por aqui.')).toBeTruthy()
    expect(readState().setup).toEqual([])
  })
})

describe('shared pack: accept and decline (R5, R8)', () => {
  it('"Pôr no meu setup" adds with the link toast, without repeating, and the URL stays the same', () => {
    act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
    const code = setupCode(['ollama', 'comfyui-mcp'])
    openPage(code)
    const before = location.href
    fireEvent.click(screen.getByRole('button', { name: 'Pôr no meu setup' }))
    expect(readState().setup).toEqual(['ollama', 'comfyui-mcp'])
    expect(toast()).toBe('Setup do link adicionado: 1 item novo')
    expect(screen.getByText(/Pronto: os itens estão no seu setup\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver meu setup' }).getAttribute('href')).toBe('/setup')
    expect(location.href).toBe(before)
  })

  it('"Agora não" changes nothing, the URL stays the same and the user can still add', () => {
    const code = setupCode(['ollama', 'comfyui-mcp'])
    openPage(code)
    const before = location.href
    fireEvent.click(screen.getByRole('button', { name: 'Agora não' }))
    expect(readState().setup).toEqual([])
    const result = screen.getByText(/Tudo bem: nada mudou no seu setup\./)
    // The result takes the focus that the clicked button had; the add button stays for a change of mind.
    expect(document.activeElement).toBe(result)
    expect(screen.queryByRole('button', { name: 'Agora não' })).toBeNull()
    expect(location.href).toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Pôr no meu setup' }))
    expect(readState().setup).toEqual(['ollama', 'comfyui-mcp'])
    expect(document.activeElement).toBe(screen.getByText(/Pronto: os itens estão no seu setup\./))
    expect(screen.queryByRole('button', { name: 'Pôr no meu setup' })).toBeNull()
  })

  it('no request with the code and the code is not stored in the browser', () => {
    const fetch = vi.fn(() => Promise.reject(new Error('no network in this test')))
    vi.stubGlobal('fetch', fetch)
    const code = setupCode(['ollama', 'comfyui-mcp'])
    openPage(code)
    fireEvent.click(screen.getByRole('button', { name: 'Pôr no meu setup' }))
    expect(fetch).not.toHaveBeenCalled()
    const stored = (s: Storage) => Array.from({ length: s.length }, (_, i) => `${s.key(i)}=${s.getItem(s.key(i)!)}`).join('\n')
    expect(stored(localStorage)).not.toContain(code)
    expect(stored(sessionStorage)).not.toContain(code)
  })
})

describe('shared pack: texts and page (R9, R10)', () => {
  it('in English', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    openPage(setupCode(['ollama', 'sumiu']))
    expect(screen.getByRole('heading', { level: 1, name: 'Shared pack' })).toBeTruthy()
    expect(screen.getByText('This code brings 1 item.')).toBeTruthy()
    expect(screen.getByText('1 item in this code no longer exists.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add to my setup' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.getByText(/No problem: nothing changed in your setup\./)).toBeTruthy()
  })

  it('every new text in both languages, without seguro, segura, safe or secure', () => {
    const keys = Object.keys(TEXTS).filter((k) => k.startsWith('rp.')).concat(['share.linkNote', 'hub.sharedSub'])
    expect(keys.length).toBeGreaterThan(20)
    for (const k of keys) {
      const [pt, en] = TEXTS[k as keyof typeof TEXTS]
      expect(pt.trim() && en.trim(), k).toBeTruthy()
      expect(`${pt} ${en}`, k).not.toMatch(/segur[oa]|\bsafe|\bsecure/i)
    }
  })

  it('fixed title, noindex, canonical without the code, its own image and out of the sitemap', () => {
    expect(metadata.title).toBe('Shared pack')
    expect(metadata.robots).toMatchObject({ index: false })
    expect(metadata.alternates?.canonical).toBe('/pack')
    expect(metadata.openGraph).toMatchObject({ images: ['/og/pages/pack.png'] })
    expect(metadata.openGraph).toEqual(routeMetadata(buildPublicConfig(realConfig).brand, '/pack', 'Shared pack').openGraph)
    expect(SITE_ROUTES).not.toContain('/pack')
    const sm = sitemapXml('https://example.org', '2026-12-05')
    const paths = sm.split('https://example.org').slice(1).map((rest) => rest.split(/[<"\s]/)[0])
    expect(paths).toContain('/packs')
    expect(paths.filter((p) => p === '/pack' || p.startsWith('/pack?') || p.startsWith('/pack/'))).toEqual([])
    expect(titleOf('/pack', PT, 'SA')).toBe('Pack compartilhado · SA')
    expect(titleOf('/pack', EN, 'SA')).toBe('Shared pack · SA')
  })
})
