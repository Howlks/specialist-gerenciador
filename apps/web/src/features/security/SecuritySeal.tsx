'use client'
import type { Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { securityTip, securityLevel } from './security'
import s from './SecuritySeal.module.css'

export function SecuritySeal({ item }: { item: Item }) {
  const T = useT()
  const k = securityLevel(item)
  if (!k) return null
  const tip = securityTip(item, T)
  return (
    <span className={[s.seal, k !== 'ok' && s[k]].filter(Boolean).join(' ')} title={tip}>
      <Icon name={k === 'ok' ? 'shield' : 'shieldx'} />
      {T.t(`security.b.${k}`)}
      <span className="sr">. {tip}</span>
    </span>
  )
}
