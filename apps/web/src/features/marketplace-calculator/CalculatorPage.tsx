'use client'
// The /marketplace-calculator page (site/marketplace-calculator.md): the profit of one sale on Shopee or Mercado Livre.
// The rules are in core/marketplace-profit and the rates in data/marketplace-fees.json. Nothing typed leaves the page:
// no request, no storage, no measurement.
import { useState } from 'react'
import rawFees from '../../../../../data/marketplace-fees.json'
import { lowestPrice, officialRates, readNumber, sale, withOwn, type Costs, type FeeSource, type MarketplaceFees, type Rates, type SaleOptions } from '@specialist-agent/core/marketplace-profit'
import { packById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import { packRoute } from '@/lib/seo'
import { Button } from '@/components/Button'
import { Segmented } from '@/components/Segmented'
import s from './Calculator.module.css'

const FEES = rawFees as MarketplaceFees
const PACK = 'marketplace-product-listing'

type Market = SaleOptions['marketplace']
type Rate = keyof Rates
type Field = 'price' | 'product' | 'other' | 'tax' | 'ads' | 'target'
const RATE_LABEL: Record<Rate, Key> = { percent: 'calc.percent', fixed: 'calc.fixed', shipping: 'calc.shipping' }
const NO_RATES: Record<Rate, string> = { percent: '', fixed: '', shipping: '' }

export function CalculatorPage() {
  const T = useT()
  const [market, setMarket] = useState<Market>('shopee')
  const [form, setForm] = useState<Record<Field, string>>({ price: '', product: '', other: '', tax: '', ads: '', target: '20' })
  // The seller's own rates, per marketplace: changing the tab keeps them.
  const [own, setOwn] = useState<Record<Market, Record<Rate, string>>>({ shopee: NO_RATES, mercadolivre: NO_RATES })
  const [cpfExtra, setCpfExtra] = useState(false)
  const [type, setType] = useState<'classic' | 'premium'>('classic')
  const [delivery, setDelivery] = useState<'mercado' | 'flex'>('mercado')
  const [weight, setWeight] = useState(0)

  const locale = T.en ? 'en-US' : 'pt-BR'
  const money = (n: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'BRL' }).format(n)
  const plain = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n)
  const value = (k: Rate, n: number) => (k === 'percent' ? `${plain(n)}%` : money(n))

  const options: SaleOptions = market === 'shopee' ? { marketplace: 'shopee', cpfExtra } : { marketplace: 'mercadolivre', delivery, weight }
  const price = readNumber(form.price)
  const official = price ? officialRates(FEES, price, options) : null
  const mine: Rates = { percent: readNumber(own[market].percent), fixed: readNumber(own[market].fixed), shipping: readNumber(own[market].shipping) }
  const costs: Costs = { product: readNumber(form.product) ?? 0, other: readNumber(form.other) ?? 0, tax: readNumber(form.tax) ?? 0, ads: readNumber(form.ads) ?? 0 }
  const rates = official && withOwn(official, mine)
  const wrong = (raw: string) => raw.trim() !== '' && readNumber(raw) === null
  const anyWrong = Object.values(form).some(wrong) || Object.values(own[market]).some(wrong)
  const result = price && rates && !anyWrong ? sale(price, rates, costs) : null
  const missing = [
    ...(price ? [] : [T.t('calc.price')]),
    ...(price && rates ? (Object.keys(RATE_LABEL) as Rate[]).filter((k) => rates[k] === null).map((k) => T.t(RATE_LABEL[k])) : []),
  ]
  const target = readNumber(form.target) ?? 0
  const lowest = (margin: number) => {
    const p = anyWrong ? null : lowestPrice(FEES, options, mine, costs, margin)
    return p === null ? T.t('calc.minNone') : money(p)
  }
  // Without the category percent there is no price to give, and "no price gets there" would be wrong.
  const canPrice = !anyWrong && costs.product > 0 && (market === 'shopee' || (mine.percent !== null && (delivery === 'mercado' || mine.shipping !== null)))

  const input = (id: string, label: string, raw: string, onChange: (v: string) => void, hint?: string, extra?: React.ReactNode, placeholder?: string) => (
    <div className={s.field}>
      <label htmlFor={`calc-${id}`}>{label}</label>
      <input
        id={`calc-${id}`}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={raw}
        placeholder={placeholder}
        aria-invalid={wrong(raw) ? true : undefined}
        aria-describedby={wrong(raw) || hint ? `calc-${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {(wrong(raw) || hint) && (
        <p id={`calc-${id}-hint`} className={wrong(raw) ? s.error : 'note'}>
          {wrong(raw) ? T.t('calc.bad') : hint}
        </p>
      )}
      {extra}
    </div>
  )
  const field = (id: Field, label: Key, hint?: Key) => input(id, T.t(label), form[id], (v) => setForm((f) => ({ ...f, [id]: v })), hint && T.t(hint), undefined, id === 'price' || id === 'product' ? undefined : '0')
  const rate = (k: Rate) => {
    const raw = own[market][k]
    const set = (v: string) => setOwn((o) => ({ ...o, [market]: { ...o[market], [k]: v } }))
    const known = official?.[k] ?? null
    const range = FEES.mercadoLivre[type]
    const ask =
      k === 'percent' && market === 'mercadolivre'
        ? T.t('calc.fillPercent', { a: range.min, b: range.max })
        : k === 'shipping' && market === 'shopee'
          ? T.t('calc.shopeeShipping')
          : k === 'shipping' && delivery === 'flex'
            ? T.t('calc.fillFlex')
            : k === 'fixed' && official && known === null
              ? T.t('calc.fillFixed', { n: FEES.shopee.cpfExtra.unknownBelow })
              : undefined
    const typed = readNumber(raw) !== null
    const hint = ask ?? (known === null ? undefined : typed ? T.t('calc.own', { x: value(k, known) }) : T.t('calc.official'))
    const back = typed && known !== null && (
      <button type="button" className={s.back} onClick={() => set('')} aria-label={T.t('calc.useOfficialAria', { x: value(k, known) })}>
        {T.t('calc.useOfficial')}
      </button>
    )
    return <div key={`${market}-${k}`}>{input(k, T.t(RATE_LABEL[k]), raw, set, hint, back, known === null ? undefined : plain(known))}</div>
  }

  const weights = FEES.mercadoLivre.shippingWeights
  const weightLabel = (i: number) => {
    const a = i ? plain(weights[i - 1]!.upToKg!) : ''
    const top = weights[i]!.upToKg
    return top === null ? T.t('calc.weight.last', { a }) : i ? T.t('calc.weight.mid', { a, b: plain(top) }) : T.t('calc.weight.first', { b: plain(top) })
  }
  const sources: FeeSource[] = market === 'shopee' ? [FEES.shopee.commission] : [FEES.mercadoLivre.commission, delivery === 'flex' ? FEES.mercadoLivre.flex : FEES.mercadoLivre.shipping]
  const row = (label: Key, n: number, minus = true) => (
    <div className={s.row}>
      <dt>{T.t(label)}</dt>
      <dd>{minus && n > 0 ? `- ${money(n)}` : money(n)}</dd>
    </div>
  )

  return (
    <div className="screen">
      <div>
        <h1 className={s.title}>{T.t('calc.title')}</h1>
        <p className={s.lede}>{T.t('calc.lede')}</p>
      </div>
      <div>
        <Segmented<Market>
          label={T.t('calc.where')}
          value={market}
          onChange={setMarket}
          options={[
            { value: 'shopee', label: 'Shopee' },
            { value: 'mercadolivre', label: 'Mercado Livre' },
          ]}
        />
      </div>
      <div className={s.grid}>
        <form className={s.forms} onSubmit={(e) => e.preventDefault()} noValidate>
          <fieldset className={s.box}>
            <legend>{T.t('calc.saleH')}</legend>
            <div className={s.pair}>
              {field('price', 'calc.price')}
              {field('product', 'calc.product')}
              {field('other', 'calc.other')}
              {field('ads', 'calc.ads')}
              {field('tax', 'calc.tax', 'calc.taxHint')}
            </div>
          </fieldset>
          <fieldset className={s.box}>
            <legend>{T.t('calc.feesH')}</legend>
            {market === 'shopee' ? (
              <label className="check">
                <input type="checkbox" checked={cpfExtra} onChange={(e) => setCpfExtra(e.target.checked)} />
                <span>{T.t('calc.cpf', { n: FEES.shopee.cpfExtra.orders, d: FEES.shopee.cpfExtra.days })}</span>
              </label>
            ) : (
              <div className={s.pair}>
                <div className={s.field}>
                  <label htmlFor="calc-type">{T.t('calc.type')}</label>
                  <select id="calc-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
                    <option value="classic">{T.t('calc.classic')}</option>
                    <option value="premium">{T.t('calc.premium')}</option>
                  </select>
                </div>
                <div className={s.field}>
                  <label htmlFor="calc-delivery">{T.t('calc.delivery')}</label>
                  <select id="calc-delivery" value={delivery} onChange={(e) => setDelivery(e.target.value as typeof delivery)}>
                    <option value="mercado">{T.t('calc.delivery.mercado')}</option>
                    <option value="flex">{T.t('calc.delivery.flex')}</option>
                  </select>
                </div>
                {delivery === 'mercado' && (
                  <div className={s.field}>
                    <label htmlFor="calc-weight">{T.t('calc.weight')}</label>
                    <select id="calc-weight" value={weight} onChange={(e) => setWeight(Number(e.target.value))}>
                      {weights.map((_, i) => (
                        <option key={i} value={i}>
                          {weightLabel(i)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
            <div className={s.pair}>{(['percent', 'fixed', 'shipping'] as const).map(rate)}</div>
          </fieldset>
        </form>
        <div className={s.results}>
          <section className={s.box} aria-labelledby="calc-result">
            <h2 id="calc-result">{T.t('calc.resultH')}</h2>
            <div role="status">
              {result ? (
                <p className={s.total} data-loss={result.profit < 0 || undefined}>
                  <span>{T.t(result.profit < 0 ? 'calc.loss' : 'calc.profit')}</span>
                  <strong>{money(Math.abs(result.profit))}</strong>
                  <span>{T.t('calc.margin', { x: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(result.margin) })}</span>
                </p>
              ) : (
                <p className="note">{anyWrong ? T.t('calc.bad') : T.t('calc.missing', { x: missing.join(', ') })}</p>
              )}
            </div>
            {result && (
              <dl className={s.rows}>
                {row('calc.row.price', result.price, false)}
                {row('calc.row.commission', result.commission)}
                {row('calc.row.fixed', result.fixed)}
                {row('calc.row.shipping', result.shipping)}
                <div className={`${s.row} ${s.sum}`}>
                  <dt>{T.t('calc.row.received')}</dt>
                  <dd>{money(result.received)}</dd>
                </div>
                {row('calc.row.tax', result.tax)}
                {row('calc.row.ads', result.ads)}
                {row('calc.row.costs', result.costs)}
              </dl>
            )}
          </section>
          {canPrice && (
            <section className={s.box} aria-labelledby="calc-min">
              <h2 id="calc-min">{T.t('calc.minH')}</h2>
              {field('target', 'calc.target')}
              <dl className={s.rows}>
                <div className={s.row}>
                  <dt>{T.t('calc.min0')}</dt>
                  <dd>{lowest(0)}</dd>
                </div>
                <div className={`${s.row} ${s.sum}`}>
                  <dt>{T.t('calc.minTarget', { x: plain(target) })}</dt>
                  <dd>{lowest(target)}</dd>
                </div>
              </dl>
            </section>
          )}
        </div>
      </div>
      <section className={s.plain} aria-labelledby="calc-sources">
        <h2 id="calc-sources">{T.t('calc.sourcesH')}</h2>
        <p>{T.t('calc.checked', { date: T.data(FEES.checkedAt) })}</p>
        <ul>
          {sources.map((x) => (
            <li key={x.url}>
              <a href={x.url} target="_blank" rel="noopener noreferrer" lang="pt-BR">
                {x.title}
                <span className="sr"> {T.t('report.newTab')}</span>
              </a>
              {x.since && `, ${T.t('calc.since', { date: T.data(x.since) })}`}
            </li>
          ))}
        </ul>
        {market === 'mercadolivre' && <p>{T.t('calc.mlNote')}</p>}
        <p className="note">{T.t('calc.note')}</p>
      </section>
      {packById(PACK) && (
        <section className={s.plain} aria-labelledby="calc-pack">
          <h2 id="calc-pack">{T.t('calc.packH')}</h2>
          <p>{T.t('calc.packText')}</p>
          <div className="row-btns">
            <Button href={packRoute(PACK)}>{T.t('calc.packLink')}</Button>
          </div>
        </section>
      )}
    </div>
  )
}
