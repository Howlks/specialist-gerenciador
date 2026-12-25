// Profit of one sale on Shopee and Mercado Livre (docs/specs/site/marketplace-calculator.md). The rates come from
// data/marketplace-fees.json, read on the marketplaces' own pages; a rate they do not publish as one number is `null`
// here, and the seller fills it in. No node:* here: it runs in the browser, and nothing typed leaves it.

export interface FeeSource {
  title: string
  url: string
  /** The day the marketplace says the rule started; null when the page gives none. */
  since: string | null
}

export interface MarketplaceFees {
  version: number
  /** The day someone read every page below. */
  checkedAt: string
  shopee: {
    commission: FeeSource
    bands: { upTo: number | null; percent: number; fixed: number }[]
    /** Below this price the fixed part is half the price. */
    halfPriceBelow: number
    /** A seller without a company, over `orders` orders in `days` days, pays `fee` more per item; the page gives no number below `unknownBelow`. */
    cpfExtra: { fee: number; orders: number; days: number; unknownBelow: number }
  }
  mercadoLivre: {
    commission: FeeSource
    classic: { min: number; max: number }
    premium: { min: number; max: number }
    shipping: FeeSource
    shippingHalfPriceBelow: number
    shippingPrices: (number | null)[]
    shippingWeights: { upToKg: number | null; costs: number[] }[]
    flex: FeeSource
    flexBands: { upTo: number | null; fixed: number }[]
  }
}

export type SaleOptions =
  | { marketplace: 'shopee'; cpfExtra: boolean }
  /** `weight` is the row of `shippingWeights`. */
  | { marketplace: 'mercadolivre'; delivery: 'mercado' | 'flex'; weight: number }

/** What the marketplace takes from one sale. `null`: its page gives no single number, so the seller fills it in. */
export interface Rates {
  percent: number | null
  fixed: number | null
  shipping: number | null
}

export interface Costs {
  product: number
  /** Packaging and anything else paid per sale. */
  other: number
  /** Percent of the price. */
  tax: number
  /** Percent of the price: ads, coupons, affiliates. */
  ads: number
}

export interface Sale {
  price: number
  commission: number
  fixed: number
  shipping: number
  /** What the marketplace pays the seller. */
  received: number
  tax: number
  ads: number
  /** Product plus the other costs. */
  costs: number
  profit: number
  /** Profit as a percent of the price. */
  margin: number
}

/** The highest price the search for a minimum price tries. */
export const MAX_PRICE = 1_000_000

const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const inBand = <T extends { upTo: number | null }>(bands: readonly T[], price: number): T => bands.find((b) => b.upTo === null || price <= b.upTo) ?? bands[bands.length - 1]!

/** The official rates of a sale at this price. */
export function officialRates(fees: MarketplaceFees, price: number, o: SaleOptions): Rates {
  if (o.marketplace === 'shopee') {
    const s = fees.shopee
    const band = inBand(s.bands, price)
    const fixed = price < s.halfPriceBelow ? price / 2 : band.fixed
    if (!o.cpfExtra) return { percent: band.percent, fixed: cents(fixed), shipping: 0 }
    return { percent: band.percent, fixed: price < s.cpfExtra.unknownBelow ? null : cents(fixed + s.cpfExtra.fee), shipping: 0 }
  }
  const ml = fees.mercadoLivre
  // The percent depends on the category, and the page only gives the range.
  if (o.delivery === 'flex') return { percent: null, fixed: inBand(ml.flexBands, price).fixed, shipping: null }
  const column = ml.shippingPrices.findIndex((p) => p === null || price <= p)
  const row = ml.shippingWeights[o.weight] ?? ml.shippingWeights[0]!
  const cost = row.costs[column]!
  return { percent: null, fixed: 0, shipping: cents(price < ml.shippingHalfPriceBelow ? Math.min(cost, price / 2) : cost) }
}

/** The seller's own numbers over the official ones; a missing one keeps the official. */
export const withOwn = (official: Rates, own: Partial<Record<keyof Rates, number | null>>): Rates => ({
  percent: own.percent ?? official.percent,
  fixed: own.fixed ?? official.fixed,
  shipping: own.shipping ?? official.shipping,
})

/** The sale, each part rounded to cents; null while a rate is missing. */
export function sale(price: number, rates: Rates, costs: Costs): Sale | null {
  if (rates.percent === null || rates.fixed === null || rates.shipping === null || !(price > 0)) return null
  const commission = cents((price * rates.percent) / 100)
  const fixed = cents(rates.fixed)
  const shipping = cents(rates.shipping)
  const received = cents(price - commission - fixed - shipping)
  const tax = cents((price * costs.tax) / 100)
  const ads = cents((price * costs.ads) / 100)
  const own = cents(costs.product + costs.other)
  const profit = cents(received - tax - ads - own)
  return { price, commission, fixed, shipping, received, tax, ads, costs: own, profit, margin: (profit / price) * 100 }
}

/** The prices where an official rate changes: inside each stretch the profit is a straight line. */
function stretches(fees: MarketplaceFees, o: SaleOptions): [number, number][] {
  const s = fees.shopee
  const ml = fees.mercadoLivre
  const ends = o.marketplace === 'shopee' ? [s.halfPriceBelow - 0.01, s.cpfExtra.unknownBelow - 0.01, ...s.bands.map((b) => b.upTo)] : o.delivery === 'flex' ? ml.flexBands.map((b) => b.upTo) : ml.shippingPrices
  // Below R$ 19 the shipping is the lower of the table and half the price, so the line bends once more there.
  const row = o.marketplace === 'mercadolivre' && o.delivery === 'mercado' ? (ml.shippingWeights[o.weight] ?? ml.shippingWeights[0]!).costs[0]! * 2 : null
  const all = [...new Set([...ends, row].filter((e): e is number => e !== null && e > 0))].sort((a, b) => a - b)
  return [...all, MAX_PRICE].map((end, i) => [i ? cents(all[i - 1]! + 0.01) : 0.01, end])
}

/**
 * The lowest price whose profit is at least `margin` percent of it; 0 is the price that does not lose money. null when
 * a rate is missing or no price up to R$ 1,000,000 reaches it (the percents alone take too much).
 */
export function lowestPrice(fees: MarketplaceFees, o: SaleOptions, own: Partial<Record<keyof Rates, number | null>>, costs: Costs, margin = 0): number | null {
  const over = (p: number) => {
    const s = sale(p, withOwn(officialRates(fees, p, o), own), costs)
    return s && s.profit - (p * margin) / 100
  }
  for (const [lo, hi] of stretches(fees, o)) {
    if (lo > hi) continue
    const a = over(lo)
    const b = over(hi)
    if (a === null || b === null) continue
    if (a >= 0) return lo
    if (b < 0) continue
    // The rounding of each part moves the line by a few cents: start a little before and walk to the first price that passes.
    const guess = lo + ((hi - lo) * -a) / (b - a)
    for (let p = Math.max(lo, cents(guess - 0.1)); p <= hi; p = cents(p + 0.01)) if (over(p)! >= 0) return p
  }
  return null
}

/** A number as people type it: "1.234,56", "R$ 49,90", "49.90". null when it is not one, or is negative. */
export function readNumber(raw: string): number | null {
  const t = raw.replace(/R\$|%|\s/g, '')
  if (!t) return null
  const plain = t.includes(',') && t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  return /^\d{1,9}(\.\d+)?$/.test(plain) || /^\.\d+$/.test(plain) ? Number(plain) : null
}
