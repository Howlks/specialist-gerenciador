// Antes de cada arquivo de teste: localStorage limpo e o estado em memória esquecido.
import { afterEach, vi } from 'vitest'
import { cleanup, configure } from '@testing-library/react'
import { _recarregarEstado } from '@/lib/estado'

// Numa máquina ocupada, a tela demora mais que o 1 s padrão para mudar depois de uma resposta.
configure({ asyncUtilTimeout: 5000 })

afterEach(() => {
  cleanup()
  localStorage.clear()
  _recarregarEstado()
})

// O jsdom não tem matchMedia: as telas só leem, então basta responder "não".
if (!window.matchMedia) {
  window.matchMedia = (media: string) =>
    ({ matches: false, media, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }) as MediaQueryList
}

// Fora do Next não há roteador: as telas só precisam de push, replace e da rota atual.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
}))
