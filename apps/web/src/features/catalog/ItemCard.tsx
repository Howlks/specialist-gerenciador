'use client'
// Card for a catalog item: clicking opens the details drawer; "Adicionar" puts it in My setup; the link at the bottom goes to the item page,
// and "Comparar" beside it marks the item to compare (site/compare-items.md R1).
import Link from '@/components/SiteLink'
import type { ReactNode } from 'react'
import { STAR_THRESHOLD, advancedItem, type Item } from '@/lib/catalog'
import { itemRoute } from '@/lib/seo'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { Tag } from '@/components/Tag'
import { useDrawer } from '../drawer/DrawerProvider'
import { ItemMarks } from '../installed/ItemMarks'
import { VerdictRow } from '../my-pc/VerdictRow'
import { useVerdict } from '../my-pc/usePC'
import { SecuritySeal } from '../security/SecuritySeal'
import { blockedReason } from '../security/security'
import { useSetupActions } from '../setup/useSetup'
import { CompareToggle } from '../compare/CompareToggle'
import { Cables } from './Cables'
import s from './ItemCard.module.css'

export function ItemTags({ item }: { item: Item }) {
  const T = useT()
  return (
    <>
      <Tag>{T.kindL(item.kind)}</Tag>
      {item.official ? <Tag kind="official">{T.t('tag.official')}</Tag> : null}
      {item.house ? <Tag kind="house">{T.t('tag.house')}</Tag> : null}
      {item.gh.stars < STAR_THRESHOLD && <Tag kind="new">{T.t('tag.new')}</Tag>}
      {advancedItem(item) && <Tag kind="advanced">{T.t('adv.tag')}</Tag>}
    </>
  )
}

/**
 * "Adicionar" / "No setup": puts the item in My setup or takes it out. Curation blocked it (security-phase-2 R13): the
 * button says so and is disabled; one already in the setup can come out. The card and the compare page use it.
 */
export function PlugButton({ item }: { item: Item }) {
  const T = useT()
  const { setup } = useAppState()
  const { toggle } = useSetupActions()
  const on = setup.includes(item.id)
  const name = T.name(item)
  const reason = blockedReason(item, T)
  const locked = !!reason && !on
  return (
    <button
      type="button"
      className={s.plug}
      aria-pressed={on}
      aria-label={locked ? `${name}: ${reason}` : T.t(on ? 'card.unplugAria' : 'card.plugAria', { x: name })}
      title={locked ? reason : undefined}
      disabled={locked}
      onClick={(e) => {
        e.stopPropagation()
        toggle(item.id)
      }}
    >
      <Icon name={locked ? 'x' : on ? 'check' : 'plug'} />
      {locked ? T.t('security.label.blocked') : T.t(on ? 'card.plugged' : 'card.plug')}
    </button>
  )
}

export function ItemCard({ item }: { item: Item }) {
  const T = useT()
  const { setup } = useAppState()
  const { openItem } = useDrawer()
  const v = useVerdict()(item)
  const on = setup.includes(item.id)
  const name = T.name(item)
  return (
    <article className={[s.card, on && s.on].filter(Boolean).join(' ')} onClick={() => openItem(item.id)}>
      <div className={s.top}>
        <ItemTags item={item} />
        <PlugButton item={item} />
      </div>
      <button type="button" data-open="" className={s.name} onClick={(e) => (e.stopPropagation(), openItem(item.id))}>
        {name}
      </button>
      <div className={s.repo}>{item.repo}</div>
      <span className={s.ribbon}>{T.tx(item, 'sub')}</span>
      <p className={s.what}>{T.tx(item, 'what')}</p>
      <Cables env={item.env} />
      <div className={s.numbers}>
        <span title={T.t('st.stars')}>
          <Icon name="star" />
          {T.num(item.gh.stars)}
        </span>
        <span title={T.t('st.contrib')}>
          <Icon name="people" />
          {item.gh.contributors}
        </span>
        <span title={T.t('st.updated')}>
          <Icon name="clock" />
          {T.rel(item.gh.push)}
        </span>
      </div>
      <div className={s.pe}>
        <VerdictRow k={v.k} text={v.t} hint={v.d} />
        <SecuritySeal item={item} />
      </div>
      <ItemMarks id={item.id} />
      <div className={s.foot}>
        {/* The item's own page; the rest of the card opens the drawer. No prefetch: a grid shows dozens of cards. */}
        <Link className={s.page} href={itemRoute(item.id)} prefetch={false} onClick={(e) => e.stopPropagation()} aria-label={T.t('dr.pageAria', { x: name })}>
          {T.t('dr.page')}
          <Icon name="chevron" />
        </Link>
        <CompareToggle item={item} />
      </div>
    </article>
  )
}

export function ItemGrid({ children }: { children: ReactNode }) {
  return <div className={s.grid}>{children}</div>
}
