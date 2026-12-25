// The help page (docs/specs/site/help-page.md): the routes to ask and to read, and the ways to reach the page.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Footer } from '@/features/layout/Footer'
import { ROUTES } from '@/features/layout/Header'
import { Help, PROBLEMS } from '@/features/help/Help'
import { HELP_ROUTE, SITE_ROUTES } from '@/lib/seo'
import { Providers } from './support'

const ROOT = join(__dirname, '..', '..', '..')

describe('help page', () => {
  it('R1: the menu and the footer link it, and it is in the sitemap', () => {
    expect(ROUTES.map((r) => r.href)).toContain(HELP_ROUTE)
    expect(SITE_ROUTES).toContain(HELP_ROUTE)
    render(<Providers><Footer /></Providers>)
    expect(screen.getByRole('link', { name: 'Ajuda' }).getAttribute('href')).toBe(HELP_ROUTE)
    expect(screen.getByRole('link', { name: 'Comunidade' }).getAttribute('href')).toBe('/community')
  })

  it('R2: the documentation, the discussions, the bug form and the private security report, each to a place that exists', () => {
    render(<Providers><Help /></Providers>)
    const box = screen.getByRole('region', { name: 'Fale com a gente' })
    const href = (name: RegExp) => within(box).getByRole('link', { name }).getAttribute('href')!
    const repo = 'https://github.com/Howlks/specialist-gerenciador'
    expect(href(/Abrir a documentação/)).toBe(`${repo}/blob/v3/docs/APP.pt-BR.md`)
    for (const doc of ['APP.md', 'APP.pt-BR.md']) expect(existsSync(join(ROOT, 'docs', doc))).toBe(true)
    expect(href(/Abrir as discussões/)).toBe(`${repo}/discussions`)
    expect(href(/formulário de erro/)).toBe(`${repo}/issues/new?template=bug.yml`)
    expect(existsSync(join(ROOT, '.github/ISSUE_TEMPLATE/bug.yml'))).toBe(true)
    expect(href(/aviso privado/)).toBe(`${repo}/security/advisories/new`)
    expect(href(/página de segurança/)).toBe('/pt/security')
  })

  it('R3: each install problem has its answer, and the questions of the home page come after', () => {
    render(<Providers><Help /></Providers>)
    const box = screen.getByRole('region', { name: 'Quando algo não instala' })
    expect(box.querySelectorAll('details')).toHaveLength(PROBLEMS.length)
    expect(screen.getByRole('region', { name: 'Perguntas frequentes' })).toBeTruthy()
  })
})
