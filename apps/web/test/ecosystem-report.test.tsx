// The ecosystem report pages (docs/specs/operations/ecosystem-report.md R4, R5, R7 to R9), with a made-up report.
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { EcosystemReportList, EcosystemReportPage } from '@/features/ecosystem/EcosystemReport'
import { sitemapXml } from '@/features/files/public-files'
import { Footer } from '@/features/layout/Footer'
import { titleOf } from '@/features/layout/PageTitle'
import { ECOSYSTEM_REPORTS } from '@/lib/ecosystem.server'
import { ecosystem } from '@/lib/i18n/texts/ecosystem'
import { ITEMS } from '@/lib/catalog'
import { changeState } from '@/lib/state'
import data from '../../../data/ecosystem-reports.json'
import { REPORT } from './ecosystem-fixture'
import { PT, Providers } from './support'

afterEach(() => {
  cleanup()
  changeState((s) => ({ ...s, lang: 'pt' }))
})

const textOf = (node: React.ReactNode) => render(<Providers>{node}</Providers>).container.textContent ?? ''

describe('a report', () => {
  it('shows the summary, the coverage per kind, the levels, the patterns, the change and the limits', () => {
    const text = textOf(<EcosystemReportPage report={REPORT} />)
    for (const part of ['4º trimestre de 2026', 'Resumo escrito por uma pessoa.', 'Um padrão não prova má intenção', '8 dos 10 projetos', '5 por inteiro e 3 em parte', 'A revisão da curadoria mudou o resultado de 1 projeto.', '1 desses projetos tinha sido marcado com risco', 'Tem código escondido', '2 melhoraram e 1 pioraram', 'As regras da leitura mudaram', 'Ele não roda o código'])
      expect(text, part).toContain(part)
    expect(text).not.toContain('{')
  })

  it('says when the readings are of more than one version of the rules, with how many projects each (R2, R8)', () => {
    const one = textOf(<EcosystemReportPage report={REPORT} />)
    expect(one).toContain('regras versão 4')
    expect(one).not.toContain('Nem todos os projetos foram lidos com a mesma versão')
    cleanup()
    const mixed = textOf(<EcosystemReportPage report={{ ...REPORT, rules: [{ version: 4, items: 1 }, { version: 6, items: 9 }] }} />)
    expect(mixed).toContain('mesma versão das regras (versão 4: 1 projeto; versão 6: 9 projetos)')
    expect(mixed).not.toContain('regras versão')
  })

  it('counts a good level with no code read under the seal the cards show (R8)', () => {
    const { container } = render(<Providers><EcosystemReportPage report={REPORT} /></Providers>)
    const count = (name: string) => [...container.querySelectorAll('tr')].find((r) => r.querySelector('th')?.textContent === name)?.querySelector('td')?.textContent
    expect([count('Analisado'), count('Revise antes'), count('Risco'), count('Código não lido')]).toEqual(['6', '2', '1', '1'])
  })

  it('names no project of the catalog', () => {
    const { container } = render(<Providers><EcosystemReportPage report={REPORT} /></Providers>)
    expect([...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/pt/security'])
    for (const m of ITEMS.filter((x) => x.repo.includes('/'))) expect(container.textContent).not.toContain(m.repo)
  })
})

describe('what is published', () => {
  it('only a published report reaches the pages, without the level of each item', () => {
    expect(ECOSYSTEM_REPORTS.map((r) => r.quarter)).toEqual(data.reports.filter((r) => r.published).map((r) => r.quarter))
    expect(JSON.stringify(ECOSYSTEM_REPORTS)).not.toContain('"seals"')
  })

  it('without one the list says so, the footer has no link and the sitemap leaves the page out', () => {
    expect(textOf(<EcosystemReportList quarters={[]} />)).toContain('Nenhum relatório publicado ainda.')
    cleanup()
    const footer = (report: boolean) => {
      const { container } = render(<Providers><Footer report={report} /></Providers>)
      const found = !!container.querySelector('a[href="/report"]')
      cleanup()
      return found
    }
    expect([footer(false), footer(true)]).toEqual([false, true])
    expect(sitemapXml('https://site.example', '2026-12-20')).not.toContain('/report')
    const map = sitemapXml('https://site.example', '2026-12-20', [], ['2026-Q4'])
    for (const page of ['/report', '/pt/report', '/report/2026-Q4', '/pt/report/2026-Q4']) expect(map).toContain(`<loc>https://site.example${page}</loc>`)
  })

  it('the tab title has the quarter', () => {
    expect(titleOf('/report/2026-Q4', PT, 'SA')).toBe('Relatório do ecossistema 2026-Q4 · SA')
    expect(titleOf('/report', PT, 'SA')).toBe('Relatório do ecossistema · SA')
  })
})

it('the texts exist in both languages and never say seguro, segura, safe or secure (R9)', () => {
  for (const [key, [pt, en]] of Object.entries(ecosystem) as [string, [string, string]][]) {
    expect(pt && en, key).toBeTruthy()
    expect(`${pt} ${en}`, key).not.toMatch(/\bsegur[oa]s?\b|\bsafe\b|\bsecure\b/i)
  }
})
