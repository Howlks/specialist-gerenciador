'use client'
import type { Item } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Icone } from '@/components/Icone'
import { dicaSeg, nivelSeg } from './seguranca'
import s from './SeloSeguranca.module.css'

export function SeloSeguranca({ item }: { item: Item }) {
  const T = useT()
  const k = nivelSeg(item)
  if (!k) return null
  const dica = dicaSeg(item, T)
  return (
    <span className={[s.selo, k !== 'ok' && s[k]].filter(Boolean).join(' ')} title={dica}>
      <Icone nome={k === 'ok' ? 'shield' : 'shieldx'} />
      {T.t(`seg.b.${k}`)}
      <span className="sr">. {dica}</span>
    </span>
  )
}
