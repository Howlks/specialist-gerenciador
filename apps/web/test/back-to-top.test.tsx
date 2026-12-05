// "Voltar ao topo": shows after about one screen of scroll (while going back up, or at the end of the page), scrolls to
// the top (instantly with reduced motion) and moves the focus to the page heading.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BackToTop } from '@/features/layout/BackToTop'
import { changeState } from '@/lib/state'
import { Providers } from './support'

function Page({ lang }: { lang?: 'pt' | 'en' }) {
  return (
    <Providers>
      <main>
        <h1>Explorar</h1>
      </main>
      <BackToTop lang={lang} />
    </Providers>
  )
}

/** Moves the page to `y` (jsdom does not scroll) and tells the listeners. */
function scrollPage(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  act(() => {
    window.dispatchEvent(new Event('scroll'))
  })
}

// While hidden it is aria-hidden, so it has no accessible name: look it up by its label.
const button = (name = 'Voltar ao topo') => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
const shown = () => button().hasAttribute('data-shown')

describe('Back to top', () => {
  const scrollTo = vi.fn()
  const original = { scrollTo: window.scrollTo, matchMedia: window.matchMedia, scrollY: Object.getOwnPropertyDescriptor(window, 'scrollY') }
  beforeEach(() => {
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 20000, configurable: true })
  })
  afterEach(() => {
    window.scrollTo = original.scrollTo
    window.matchMedia = original.matchMedia
    scrollTo.mockReset()
    if (original.scrollY) Object.defineProperty(window, 'scrollY', original.scrollY)
    else delete (window as { scrollY?: number }).scrollY
    delete (document.documentElement as { scrollHeight?: number }).scrollHeight
  })

  it('stays out of the way at the top and while reading down; shows going back up or at the end (R1, R2)', () => {
    render(<Page />)
    expect(shown()).toBe(false)
    expect(button().getAttribute('aria-hidden')).toBe('true')
    expect(button().tabIndex).toBe(-1)
    scrollPage(3000)
    expect(shown()).toBe(false)
    scrollPage(2900)
    expect(shown()).toBe(true)
    expect(screen.getByRole('button', { name: 'Voltar ao topo' })).toBe(button())
    expect(button().tabIndex).toBe(0)
    scrollPage(400)
    expect(shown()).toBe(false)
    scrollPage(20000 - window.innerHeight)
    expect(shown()).toBe(true)
  })

  it('has its name in Portuguese and in English (R3)', () => {
    const { unmount } = render(<Page />)
    expect(button('Voltar ao topo').getAttribute('title')).toBe('Voltar ao topo')
    unmount()
    const legal = render(<Page lang="en" />)
    expect(button('Back to top').getAttribute('title')).toBe('Back to top')
    legal.unmount()
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Page />)
    expect(button('Back to top')).toBeTruthy()
  })

  it('scrolls smoothly to the top and moves the focus to the page heading (R4)', () => {
    render(<Page />)
    scrollPage(3000)
    scrollPage(2900)
    fireEvent.click(button())
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(document.activeElement).toBe(h1)
    expect(h1.getAttribute('tabindex')).toBe('-1')
  })

  it('jumps without animation with reduced motion (R4)', () => {
    window.matchMedia = (media: string) => ({ ...original.matchMedia(media), matches: media.includes('reduce') })
    render(<Page />)
    scrollPage(3000)
    scrollPage(2900)
    fireEvent.click(button())
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
  })
})
