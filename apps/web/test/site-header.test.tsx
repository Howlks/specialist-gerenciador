// The site header (docs/specs/site/site-header.md) and the top notice (docs/specs/site/legal-pages.md): one slim row with a
// menu sheet for the tools and, on a phone, the sections; the notice is in the generated HTML and hidden before the first
// paint for whoever closed it.
import { renderToString } from 'react-dom/server'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ITEMS } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { changeState, readState } from '@/lib/state'
import { STATE_KEY } from '@/lib/storage'
import { Header, MENU_ID, ROUTES } from '@/features/layout/Header'
import { MAIN_ID, SkipLink } from '@/features/layout/SkipLink'
import { TopNotice } from '@/features/layout/TopNotice'
import { noticeScript } from '@/features/layout/notice-script'
import { scriptValue } from '@/lib/inline-script'
import { Providers } from './support'

/** jsdom has no <dialog> methods: an open attribute is enough. */
function dialogs(): () => void {
  const proto = HTMLDialogElement.prototype as { showModal?: () => void; close?: () => void }
  const { showModal, close } = proto
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
  return () => {
    if (showModal) proto.showModal = showModal
    else delete proto.showModal
    if (close) proto.close = close
    else delete proto.close
  }
}

const withSupport = buildPublicConfig({ funding: { githubSponsors: 'fulano' }, account: { googleClientIdWeb: 'teste.apps.googleusercontent.com' } }, {}, { stars: 1284, forks: 97 })

/** The text on screen: without what only screen readers get. */
function seen(el: Element): string {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('.sr').forEach((n) => n.remove())
  return copy.textContent ?? ''
}

describe('skip link (site-header.md R9)', () => {
  it('moves the focus to the content without touching the address', () => {
    render(
      <Providers>
        <SkipLink />
        <Header />
        <main id={MAIN_ID} tabIndex={-1} />
      </Providers>,
    )
    const link = screen.getByRole('link', { name: 'Pular para o conteúdo' })
    expect(document.querySelector('a, button')).toBe(link)
    const before = location.href
    fireEvent.click(link)
    expect(document.activeElement?.id).toBe(MAIN_ID)
    expect(location.href).toBe(before)
  })
})

describe('site header', () => {
  it('the row has the logo, the sections, the short sign-in and a menu button that controls the menu sheet; the other tools are in the menu', () => {
    render(<Providers config={withSupport}><Header /></Providers>)
    const row = screen.getByRole('navigation', { name: 'Seções' })
    // No "Início" in the row: the logo is the link to the home page, marked as the current page there (R3, R4).
    expect(within(row).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(ROUTES.map((r) => r.href).filter((h) => h !== '/' && h !== '/help'))
    const logo = screen.getByRole('link', { name: 'Specialist Agent, início' })
    expect(logo.getAttribute('href')).toBe('/')
    expect(logo.getAttribute('aria-current')).toBe('page')
    // Support, language, PC and GitHub are not in the row: they live in the menu at every width (R4).
    expect(screen.queryByRole('button', { name: 'Apoiar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'PT (Português)' })).toBeNull()
    expect(screen.queryByRole('button', { name: /meu PC/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /^GitHub:/ })).toBeNull()
    const signIn = screen.getByRole('button', { name: 'Entrar com Google' })
    expect(signIn.textContent).toBe('Entrar')
    expect(signIn.getAttribute('title')).toBe('Entrar com Google')
    // The name is the word on the button, so a voice command that says it reaches it.
    const btn = screen.getByRole('button', { name: 'Menu' })
    expect(btn.hasAttribute('aria-label')).toBe(false)
    expect(btn.getAttribute('aria-haspopup')).toBe('dialog')
    expect(btn.getAttribute('aria-controls')).toBe(MENU_ID)
    expect(btn.getAttribute('aria-expanded')).toBe('false')
  })

  it('the menu: sections, language, PC, account, GitHub and support; a section closes it', () => {
    const restore = dialogs()
    try {
      render(<Providers config={withSupport}><Header /></Providers>)
      const btn = screen.getByRole('button', { name: 'Menu' })
      fireEvent.click(btn)
      const sheet = screen.getByRole('dialog', { name: 'Menu' })
      expect(sheet.id).toBe(MENU_ID)
      expect(btn.getAttribute('aria-expanded')).toBe('true')
      const nav = within(sheet).getByRole('navigation')
      expect(within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(ROUTES.map((r) => r.href))
      expect(within(nav).getByRole('link', { name: 'Início' }).getAttribute('aria-current')).toBe('page')
      expect(within(sheet).getByText('Idioma')).toBeTruthy()
      expect(within(sheet).getByText('Meu PC')).toBeTruthy()
      expect(within(sheet).getByText('Conta')).toBeTruthy()
      expect(within(sheet).getByRole('button', { name: 'Entrar com Google' })).toBeTruthy()
      const gh = within(sheet).getByRole('link', { name: /^GitHub: Specialist Agent, 1\.284 estrelas e 97 forks\./ })
      expect(gh.getAttribute('target')).toBe('_blank')
      expect(seen(gh)).toMatch(/^GitHub1,3\smil97$/)
      expect(within(sheet).getByRole('button', { name: 'Apoiar' })).toBeTruthy()
      const explore = within(nav).getByRole('link', { name: 'Explorar' })
      explore.addEventListener('click', (e) => e.preventDefault())
      fireEvent.click(explore)
      expect(btn.getAttribute('aria-expanded')).toBe('false')
    } finally {
      restore()
    }
  })

  it('signed in, the account row of the menu links to /account (account-page.md R3)', () => {
    const restore = dialogs()
    try {
      // a stored session whose access expired: the account shows with no request
      localStorage.setItem('sa-account', JSON.stringify({ user: { id: '42', email: 'ana@exemplo.com', name: 'Ana' }, accessToken: 'tok', expiresAt: 0 }))
      render(<Providers config={withSupport}><Header /></Providers>)
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
      const sheet = screen.getByRole('dialog', { name: 'Menu' })
      const link = within(sheet).getByRole('link', { name: 'Minha conta: ana@exemplo.com' })
      expect(link.getAttribute('href')).toBe('/account')
      expect(seen(link)).toBe('AMinha conta')
      expect(within(sheet).queryByRole('button', { name: 'Entrar com Google' })).toBeNull()
    } finally {
      restore()
    }
  })

  it('the saved-setup count shows on the menu button too, and is read out with its meaning', () => {
    changeState((e) => ({ ...e, setup: [ITEMS[0]!.id] }))
    render(<Providers><Header /></Providers>)
    const btn = screen.getByRole('button', { name: 'Menu, 1 no setup' })
    expect(seen(btn)).toBe('Menu1')
  })

  it('in the menu, the PC pill and the language buttons are named from their text (my-pc-and-verdict.md R24, language.md R6)', () => {
    const restore = dialogs()
    try {
      changeState((e) => ({ ...e, pc: { os: 'win', brand: 'nvidia', vram: '12', ram: '32', disk: '200', gpu: 'RTX 3060', lap: 0, note: '', src: 'manual' } }))
      const { unmount } = render(<Providers><Header /></Providers>)
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
      const sheet = screen.getByRole('dialog', { name: 'Menu' })
      const pill = within(sheet).getByRole('button', { name: /^RTX 3060 · 12 GB, meu PC: configurar$/ })
      expect(seen(pill)).toBe('RTX 3060 · 12 GB')
      expect(within(sheet).getByRole('button', { name: 'PT (Português)' }).getAttribute('aria-pressed')).toBe('true')
      expect(within(sheet).getByRole('button', { name: 'EN (English)' }).getAttribute('aria-pressed')).toBe('false')
      unmount()
      changeState((e) => ({ ...e, pc: { ...e.pc, brand: '', vram: '', gpu: '', src: '' } }))
      render(<Providers><Header /></Providers>)
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
      expect(seen(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('button', { name: 'Configurar meu PC' }))).toBe('Configurar meu PC')
    } finally {
      restore()
    }
  })
})

describe('top notice', () => {
  it('is in the generated HTML, in English like the rest of it, so it never pushes the page down after hydration', () => {
    const html = renderToString(<Providers><TopNotice /></Providers>)
    expect(html).toContain('Free and open source.')
  })

  it('for whoever closed it, the script before the first paint marks the page so the CSS hides it', () => {
    const root = document.documentElement
    try {
      new Function(noticeScript())()
      expect(root.classList.contains('notice-ok')).toBe(false)
      localStorage.setItem(STATE_KEY, JSON.stringify({ notice: true }))
      new Function(noticeScript())()
      expect(root.classList.contains('notice-ok')).toBe(true)
      root.classList.remove('notice-ok')
      localStorage.setItem(STATE_KEY, '{not json')
      expect(() => new Function(noticeScript())()).not.toThrow()
      expect(root.classList.contains('notice-ok')).toBe(false)
    } finally {
      root.classList.remove('notice-ok')
    }
  })

  it('the scripts before the first paint carry values that cannot close the script tag or end a line (R16)', () => {
    const line = String.fromCharCode(0x2028)
    const paragraph = String.fromCharCode(0x2029)
    const value = ['</script><script>x()</script><!--', `a${line}b${paragraph}c`]
    const out = scriptValue(value)
    expect(out).not.toMatch(/[<>]/)
    expect(out.includes(line) || out.includes(paragraph)).toBe(false)
    expect(JSON.parse(out)).toEqual(value)
    expect(new Function(`return ${out}`)()).toEqual(value)
    expect(noticeScript()).toContain(JSON.stringify(STATE_KEY))
  })

  it('"Entendi" closes it and it stays closed', () => {
    const { unmount } = render(<Providers><TopNotice /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
    expect(screen.queryByText(/Gratuito e de código aberto/)).toBeNull()
    expect(readState().notice).toBe(true)
    unmount()
    render(<Providers><TopNotice /></Providers>)
    expect(screen.queryByText(/Gratuito e de código aberto/)).toBeNull()
  })
})
