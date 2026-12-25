'use client'
// The few recommended products that relate to an item or a pack, inside its page and drawer (site/recommended.md R7).
import Link from '@/components/SiteLink'
import type { Item, Pack } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { RECOMMENDED_ROUTE } from '@/lib/seo'
import { useVerdict } from '../my-pc/usePC'
import type { Verdict } from '../my-pc/verdict'
import { ProductLink } from './ProductLink'
import { inLanguage, PRODUCTS, relatedToItem, relatedToPack, type Recommendation } from './products'
import s from './Recommended.module.css'

function Related({ list }: { list: readonly Recommendation[] }) {
  const T = useT()
  if (!list.length) return null
  const wontRun = list.every((p) => p.when === 'wont-run')
  return (
    <aside className={s.related} aria-label={T.t('rec.related')}>
      <b>{T.t(wontRun ? 'rec.wontRun' : 'rec.related')}</b>
      <ul>
        {list.map((p) => (
          <li key={p.id}>
            <span className="note">{T.en ? p.what.en : p.what.pt}</span>
            <ProductLink product={p} />
          </li>
        ))}
      </ul>
      <Link className="link" href={RECOMMENDED_ROUTE}>
        {T.t('rec.more')}
      </Link>
    </aside>
  )
}

/** `products` defaults to the site's list; the tests pass their own. */
export function RelatedToItem({ item, v, products = PRODUCTS }: { item: Item; v: Verdict; products?: readonly Recommendation[] }) {
  const T = useT()
  return <Related list={relatedToItem(item, v.k, inLanguage(products, T.en))} />
}

export function RelatedToPack({ pack, items, products = PRODUCTS }: { pack: Pack; items: readonly Item[]; products?: readonly Recommendation[] }) {
  const T = useT()
  const verdictOf = useVerdict()
  return (
    <Related
      list={relatedToPack(
        pack,
        items.map((item) => ({ item, k: verdictOf(item).k })),
        inLanguage(products, T.en),
      )}
    />
  )
}
