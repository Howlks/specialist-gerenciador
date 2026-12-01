// Before each test file: localStorage cleared and the in-memory state forgotten.
import { afterEach, vi } from 'vitest'
import { cleanup, configure } from '@testing-library/react'
import { _recarregarEstado } from '@/lib/estado'

// On a busy machine, the screen takes longer than the default 1 s to change after a response.
configure({ asyncUtilTimeout: 5000 })

afterEach(() => {
  cleanup()
  localStorage.clear()
  _recarregarEstado()
})

// jsdom has no matchMedia: the screens only read it, so answering "no" is enough.
if (!window.matchMedia) {
  window.matchMedia = (media: string) =>
    ({ matches: false, media, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }) as MediaQueryList
}

// Outside Next there is no router: the screens only need push, replace and the current route.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
}))
