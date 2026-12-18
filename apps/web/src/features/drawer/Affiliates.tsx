'use client'
// When a program does not run (or runs at the limit): cloud GPU and the missing part, with the affiliate notice.
// The parts store and Amazon are Brazilian: in English only the cloud shows.
import type { Item } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import type { Verdict } from '../my-pc/verdict'
import s from './Affiliates.module.css'

function partSearch(m: Item): string {
  const r = m.req
  if (!r.r) return ''
  return (r.gpu === 'any' ? 'placa de vídeo ' : 'placa de vídeo NVIDIA RTX ') + r.r + 'GB'
}

export function Affiliates({ item, v }: { item: Item; v: Verdict }) {
  const T = useT()
  const { affiliates: a } = useConfig()
  if (!item.env.includes('app') || !(v.k === 'no' || v.k === 'slow')) return null
  const links: { url: string; text: string }[] = []
  if (a.cloud.url) links.push({ url: a.cloud.url, text: T.t('affiliate.cloud') + (a.cloud.name ? ` (${a.cloud.name})` : '') })
  const q = T.en ? '' : partSearch(item)
  if (q && a.amazonTag) links.push({ url: `https://www.amazon.com.br/s?k=${encodeURIComponent(q)}&tag=${encodeURIComponent(a.amazonTag)}`, text: T.t('affiliate.see', { x: q }) })
  else if (q && a.partsStore.url) links.push({ url: a.partsStore.url, text: a.partsStore.name ? T.t('affiliate.partsAt', { x: a.partsStore.name }) : T.t('affiliate.parts') })
  if (!links.length) return null
  return (
    <div className={s.box}>
      <b>{T.t('affiliate.h')}</b>
      <span className="note">{T.t('affiliate.p')}</span>
      <div className="row-btns">
        {links.map((l) => (
          <Button key={l.url} size="sm" icon="ext" href={l.url} external rel="sponsored noopener">
            {l.text}
          </Button>
        ))}
      </div>
      <span className={s.notice}>{(T.en && a.noticeEn) || a.notice || T.t('affiliate.default')}</span>
    </div>
  )
}
