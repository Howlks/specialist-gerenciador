// The recommended products on the site (docs/specs/site/recommended.md). The rule has its cases in
// packages/core/test/affiliates.test.ts; here are the data build, the page, the item, the pack, /support and the footer.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { readRecommendations } from '@specialist-agent/core/affiliates'
import { buildPublicConfig } from '@/lib/config'
import { ITEMS, itemById, packById } from '@/lib/catalog'
import { recommended } from '@/lib/i18n/texts/recommended'
import { RECOMMENDED_ROUTE, SITE_ROUTES } from '@/lib/seo'
import { changeState } from '@/lib/state'
import { Footer } from '@/features/layout/Footer'
import { titleOf } from '@/features/layout/PageTitle'
import type { Verdict, VerdictLevel } from '@/features/my-pc/verdict'
import { RELATED_MAX, relatedToItem } from '@/features/recommended/products'
import { Recommended } from '@/features/recommended/Recommended'
import { RelatedToItem, RelatedToPack } from '@/features/recommended/Related'
import { Support } from '@/features/support/Support'
import { buildAppFeed } from '../../../scripts/feed-app.mjs'
import { generateData, readInputs } from '../../../scripts/data.mjs'
import { EN, Providers } from './support'

const ROOT = join(__dirname, '..', '..', '..')
const real = JSON.parse(readFileSync(join(ROOT, 'data/affiliates.json'), 'utf8'))
const NOTICE = 'Link de afiliado: aviso de teste.'
const config = buildPublicConfig({ affiliates: { notice: NOTICE }, en: { affiliateNotice: 'Affiliate link: test notice.' } })
/** The real file with made-up ids in these programs and none in the others. */
const withIds = (...on: string[]) => ({
  ...real,
  programs: real.programs.map((p: { id: string; link: string }) => ({ ...p, affiliateId: !on.includes(p.id) ? '' : p.link === '{id}' ? `https://partner.example/${p.id}` : 'testcode-20' })),
})
const productsOf = (...on: string[]) => readRecommendations(withIds(...on)).products
const ALL: string[] = real.programs.map((p: { id: string }) => p.id)
const v = (k: VerdictLevel): Verdict => ({ k, t: '', d: '' })
const paid = (root: ParentNode) => [...root.querySelectorAll<HTMLAnchorElement>('a[rel*="sponsored"]')]
/** Every affiliate link has the exact rel and the notice in its own block (R4). */
const checkPaid = (root: ParentNode, notice = NOTICE) => {
  for (const a of paid(root)) {
    expect(a.rel).toBe('sponsored nofollow noopener')
    expect(a.parentElement!.textContent).toContain(notice)
  }
}

beforeEach(() => act(() => changeState((e) => ({ ...e, lang: 'pt' }))))

describe('the data build (R2)', () => {
  it('reads data/affiliates.json and stops on a problem', () => {
    const inputs = readInputs(ROOT)
    expect(inputs.affiliates).toEqual(real)
    const bad = { ...real, products: [{ ...real.products[0], items: ['nobody-here'] }] }
    expect(() => generateData({ ...inputs, affiliates: bad })).toThrow(/affiliates: product runpod: "items" cites "nobody-here"/)
  })
  it('the feed gets only the cloud GPU offer, never the Amazon tag (R10)', () => {
    expect(buildAppFeed({ config: {}, programs: withIds() }).affiliates).toEqual({ notice: '', noticeEn: '', cloud: { name: '', url: '' } })
    const feed = buildAppFeed({ config: {}, programs: withIds(...ALL) })
    expect(feed.affiliates.cloud).toEqual({ name: 'Runpod', url: 'https://runpod.io?ref=testcode-20' })
    expect(JSON.stringify(feed)).not.toContain('amazon')
  })
})

describe('/recommended', () => {
  it('with no id: plain links, no notice, no Amazon, and it says so (R3)', () => {
    const { container } = render(<Providers config={config}><Recommended products={productsOf()} /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Recomendados' })).toBeTruthy()
    expect(paid(container)).toEqual([])
    expect(container.textContent).not.toContain(NOTICE)
    expect(container.textContent).toContain('Hoje todos os links desta página são comuns')
    expect(container.querySelector('a[href*="amazon"]')).toBeNull()
    const link = screen.getByRole('link', { name: 'Ver Runpod (abre numa nova aba)' })
    expect([link.getAttribute('href'), link.getAttribute('rel')]).toEqual(['https://www.runpod.io', 'noopener'])
  })
  it('with every id: each link is marked and has the notice next to it; the Amazon sentence shows (R4, R9)', () => {
    const { container } = render(<Providers config={config}><Recommended products={productsOf(...ALL)} /></Providers>)
    expect(paid(container)).toHaveLength(real.products.length)
    checkPaid(container)
    expect(container.textContent).toContain('Como participante do Programa de Associados da Amazon, sou remunerado pelas compras qualificadas efetuadas.')
  })
  it('the order inside a group is the same with and without ids (R5)', () => {
    const names = (on: string[]) => {
      const r = render(<Providers config={config}><Recommended products={productsOf(...on).filter((p) => p.program !== 'amazon-br')} /></Providers>)
      const out = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
      r.unmount()
      return out
    }
    expect(names(['vast-ai', 'railway'])).toEqual(names([]))
  })
  it('the free projects of the catalog come before the products (R5)', () => {
    render(<Providers config={config}><Recommended /></Providers>)
    const region = screen.getByRole('region', { name: 'Automação' })
    const [first] = within(region).getAllByRole('link')
    expect(first!.getAttribute('href')).toBe('/items/n8n')
  })
  it('in English: English texts and no store that sells only in Brazil (R6)', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    const { container } = render(<Providers config={config}><Recommended products={productsOf(...ALL)} /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Recommended' })).toBeTruthy()
    expect(container.querySelector('a[href*="amazon"], a[href*="partner.example/hostinger"]')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Parts to run AI on your PC' })).toBeNull()
    checkPaid(container, 'Affiliate link: test notice.')
  })
  it('offers the form to suggest a product, in both languages, and says that it adds no affiliate link (R11)', () => {
    const go = 'https://github.com/Howlks/specialist-gerenciador/issues/new?template=suggest-product.yml'
    for (const [lang, name, promise] of [['pt', /Sugerir um produto no GitHub/, 'nunca acrescenta um link de afiliado'], ['en', /Suggest a product on GitHub/, 'never adds an affiliate link']] as const) {
      act(() => changeState((e) => ({ ...e, lang })))
      const { container, unmount } = render(<Providers config={config}><Recommended /></Providers>)
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(go)
      expect(container.textContent).toContain(promise)
      unmount()
    }
  })
  it('is in the sitemap routes, has its title and the footer link', () => {
    expect(SITE_ROUTES).toContain(RECOMMENDED_ROUTE)
    expect(titleOf(RECOMMENDED_ROUTE, EN, 'SA')).toBe('Recommended · SA')
    render(<Providers><Footer /></Providers>)
    expect(screen.getByRole('link', { name: 'Recomendados' }).getAttribute('href')).toBe('/recommended')
  })
})

describe('an item and a pack (R7)', () => {
  it('a heavy item gets a cloud GPU only when it does not run well', () => {
    const item = itemById('comfyui')!
    for (const k of ['ok', 'none', 'addon'] as const) expect(relatedToItem(item, k, productsOf())).toEqual([])
    const { container } = render(<Providers config={config}><RelatedToItem item={item} v={v('no')} products={productsOf('runpod')} /></Providers>)
    expect(screen.getByRole('complementary').textContent).toContain('Sem a máquina ideal?')
    expect(paid(container).map((a) => a.href)).toEqual(['https://runpod.io/?ref=testcode-20'])
    checkPaid(container)
    expect(screen.getByRole('link', { name: 'Ver Vast.ai (abre numa nova aba)' }).getAttribute('rel')).toBe('noopener')
  })
  it('the Amazon search asks for the memory of the item and keeps the tag', () => {
    const gpu = relatedToItem(itemById('comfyui')!, 'no', productsOf('amazon-br')).find((p) => p.program === 'amazon-br')!
    expect(gpu.url).toBe('https://www.amazon.com.br/s?k=placa+de+video+NVIDIA+RTX+12GB&tag=testcode-20')
  })
  it('an unrelated item shows nothing, and no item shows more than the limit', () => {
    const { container } = render(<Providers><RelatedToItem item={itemById('frontend-design')!} v={v('addon')} /></Providers>)
    expect(container.textContent).toBe('')
    for (const m of ITEMS) expect(relatedToItem(m, 'no', productsOf(...ALL)).length).toBeLessThanOrEqual(RELATED_MAX)
  })
  it('a pack shows the products that name it; another pack shows none', () => {
    const items = (id: string) => packById(id)!.mods.flatMap((m) => itemById(m) ?? [])
    const { unmount } = render(<Providers><RelatedToPack pack={packById('automacao')!} items={items('automacao')} /></Providers>)
    expect(screen.getByRole('complementary').textContent).toContain('n8n Cloud')
    unmount()
    const { container } = render(<Providers><RelatedToPack pack={packById('metodo')!} items={items('metodo')} /></Providers>)
    expect(container.textContent).toBe('')
  })
})

describe('/support (R8)', () => {
  it('lists only the affiliate links, marked, and leads to /recommended', () => {
    const { container } = render(<Providers config={config}><Support products={productsOf('runpod')} /></Providers>)
    expect(paid(container)).toHaveLength(1)
    const link = screen.getByRole('link', { name: 'Runpod' })
    expect(link.getAttribute('rel')).toBe('sponsored nofollow noopener')
    expect(link.closest('li')!.textContent).toMatch(/link de afiliado/)
    expect(container.textContent).toContain(NOTICE)
    expect(screen.getByRole('link', { name: 'Ver tudo o que recomendamos' }).getAttribute('href')).toBe('/recommended')
  })
})

it('the texts do not promise safety, in the site or in the data (R6)', () => {
  const texts = [...Object.values(recommended).flat(), ...JSON.stringify([real.needs, real.products]).split('"')]
  expect(texts.filter((t) => /segur[oa]s?\b|\bsafe\b|\bsecure\b/i.test(t))).toEqual([])
})
