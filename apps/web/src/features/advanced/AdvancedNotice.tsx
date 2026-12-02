'use client'
// Advanced use: the risk warning for items and packs marked "avancado" in the catalog.
// Shows in the item drawer, on the pack card and in the My setup install panel, always before installing.
import { Fragment } from 'react'
import { isAdvancedEntry, advancedItem, advancedPacksOf, type Item, type Pack } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { Notice } from '@/components/Notice'
import { useDrawer } from '../drawer/DrawerProvider'
import s from './AdvancedNotice.module.css'

/** The full warning for an item: the risk, the network (when it opens a port), the one for advanced-use packs and the rule. */
export function AdvancedNotice({ item }: { item: Item }) {
  const T = useT()
  const packs = advancedPacksOf(item.id)
  if (!isAdvancedEntry(item) && !packs.length) return null
  const network = T.tx(item, 'rede')
  return (
    <Notice tipo="no">
      <div className={s.corpo} role="note" aria-label={T.t('adv.h')}>
        <b>{T.t('adv.h')}</b>
        {isAdvancedEntry(item) && <p>{T.tx(item, 'risco')}</p>}
        {packs.map((p) => (
          <p key={p.id}>
            <b>{T.tx(p, 'name')}:</b> {T.tx(p, 'risco')}
          </p>
        ))}
        {network && (
          <p>
            <b>{T.t('adv.net')}</b> {network}
          </p>
        )}
        <p className="note">{T.t('adv.foot')}</p>
      </div>
    </Notice>
  )
}

function Links({ itens }: { itens: Item[] }) {
  const T = useT()
  const { abrirItem } = useDrawer()
  return itens.map((m, i) => (
    <Fragment key={m.id}>
      {i > 0 && ', '}
      <button type="button" className="link" onClick={() => abrirItem(m.id)}>
        {T.nome(m)}
      </button>
    </Fragment>
  ))
}

/** On the pack card: the pack's risk (when it is advanced use) and the marked items it has. */
export function AdvancedPackNotice({ pack, itens }: { pack: Pack; itens: Item[] }) {
  const T = useT()
  const checked = itens.filter(isAdvancedEntry)
  if (!isAdvancedEntry(pack) && !checked.length) return null
  return (
    <Notice tipo="no">
      <div className={s.corpo}>
        <b>{T.t('adv.h')}</b>
        {isAdvancedEntry(pack) && <p>{T.tx(pack, 'risco')}</p>}
        {checked.length > 0 && (
          <p>
            <Rich texto={T.t('adv.items')} pecas={{ x: <Links itens={checked} /> }} />
          </p>
        )}
      </div>
    </Notice>
  )
}

/** In the My setup install panel: the list of advanced-use items, with the link to each one's warning. */
export function AdvancedSetupNotice({ itens }: { itens: Item[] }) {
  const T = useT()
  const checked = itens.filter(advancedItem)
  if (!checked.length) return null
  return (
    <Notice tipo="no">
      <Rich texto={T.t('adv.setup')} pecas={{ x: <Links itens={checked} /> }} />
    </Notice>
  )
}
