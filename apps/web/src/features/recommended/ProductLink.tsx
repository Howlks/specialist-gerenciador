'use client'
// The button of a recommended product. An affiliate link always has the visible notice under it and
// `rel="sponsored nofollow noopener"`; without an id it is a plain link with neither (site/recommended.md R3, R4).
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import type { Recommendation } from './products'
import s from './Recommended.module.css'

export const AFFILIATE_REL = 'sponsored nofollow noopener'

/** The affiliate notice in the page language: the config's text or the default, never empty. */
export function useAffiliateNotice(): string {
  const T = useT()
  const { affiliates: a } = useConfig()
  return (T.en && a.noticeEn) || a.notice || T.t('affiliate.default')
}

export function ProductLink({ product }: { product: Recommendation }) {
  const T = useT()
  const notice = useAffiliateNotice()
  return (
    <div className={s.go}>
      <Button size="sm" icon="ext" href={product.url} external rel={product.affiliate ? AFFILIATE_REL : 'noopener'} aria-label={T.t(product.affiliate ? 'rec.openAffiliate' : 'rec.open', { x: product.name })}>
        {T.t('rec.visit', { x: product.name })}
      </Button>
      {product.affiliate && <span className={s.notice}>{notice}</span>}
    </div>
  )
}
