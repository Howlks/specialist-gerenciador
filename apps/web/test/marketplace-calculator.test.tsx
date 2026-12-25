// The /marketplace-calculator page (docs/specs/site/marketplace-calculator.md R1, R4 to R8).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { sitemapXml } from '@/features/files/public-files'
import { Footer } from '@/features/layout/Footer'
import { titleOf } from '@/features/layout/PageTitle'
import { CalculatorPage } from '@/features/marketplace-calculator/CalculatorPage'
import { createTranslator } from '@/lib/i18n/translate'
import { TEXTS } from '@/lib/i18n/texts'
import { CALCULATOR_ROUTE } from '@/lib/seo'
import { metadata } from '@/app/(site)/marketplace-calculator/page'
import { metadata as metadataPt } from '@/app/(site-pt)/pt/marketplace-calculator/page'
import { Providers } from './support'

const show = () =>
  render(
    <Providers>
      <CalculatorPage />
    </Providers>,
  )
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const text = (el: Element) => (el.textContent ?? '').replace(/\s/g, ' ')
/** The result; the page's notices have a status of their own. */
const status = () => within(screen.getByRole('region', { name: /Quanto sobra/ })).getByRole('status')
const rows = (region: RegExp) => Object.fromEntries([...screen.getByRole('region', { name: region }).querySelectorAll('dl > div')].map((d) => [text(d.querySelector('dt')!), text(d.querySelector('dd')!)]))

describe('the calculator', () => {
  it('Shopee: the official rate for the price, every line, and the lowest prices', () => {
    show()
    expect(text(status())).toBe('Falta preencher: Preço de venda (R$).')
    type(/^Preço de venda/, '59,90')
    type(/^Custo do produto/, '20')
    type(/^Embalagem/, '1,50')
    type(/^Imposto/, '4')
    type(/^Anúncios/, '5')
    expect(text(status())).toBe('Lucro por vendaR$ 16,5227,6% do preço')
    expect(rows(/Quanto sobra/)).toMatchObject({ Comissão: '- R$ 11,98', 'Valor fixo': '- R$ 4,50', 'Você recebe do marketplace': 'R$ 43,42', 'Produto e outros custos': '- R$ 21,50' })
    expect(rows(/Que preço cobrar/)['Para não ter prejuízo']).toMatch(/^R\$ 3\d,\d{2}$/)
    // Another price band changes the official rate by itself.
    type(/^Preço de venda/, '100')
    expect(rows(/Quanto sobra/)).toMatchObject({ Comissão: '- R$ 14,00', 'Valor fixo': '- R$ 20,00' })
  })

  it('every rate can be changed and put back; a wrong number is said and gives no result', () => {
    show()
    type(/^Preço de venda/, '50')
    type(/^Comissão/, '10')
    expect(rows(/Quanto sobra/).Comissão).toBe('- R$ 5,00')
    expect(document.body.textContent).toContain('Valor seu. O oficial é 20%.')
    fireEvent.click(screen.getByRole('button', { name: 'Usar o valor oficial: 20%' }))
    expect(rows(/Quanto sobra/).Comissão).toBe('- R$ 10,00')
    type(/^Custo do produto/, 'dez')
    expect(screen.getByLabelText(/^Custo do produto/).getAttribute('aria-invalid')).toBe('true')
    expect(text(status())).toBe('Digite um número, como 49,90.')
    type(/^Custo do produto/, '80')
    expect(text(status())).toContain('Prejuízo por venda')
  })

  it('Mercado Livre: asks for the category percent instead of guessing, and reads the shipping table', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Mercado Livre' }))
    type(/^Preço de venda/, '120')
    expect(text(status())).toBe('Falta preencher: Comissão (%).')
    expect(document.body.textContent).toContain('de 10% a 14%')
    fireEvent.change(screen.getByLabelText('Tipo de anúncio'), { target: { value: 'premium' } })
    expect(document.body.textContent).toContain('de 15% a 19%')
    type(/^Comissão/, '16')
    fireEvent.change(screen.getByLabelText('Peso com embalagem'), { target: { value: '2' } })
    expect(rows(/Quanto sobra/)).toMatchObject({ Comissão: '- R$ 19,20', Frete: '- R$ 19,05' })
    // Flex: the seller delivers, so the shipping is theirs to fill in.
    fireEvent.change(screen.getByLabelText('Entrega'), { target: { value: 'flex' } })
    expect(text(status())).toBe('Falta preencher: Frete que você paga (R$).')
    // The other marketplace keeps its own rates.
    fireEvent.click(screen.getByRole('button', { name: 'Shopee' }))
    expect(rows(/Quanto sobra/).Comissão).toBe('- R$ 16,80')
  })

  it('shows the official source and its date, and links to the pack', () => {
    show()
    const section = screen.getByRole('region', { name: 'De onde vêm as taxas' })
    expect(section.textContent).toContain('24 de dezembro de 2026')
    expect(section.textContent).toContain('vale desde 1 de outubro de 2026')
    expect(within(section).getByRole('link').textContent).toMatch(/\(abre numa nova aba\)$/)
    expect(within(section).getByRole('link').getAttribute('href')).toMatch(/^https:\/\/seller\.shopee\.com\.br\//)
    expect(screen.getByRole('link', { name: 'Ver o pack' }).getAttribute('href')).toBe('/packs/marketplace-product-listing')
  })

  it('nothing typed leaves the page', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    show()
    type(/^Preço de venda/, '50')
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
    const source = readFileSync(join(__dirname, '..', 'src', 'features', 'marketplace-calculator', 'CalculatorPage.tsx'), 'utf8')
    expect(source).not.toMatch(/fetch\(|localStorage|sendBeacon|useSaved/)
  })

  it('its titles, description, sitemap entry, footer link and texts in both languages', () => {
    expect(titleOf(CALCULATOR_ROUTE, createTranslator('en'), 'SA')).toBe('Profit calculator for Shopee and Mercado Livre · SA')
    expect(metadata.title).toBe('Profit calculator for Shopee and Mercado Livre')
    expect(metadata.description).toMatch(/^What is left from each sale/)
    expect(metadataPt.title).toBe('Calculadora de lucro para Shopee e Mercado Livre')
    expect(metadataPt.description).toMatch(/^Calcule o lucro/)
    for (const m of [metadata, metadataPt]) expect(String(m.description).length).toBeLessThanOrEqual(160)
    expect(sitemapXml('https://specialistagent.com.br', '2026-12-24')).toContain('<loc>https://specialistagent.com.br/marketplace-calculator</loc>')
    expect(sitemapXml('https://specialistagent.com.br', '2026-12-24')).toContain('<loc>https://specialistagent.com.br/pt/marketplace-calculator</loc>')
    render(
      <Providers>
        <Footer />
      </Providers>,
    )
    expect(screen.getByRole('link', { name: 'Calculadora de lucro' }).getAttribute('href')).toBe(CALCULATOR_ROUTE)
    for (const [k, v] of Object.entries(TEXTS)) if (k.startsWith('calc.')) expect((v as readonly string[]).every(Boolean), k).toBe(true)
  })
})
