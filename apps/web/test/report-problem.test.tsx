// "Reportar problema" on the item and pack pages (docs/specs/site/report-problem.md).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { itemById, packById } from '@/lib/catalog'
import { share } from '@/lib/i18n/texts/share'
import { changeState } from '@/lib/state'
import { ItemPage } from '@/features/items/ItemPage'
import { PackPage } from '@/features/packs/PackPage'
import { reportUrl } from '@/features/share/ReportProblem'
import { Providers } from './support'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

const ROOT = join(__dirname, '..', '..', '..')
const form = readFileSync(join(ROOT, '.github/ISSUE_TEMPLATE/report.yml'), 'utf8')
const link = () => screen.getByRole('link', { name: /^Reportar problema/ })
const params = (href: string) => new URL(href).searchParams

describe('the report link (R1, R2)', () => {
  it('opens the report form with the title and the page field filled in, on the site\'s own domain', () => {
    const url = new URL(reportUrl('Howlks/specialist-gerenciador', 'https://specialistagent.com.br/', '/items/superpowers', 'Superpowers'))
    expect(url.origin + url.pathname).toBe('https://github.com/Howlks/specialist-gerenciador/issues/new')
    expect(url.searchParams.get('template')).toBe('report.yml')
    expect(url.searchParams.get('title')).toBe('Report · Problema: Superpowers')
    expect(url.searchParams.get('pagina')).toBe('https://specialistagent.com.br/items/superpowers')
    // A repository outside the "owner/repo" shape falls back to the project's; no site falls back to the public one.
    expect(reportUrl('not a repo', '', '/packs/agencia', 'X')).toMatch(/^https:\/\/github\.com\/Howlks\/specialist-gerenciador\/issues\/new\?/)
    expect(params(reportUrl('a/b', '', '/packs/agencia', 'X')).get('pagina')).toBe('https://specialistagent.com.br/packs/agencia')
  })

  it('the form has the fields the link fills and the problems the page names', () => {
    expect(form).toMatch(/^title: "Report · Problema: "$/m)
    expect(form).toMatch(/^labels: \[report\]$/m)
    expect(form).toMatch(/^\s+id: pagina$/m)
    for (const p of ['Não instala', 'Não funciona depois de instalado', 'Parece perigoso', 'Informação errada na página']) expect(form).toContain(p)
    expect(form).toContain('SECURITY.md')
  })
})

describe('on the pages (R1, R3)', () => {
  it('the item page ends with the link, in a new tab without referrer, with the item\'s catalog name', () => {
    render(<Providers><ItemPage id="superpowers" /></Providers>)
    expect(screen.getByText('Este item não instala, não funciona ou parece perigoso?')).toBeTruthy()
    const a = link()
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    expect(params(a.getAttribute('href')!).get('title')).toBe(`Report · Problema: ${itemById('superpowers')!.name}`)
    expect(params(a.getAttribute('href')!).get('pagina')).toMatch(/\/items\/superpowers$/)
    expect(a.closest('article')!.lastElementChild!.contains(a)).toBe(true)
  })

  it('the pack page ends with the link too', () => {
    render(<Providers><PackPage id="agencia" /></Providers>)
    expect(screen.getByText('Este pack não instala, não funciona ou parece perigoso?')).toBeTruthy()
    expect(params(link().getAttribute('href')!).get('title')).toBe(`Report · Problema: ${packById('agencia')!.name}`)
    expect(params(link().getAttribute('href')!).get('pagina')).toMatch(/\/packs\/agencia$/)
  })

  it('in English', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><ItemPage id="superpowers" /></Providers>)
    expect(screen.getByRole('link', { name: /^Report a problem/ })).toBeTruthy()
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  })

  it('the new texts exist in both languages and do not promise safety', () => {
    const texts = Object.entries(share).filter(([k]) => k.startsWith('report.'))
    expect(texts.length).toBe(4)
    for (const [, [pt, en]] of texts) expect(`${pt} ${en}`).not.toMatch(/segur[oa]|\bsafe\b|\bsecure\b/i)
  })
})
