'use client'
import type { Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { sealOf, securityTip } from './security'
import s from './SecuritySeal.module.css'

/** The seal of a card, a list line and the drawer's header: "Código não lido" takes the place of "Analisado" when nothing was read (R3). */
export function SecuritySeal({ item }: { item: Item }) {
  const T = useT()
  return sealOf(item).map((k) => {
    const unread = k === 'not-analyzed'
    const tip = unread ? T.t('security.labelTip.not-analyzed') : securityTip(item, T)
    return (
      <span key={k} className={[s.seal, k !== 'ok' && s[k]].filter(Boolean).join(' ')} data-seal={k} title={tip}>
        <Icon name={k === 'ok' ? 'shield' : 'shieldx'} />
        {T.t(unread ? 'security.label.not-analyzed' : `security.b.${k}`)}
        <span className="sr">. {tip}</span>
      </span>
    )
  })
}
