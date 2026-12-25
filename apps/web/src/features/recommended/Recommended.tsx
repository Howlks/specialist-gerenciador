'use client'
// /recommended (site/recommended.md): paid products grouped by need, each with the free way first, by name and never by
// commission. Affiliate links carry the notice; a program with no id shows the plain link.
import { Button } from '@/components/Button'
import Link from '@/components/SiteLink'
import { itemById } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { itemRoute } from '@/lib/seo'
import { suggestProductUrl } from '../community/submit'
import { ProductLink } from './ProductLink'
import { amazonOn, inLanguage, NEEDS, PRODUCTS, type Recommendation } from './products'
import s from './Recommended.module.css'

function ProductCard({ product: p }: { product: Recommendation }) {
  const T = useT()
  const L = T.en ? 'en' : 'pt'
  return (
    <li className={s.card}>
      <h3>{p.name}</h3>
      <p>{p.what[L]}</p>
      <dl>
        {(['who', 'why', 'watch'] as const).map((k) => (
          <div key={k}>
            <dt>{T.t(`rec.${k}`)}</dt>
            <dd>{p[k][L]}</dd>
          </div>
        ))}
      </dl>
      <ProductLink product={p} />
    </li>
  )
}

/** `products` defaults to the site's list; the tests pass their own. */
export function Recommended({ products = PRODUCTS }: { products?: readonly Recommendation[] }) {
  const T = useT()
  const { community } = useConfig()
  const L = T.en ? 'en' : 'pt'
  const list = inLanguage(products, T.en)
  // A need with no product to show has no section.
  const needs = NEEDS.filter((n) => list.some((p) => p.need === n.id))
  return (
    <div className="screen">
      <header>
        <h1 className={s.title}>{T.t('title.recommended')}</h1>
        <p className={s.lede}>{T.t('rec.lead')}</p>
        <ul className={s.rules}>
          <li>{T.t('rec.rule1')}</li>
          <li>{T.t(list.some((p) => p.affiliate) ? 'rec.rule2' : 'rec.rule2none')}</li>
          <li>{T.t('rec.rule3')}</li>
        </ul>
        <p className="note">
          <a className="link" href={legalLink('transparency', T.lang)}>
            {T.t('supportPage.transp')}
          </a>
        </p>
      </header>
      <nav className={s.jump} aria-label={T.t('rec.jump')}>
        {needs.map((n) => (
          <a key={n.id} href={`#${n.id}`}>
            {n.name[L]}
          </a>
        ))}
      </nav>
      {needs.map((n) => {
        const free = n.free.flatMap((id) => itemById(id) ?? [])
        return (
          <section key={n.id} className={s.need} aria-labelledby={n.id}>
            <h2 id={n.id}>{n.name[L]}</h2>
            <p className="note">{n.intro[L]}</p>
            {free.length > 0 && (
              <p className={s.free}>
                <b>{T.t('rec.free')}</b>
                {free.map((m) => (
                  <Link key={m.id} href={itemRoute(m.id)}>
                    {T.name(m)}
                  </Link>
                ))}
              </p>
            )}
            <ul className={s.grid}>
              {list
                .filter((p) => p.need === n.id)
                .map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
            </ul>
          </section>
        )
      })}
      <section className={s.need} aria-labelledby="suggest-product">
        <h2 id="suggest-product">{T.t('rec.suggest')}</h2>
        <p className="note">{T.t('rec.suggestText')}</p>
        <div>
          <Button icon="github" href={suggestProductUrl(community.repository)} external rel="noopener noreferrer">
            {T.t('rec.suggestGo')}
          </Button>
        </div>
      </section>
      {!T.en && amazonOn(list) && <p className="note">{T.t('foot.amazon')}</p>}
    </div>
  )
}
