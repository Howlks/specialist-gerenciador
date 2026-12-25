// Profit of one sale on Shopee and Mercado Livre (docs/specs/site/marketplace-calculator.md R2 to R6).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { lowestPrice, officialRates, readNumber, sale, withOwn, type Costs, type MarketplaceFees, type SaleOptions } from '../src/marketplace-profit.ts'

const fees = JSON.parse(readFileSync(new URL('../../../data/marketplace-fees.json', import.meta.url), 'utf8')) as MarketplaceFees
const SHOPEE: SaleOptions = { marketplace: 'shopee', cpfExtra: false }
const CPF: SaleOptions = { marketplace: 'shopee', cpfExtra: true }
const ML: SaleOptions = { marketplace: 'mercadolivre', delivery: 'mercado', weight: 0 }
const FLEX: SaleOptions = { marketplace: 'mercadolivre', delivery: 'flex', weight: 0 }
const costs = (c: Partial<Costs> = {}): Costs => ({ product: 0, other: 0, tax: 0, ads: 0, ...c })

describe('the fee file', () => {
  it('has a source and a reading date for every rate, and a complete table', () => {
    expect(fees.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const ml = fees.mercadoLivre
    for (const s of [fees.shopee.commission, ml.commission, ml.shipping, ml.flex]) {
      expect(new URL(s.url).hostname).toMatch(/(^|\.)(shopee\.com\.br|mercadolivre\.com\.br)$/)
      expect(s.title).toBeTruthy()
    }
    for (const bands of [fees.shopee.bands, ml.flexBands]) expect(bands.at(-1)!.upTo).toBeNull()
    expect(ml.shippingPrices.at(-1)).toBeNull()
    expect(ml.shippingWeights).toHaveLength(30)
    expect(ml.shippingWeights.at(-1)!.upToKg).toBeNull()
    for (const w of ml.shippingWeights) {
      expect(w.costs).toHaveLength(ml.shippingPrices.length)
      // A heavier or dearer product never costs less to send: a digit read wrong breaks the order.
      expect([...w.costs].sort((a, b) => a - b)).toEqual(w.costs)
    }
    for (let i = 1; i < ml.shippingWeights.length; i++) ml.shippingWeights[i]!.costs.forEach((c, j) => expect(c).toBeGreaterThanOrEqual(ml.shippingWeights[i - 1]!.costs[j]!))
  })
})

describe('the official rates', () => {
  it('Shopee by price band, half the price below R$ 9, and the CPF extra', () => {
    const at = (p: number, o: SaleOptions = SHOPEE) => officialRates(fees, p, o)
    expect(at(79.99)).toEqual({ percent: 20, fixed: 4.5, shipping: 0 })
    expect(at(80)).toEqual({ percent: 14, fixed: 16, shipping: 0 })
    expect(at(100).fixed).toBe(20)
    expect(at(200).fixed).toBe(26)
    expect(at(5000).fixed).toBe(26)
    expect(at(8).fixed).toBe(4)
    expect(at(9).fixed).toBe(4.5)
    expect(at(50, CPF).fixed).toBe(7.5)
    expect(at(11.99, CPF).fixed).toBeNull()
  })
  it('Mercado Livre: the percent is never guessed, the shipping comes from weight and price', () => {
    const at = (p: number, o: SaleOptions = ML) => officialRates(fees, p, o)
    expect(at(50)).toEqual({ percent: null, fixed: 0, shipping: 8.15 })
    expect(at(79).shipping).toBe(12.95)
    expect(at(1000, { ...ML, weight: 6 } as SaleOptions).shipping).toBe(29.25)
    expect(at(8).shipping).toBe(4)
    expect(at(18).shipping).toBe(5.65)
    expect(at(50, FLEX)).toEqual({ percent: null, fixed: 7.75, shipping: null })
    expect(at(79, FLEX).fixed).toBe(0)
  })
})

describe('the sale', () => {
  it('every part in cents, adding up', () => {
    const s = sale(59.9, officialRates(fees, 59.9, SHOPEE), costs({ product: 20, other: 1.5, tax: 4, ads: 5 }))!
    expect(s).toMatchObject({ commission: 11.98, fixed: 4.5, received: 43.42, tax: 2.4, ads: 3, costs: 21.5, profit: 16.52 })
    expect(s.margin).toBeCloseTo(27.58, 2)
  })
  it('no result while a rate is missing; the own number wins', () => {
    const official = officialRates(fees, 100, ML)
    expect(sale(100, official, costs())).toBeNull()
    expect(sale(100, withOwn(official, { percent: 12 }), costs())!.received).toBe(73.05)
    expect(sale(100, withOwn(official, { percent: 12, shipping: 0 }), costs())!.received).toBe(88)
    expect(sale(0, withOwn(official, { percent: 12 }), costs())).toBeNull()
  })
})

describe('the lowest price', () => {
  const cases: [string, SaleOptions, Parameters<typeof withOwn>[1], Costs, number][] = [
    ['Shopee, no loss', SHOPEE, {}, costs({ product: 20, other: 1.5, tax: 4 }), 0],
    ['Shopee, 20% margin across bands', SHOPEE, {}, costs({ product: 45, tax: 6 }), 20],
    ['Shopee CPF, cheap product', CPF, {}, costs({ product: 1 }), 0],
    ['Mercado Livre, no loss', ML, { percent: 12 }, costs({ product: 30, tax: 4 }), 0],
    ['Mercado Livre, below R$ 19', ML, { percent: 12 }, costs({ product: 2 }), 0],
    ['Flex with own delivery', FLEX, { percent: 16, shipping: 9 }, costs({ product: 60 }), 10],
  ]
  it.each(cases)('%s: passes there and at no lower price', (_name, o, own, c, margin) => {
    const over = (p: number) => {
      const s = sale(p, withOwn(officialRates(fees, p, o), own), c)
      return s ? s.profit - (p * margin) / 100 : null
    }
    const p = lowestPrice(fees, o, own, c, margin)!
    expect(over(p)).toBeGreaterThanOrEqual(0)
    let first = 0
    for (let q = 1; q <= p * 100 + 1 && !first; q++) if ((over(q / 100) ?? -1) >= 0) first = q / 100
    // Rounding to cents may let a price a few cents below pass too.
    expect(p - first).toBeLessThanOrEqual(0.1)
  })
  it('null when a rate is missing or the percents take everything', () => {
    expect(lowestPrice(fees, ML, {}, costs({ product: 10 }))).toBeNull()
    expect(lowestPrice(fees, SHOPEE, {}, costs({ product: 10, tax: 50, ads: 40 }))).toBeNull()
  })
})

describe('numbers as people type them', () => {
  it.each([['1.234,56', 1234.56], ['R$ 49,90', 49.9], ['49.90', 49.9], ['1,234.56', 1234.56], ['12%', 12], ['0,5', 0.5], ['', null], ['-5', null], ['abc', null], ['1e9', null]] as const)('%s', (raw, n) => expect(readNumber(raw)).toBe(n))
})
