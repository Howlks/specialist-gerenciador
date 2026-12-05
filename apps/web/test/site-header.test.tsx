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
import { TopNotice } from '@/features/layout/TopNotice'
import { noticeScript } from '@/features/layout/notice-script'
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

const withSupport = buildPublicConfig({ apoio: { githubSponsors: 'fulano' } })

describe('site header', () => {
  it('the row has the sections, the tools, the GitHub link and a menu button that controls the menu sheet', () => {
    render(<Providers config={withSupport}><Header /></Providers>)
    const row = screen.getByRole('navigation', { name: 'Seções' })
    expect(within(row).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(ROUTES.map((r) => r.href))
    expect(screen.getByRole('link', { name: /Specialist Agent no GitHub/ }).getAttribute('target')).toBe('_blank')
    const btn = screen.getByRole('button', { name: 'Abrir o menu' })
    expect(btn.getAttribute('aria-haspopup')).toBe('dialog')
    expect(btn.getAttribute('aria-controls')).toBe(MENU_ID)
    expect(btn.getAttribute('aria-expanded')).toBe('false')
  })

  it('the menu: sections, language, PC, account, GitHub and support; a section closes it', () => {
    const restore = dialogs()
    try {
      render(<Providers config={withSupport}><Header /></Providers>)
      const btn = screen.getByRole('button', { name: 'Abrir o menu' })
      fireEvent.click(btn)
      const sheet = screen.getByRole('dialog', { name: 'Menu' })
      expect(sheet.id).toBe(MENU_ID)
      expect(btn.getAttribute('aria-expanded')).toBe('true')
      expect(btn.getAttribute('aria-label')).toBe('Fechar o menu')
      const nav = within(sheet).getByRole('navigation')
      expect(within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(ROUTES.map((r) => r.href))
      expect(within(nav).getByRole('link', { name: 'Início' }).getAttribute('aria-current')).toBe('page')
      expect(within(sheet).getByText('Idioma')).toBeTruthy()
      expect(within(sheet).getByText('Meu PC')).toBeTruthy()
      expect(within(sheet).getByRole('link', { name: /Specialist Agent no GitHub/ })).toBeTruthy()
      expect(within(sheet).getByRole('button', { name: 'Apoiar' })).toBeTruthy()
      const explore = within(nav).getByRole('link', { name: 'Explorar' })
      explore.addEventListener('click', (e) => e.preventDefault())
      fireEvent.click(explore)
      expect(btn.getAttribute('aria-expanded')).toBe('false')
      expect(btn.getAttribute('aria-label')).toBe('Abrir o menu')
    } finally {
      restore()
    }
  })

  it('the saved-setup count shows on the menu button too', () => {
    changeState((e) => ({ ...e, setup: [ITEMS[0]!.id] }))
    render(<Providers><Header /></Providers>)
    expect(within(screen.getByRole('button', { name: 'Abrir o menu' })).getByText('1')).toBeTruthy()
  })
})

describe('top notice', () => {
  it('is in the generated HTML, so it never pushes the page down after hydration', () => {
    const html = renderToString(<Providers><TopNotice /></Providers>)
    expect(html).toContain('Gratuito e de código aberto.')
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
