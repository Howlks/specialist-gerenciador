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
  const { afiliados: a } = useConfig()
  if (!item.env.includes('app') || !(v.k === 'no' || v.k === 'slow')) return null
  const links: { url: string; texto: string }[] = []
  if (a.nuvem.url) links.push({ url: a.nuvem.url, texto: T.t('afil.cloud') + (a.nuvem.nome ? ` (${a.nuvem.nome})` : '') })
  const q = T.en ? '' : partSearch(item)
  if (q && a.amazonTag) links.push({ url: `https://www.amazon.com.br/s?k=${encodeURIComponent(q)}&tag=${encodeURIComponent(a.amazonTag)}`, texto: T.t('afil.see', { x: q }) })
  else if (q && a.lojaPecas.url) links.push({ url: a.lojaPecas.url, texto: a.lojaPecas.nome ? T.t('afil.partsAt', { x: a.lojaPecas.nome }) : T.t('afil.parts') })
  if (!links.length) return null
  return (
    <div className={s.caixa}>
      <b>{T.t('afil.h')}</b>
      <span className="note">{T.t('afil.p')}</span>
      <div className="row-btns">
        {links.map((l) => (
          <Button key={l.url} tamanho="sm" icone="ext" href={l.url} externo rel="sponsored noopener">
            {l.texto}
          </Button>
        ))}
      </div>
      <span className={s.aviso}>{(T.en && a.avisoEn) || a.aviso || T.t('afil.default')}</span>
    </div>
  )
}
