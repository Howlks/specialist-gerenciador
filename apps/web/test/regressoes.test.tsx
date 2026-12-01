// Bugs already fixed: each one has a test so it does not come back.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { mudarEstado } from '@/lib/estado'
import { TituloPagina, tituloDa } from '@/features/layout/TituloPagina'
import { Packs } from '@/features/packs/Packs'
import { EN, PT, Provedores } from './apoio'

const rota = vi.hoisted(() => ({ atual: '/explorar' }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => rota.atual,
}))

describe('título da aba', () => {
  it('segue o idioma em todas as páginas', () => {
    expect(tituloDa('/explorar', EN, 'Specialist Agent')).toBe('Explore · Specialist Agent')
    expect(tituloDa('/setup/', EN, 'Specialist Agent')).toBe('My setup · Specialist Agent')
    expect(tituloDa('/como-funciona', EN, 'SA')).toBe('How it works · SA')
    expect(tituloDa('/selo', EN, 'SA')).toBe('README badge · SA')
    expect(tituloDa('/apoie', EN, 'SA')).toBe('Support us · SA')
    expect(tituloDa('/explorar', PT, 'SA')).toBe('Explorar · SA')
    expect(tituloDa('/', EN, 'SA')).toBe('SA')
  })

  it('com ?lang=en a aba fica em inglês e volta quando o Next troca o <title>', async () => {
    act(() => mudarEstado((e) => ({ ...e, lang: 'en' })))
    document.title = 'Explorar · Specialist Agent'
    render(<Provedores><TituloPagina /></Provedores>)
    expect(document.title).toBe('Explore · Specialist Agent')
    document.title = 'Explorar · Specialist Agent'
    await act(() => new Promise((r) => setTimeout(r, 0)))
    expect(document.title).toBe('Explore · Specialist Agent')
  })
})

describe('botões PT e EN', () => {
  // jsdom does not compute layout: the test reads the CSS and checks the minimum size at every screen width.
  it('têm pelo menos 24 × 24 px', () => {
    const css = readFileSync(join(__dirname, '..', 'src', 'features', 'layout', 'SeletorIdioma.module.css'), 'utf8')
    const regras = [...css.matchAll(/\.idioma button\{([^}]*)\}/g)].map((m) => m[1]!)
    expect(regras.length).toBeGreaterThan(1)
    const px = (regra: string, prop: string) => Number(new RegExp(`(?:^|;)${prop}:([0-9]+)px`).exec(regra)?.[1] ?? NaN)
    expect(px(regras[0]!, 'min-height')).toBeGreaterThanOrEqual(24)
    for (const r of regras) {
      const largura = Number.isNaN(px(r, 'min-width')) ? px(regras[0]!, 'min-width') : px(r, 'min-width')
      expect(largura).toBeGreaterThanOrEqual(24)
      if (!Number.isNaN(px(r, 'min-height'))) expect(px(r, 'min-height')).toBeGreaterThanOrEqual(24)
    }
  })
})

describe('títulos das páginas', () => {
  /** Headings in page order: each one goes down at most one level and siblings do not become children. */
  const niveis = (raiz: ParentNode) => Array.from(raiz.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((h) => Number(h.tagName[1]))
  const saltos = (ns: number[]) => ns.filter((n, i) => n > (i ? ns[i - 1]! : 0) + 1)
  it('Packs: tema (h3) > pack (h4) > prévia e vídeos (h5), sem pular nível', () => {
    const { container } = render(<Provedores><Packs /></Provedores>)
    const ns = niveis(container)
    expect(ns[0]).toBe(1)
    expect(saltos(ns)).toEqual([])
    const pack = container.querySelector('article[id^="pack-"]')!
    expect(pack.querySelector('h4')).toBeTruthy()
    expect(pack.querySelector('h3')).toBeNull()
    expect(pack.querySelector('h5')).toBeTruthy()
  })
})

describe('alvos de toque', () => {
  // Standalone links and buttons (outside a sentence) at least 24 px tall, checked in the CSS.
  it('link, resumo que abre, título do cartão e menu das páginas legais', () => {
    const css = (...p: string[]) => readFileSync(join(__dirname, '..', 'src', ...p), 'utf8')
    const regra = (texto: string, seletor: string) => new RegExp(`(^|\n)${seletor.replace(/[.[\]]/g, '\$&')}\{[^}]*min-height:(2[4-9]|[3-9]\d)px`).test(texto)
    expect(regra(css('app', 'globals.css'), '.link')).toBe(true)
    expect(regra(css('app', 'globals.css'), 'summary')).toBe(true)
    expect(regra(css('features', 'catalogo', 'CartaoItem.module.css'), '.nome')).toBe(true)
    expect(regra(css('features', 'legal', 'LegalLayout.module.css'), '.nav a')).toBe(true)
  })
})
