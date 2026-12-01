'use client'
// Card for a catalog item: clicking opens the details drawer; "Plugar" puts it in My setup.
import type { ReactNode } from 'react'
import { STAR_THRESHOLD, advancedItem, type Item } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { Tag } from '@/components/Tag'
import { useDrawer } from '../drawer/DrawerProvider'
import { ItemMarks } from '../installed/ItemMarks'
import { VerdictRow } from '../my-pc/VerdictRow'
import { useVerdict } from '../my-pc/usePC'
import { SecuritySeal } from '../security/SecuritySeal'
import { useSetupActions } from '../setup/useSetup'
import { Cables } from './Cables'
import s from './ItemCard.module.css'

export function ItemTags({ item }: { item: Item }) {
  const T = useT()
  return (
    <>
      <Tag>{T.kindL(item.kind)}</Tag>
      {item.official ? <Tag tipo="oficial">{T.t('tag.official')}</Tag> : null}
      {item.house ? <Tag tipo="casa">{T.t('tag.house')}</Tag> : null}
      {item.gh.estrelas < STAR_THRESHOLD && <Tag tipo="novo">{T.t('tag.new')}</Tag>}
      {advancedItem(item) && <Tag tipo="avancado">{T.t('adv.tag')}</Tag>}
    </>
  )
}

export function ItemCard({ item }: { item: Item }) {
  const T = useT()
  const { setup } = useAppState()
  const { abrirItem } = useDrawer()
  const { alternar } = useSetupActions()
  const v = useVerdict()(item)
  const on = setup.includes(item.id)
  const name = T.nome(item)
  return (
    <article className={[s.cartao, on && s.ligado].filter(Boolean).join(' ')} onClick={() => abrirItem(item.id)}>
      <div className={s.topo}>
        <ItemTags item={item} />
        <button
          type="button"
          className={s.plug}
          aria-pressed={on}
          aria-label={T.t(on ? 'card.unplugAria' : 'card.plugAria', { x: name })}
          onClick={(e) => {
            e.stopPropagation()
            alternar(item.id)
          }}
        >
          <Icon nome={on ? 'check' : 'plug'} />
          {T.t(on ? 'card.plugged' : 'card.plug')}
        </button>
      </div>
      <button type="button" className={s.nome} onClick={(e) => (e.stopPropagation(), abrirItem(item.id))}>
        {name}
      </button>
      <div className={s.repo}>{item.repo}</div>
      <span className={s.fita}>{T.tx(item, 'sub')}</span>
      <p className={s.oque}>{T.tx(item, 'what')}</p>
      <Cables env={item.env} />
      <div className={s.numeros}>
        <span title={T.t('st.stars')}>
          <Icon nome="star" />
          {T.num(item.gh.estrelas)}
        </span>
        <span title={T.t('st.contrib')}>
          <Icon nome="people" />
          {item.gh.contribuidores}
        </span>
        <span title={T.t('st.updated')}>
          <Icon nome="clock" />
          {T.rel(item.gh.push)}
        </span>
      </div>
      <div className={s.pe}>
        <VerdictRow k={v.k} texto={v.t} dica={v.d} />
        <SecuritySeal item={item} />
      </div>
      <ItemMarks id={item.id} />
    </article>
  )
}

export function ItemGrid({ children }: { children: ReactNode }) {
  return <div className={s.grade}>{children}</div>
}
