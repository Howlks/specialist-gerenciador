// Setup code on the site (docs/specs/site/setup-code-and-sharing.md): the share box, the ?setup= link and the paste field.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setupCode } from '@/lib/codes'
import { changeState, readState } from '@/lib/state'
import { UrlEffects, packAddress } from '@/features/layout/UrlEffects'
import { ImportCode } from '@/features/packs/ImportCode'
import { MySetup } from '@/features/setup/MySetup'
import { CURATED_PROFILES } from '@/features/profiles/data'
import { packLinkOf } from '@/features/setup/Share'
import { PT, Providers } from './support'

// One router for the whole file, so a test can see where ?setup= sends the page.
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: router.push, replace: router.replace, prefetch: vi.fn() }),
  usePathname: () => '/',
}))

const toast = () => screen.getByRole('status').textContent

function stubClipboard(writeText: (text: string) => Promise<void>) {
  const fn = vi.fn(writeText)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: fn }, configurable: true })
  return fn
}

afterEach(() => {
  router.replace.mockReset()
  router.push.mockReset()
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
  history.replaceState(null, '', '/')
})

describe('share box (R5, R10 to R13)', () => {
  it('opens with the /pack?c= link, copies it on open and again on each setup change', async () => {
    const writeText = stubClipboard(() => Promise.resolve())
    act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
    render(<Providers><MySetup /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar' }))
    const field = screen.getByLabelText('Link do setup') as HTMLInputElement
    const first = `${location.origin}/pack?c=${setupCode(['ollama'])}`
    expect(field.value).toBe(first)
    expect(packLinkOf(setupCode(['ollama']), location.origin)).toBe(first)
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(first))
    await waitFor(() => expect(toast()).toBe(PT.t('copy.ok')))
    act(() => changeState((e) => ({ ...e, setup: ['ollama', 'comfyui-mcp'] })))
    const second = `${location.origin}/pack?c=${setupCode(['ollama', 'comfyui-mcp'])}`
    expect(field.value).toBe(second)
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(second))
  })

  it('when the browser does not copy, the field is selected and the toast says so', async () => {
    stubClipboard(() => Promise.reject(new Error('denied')))
    act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
    render(<Providers><MySetup /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar' }))
    const field = screen.getByLabelText('Link do setup') as HTMLInputElement
    await waitFor(() => expect(toast()).toBe(PT.t('copy.sel')))
    expect(document.activeElement).toBe(field)
  })

  it('a name goes into the link and into what the networks receive; the box also sends the pack to the showcase (R18, R19)', () => {
    stubClipboard(() => Promise.resolve())
    act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
    render(<Providers><MySetup /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar' }))
    fireEvent.change(screen.getByLabelText(PT.t('share.nameL')), { target: { value: 'Setup da Ana' } })
    const link = (screen.getByLabelText('Link do setup') as HTMLInputElement).value
    expect(new URL(link).searchParams.get('n')).toBe('Setup da Ana')
    expect(decodeURIComponent(screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')!)).toContain(link)
    expect(screen.getByRole('button', { name: 'Enviar meu pack' })).toBeTruthy()
  })

  it('"Limpar" closes the share box', () => {
    stubClipboard(() => Promise.resolve())
    act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
    render(<Providers><MySetup /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar' }))
    expect(screen.getByLabelText('Link do setup')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }))
    expect(screen.queryByLabelText('Link do setup')).toBeNull()
    expect(readState().setup).toEqual([])
  })
})

describe('?setup= leads to the pack page (R14 to R16)', () => {
  it('builds /pack?c= with the other parameters', () => {
    expect(packAddress(new URL('https://x.example/explore?lang=en&setup=SA-abc'))).toBe('/pack?c=SA-abc&lang=en')
    expect(packAddress(new URL('https://x.example/?setup=SA-abc&c=old'))).toBe('/pack?c=SA-abc')
  })

  it('on another page: goes to /pack?c= once, without adding and without a toast; an invalid code goes too', async () => {
    const code = setupCode(['ollama'])
    history.replaceState(null, '', `/explore?setup=${code}`)
    const { rerender } = render(<Providers><UrlEffects /></Providers>)
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/pack?c=${code}`))
    rerender(<Providers><UrlEffects /></Providers>)
    expect(router.replace).toHaveBeenCalledTimes(1)
    expect(readState().setup).toEqual([])
    expect(toast()).toBe('')
  })

  it('an invalid code also goes to the pack page, which shows the error', async () => {
    history.replaceState(null, '', '/?setup=nada')
    render(<Providers><UrlEffects /></Providers>)
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/pack?c=nada'))
  })

  it('on /pack itself: the URL is rewritten in place, without the router', async () => {
    const code = setupCode(['ollama'])
    history.replaceState(null, '', `/pack?setup=${code}`)
    render(<Providers><UrlEffects /></Providers>)
    await waitFor(() => expect(location.search).toBe(`?c=${code}`))
    expect(location.pathname).toBe('/pack')
    expect(router.replace).not.toHaveBeenCalled()
    expect(readState().setup).toEqual([])
  })
})

describe('shared links and the two addresses of the site (language.md R17, R18; shared-pack.md R7, R15)', () => {
  const code = setupCode(['ollama'])

  it('an old ?setup= link under /pt opens the pack page in Portuguese, with its other parameters', async () => {
    history.replaceState(null, '', `/pt/explore?setup=${code}&n=Ana`)
    render(<Providers address="pt"><UrlEffects /></Providers>)
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/pt/pack?c=${code}&n=Ana`))
  })

  it('on /pt/pack itself the old link is rewritten in place and stays under /pt', async () => {
    history.replaceState(null, '', `/pt/pack?setup=${code}`)
    render(<Providers address="pt"><UrlEffects /></Providers>)
    await waitFor(() => expect(location.search).toBe(`?c=${code}`))
    expect(location.pathname).toBe('/pt/pack')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('a whole link of either address pasted, with a setup or a profile, opens under the address of the page', () => {
    const profile = CURATED_PROFILES[0]!.code
    render(<Providers address="pt"><ImportCode /></Providers>)
    for (const c of [code, profile]) {
      for (const link of [`https://specialistagent.com.br/pack?c=${c}&n=Ana`, `https://specialistagent.com.br/pt/pack?c=${c}`, `https://specialistagent.com.br/?setup=${c}`]) {
        router.push.mockReset()
        fireEvent.change(screen.getByLabelText(PT.t('pk.codeL')), { target: { value: link } })
        fireEvent.click(screen.getByRole('button', { name: PT.t('pk.codeBtn') }))
        expect(router.push, link).toHaveBeenCalledWith(`/pt/pack?c=${encodeURIComponent(c)}`)
      }
    }
  })

  it('the link to send never has /pt: it opens in the language of whoever receives it', () => {
    stubClipboard(() => Promise.resolve())
    history.replaceState(null, '', '/pt/setup')
    act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
    render(<Providers address="pt"><MySetup /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar' }))
    expect((screen.getByLabelText('Link do setup') as HTMLInputElement).value).toBe(`${location.origin}/pack?c=${code}`)
  })
})

describe('paste field on the packs page (R8, R9, R17)', () => {
  it('a valid code opens on the shared pack page and clears the field; nothing goes into the setup yet', () => {
    render(<Providers><ImportCode /></Providers>)
    const field = screen.getByLabelText('Recebeu um código de setup?') as HTMLInputElement
    const code = setupCode(['ollama', 'comfyui-mcp'])
    fireEvent.change(field, { target: { value: code } })
    fireEvent.click(screen.getByRole('button', { name: 'Carregar' }))
    expect(router.push).toHaveBeenCalledWith(`/pack?c=${code}`)
    expect(field.value).toBe('')
    expect(readState().setup).toEqual([])
  })

  it('an invalid code shows import.bad and stays in the field', () => {
    render(<Providers><ImportCode /></Providers>)
    const field = screen.getByLabelText('Recebeu um código de setup?') as HTMLInputElement
    fireEvent.change(field, { target: { value: 'SA-!!!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Carregar' }))
    expect(toast()).toBe(PT.t('import.bad'))
    expect(field.value).toBe('SA-!!!')
    expect(readState().setup).toEqual([])
  })
})
