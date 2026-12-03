// Advanced use: the risk warning of items and packs marked with "avancado" in the catalog.
// Appears in the item drawer, on the pack card and in the install plan, where the reading must be confirmed.
import type { CatalogItem, Pack } from '../../../../shared/catalog'
import { Icon } from '../../components/Icon'
import { advancedPacksOf, isAdvanced } from '../../lib/catalog'
import { useI18n, useUi } from '../../state/context'
import s from './Advanced.module.css'

/** The full warning of an item: the risk, the network (when it opens a port), the one of the advanced-use packs and the rule. */
export function AdvancedItemNotice({ item }: { item: CatalogItem }) {
  const { t, tx, ptx } = useI18n()
  const packs = advancedPacksOf(item.id, useUi((st) => st.catalog.pacotes))
  if (!isAdvanced(item) && !packs.length) return null
  const net = tx(item, 'rede')
  return (
    <div className={s.box} role="note" aria-label={t('adv.h')}>
      <Icon name="alert" />
      <div>
        <b>{t('adv.h')}</b>
        {isAdvanced(item) && <p>{tx(item, 'risco')}</p>}
        {packs.map((p) => (
          <p key={p.id}>
            <b>{ptx(p, 'name')}:</b> {ptx(p, 'risco')}
          </p>
        ))}
        {net && (
          <p>
            <b>{t('adv.net')}</b> {net}
          </p>
        )}
        <p className={s.foot}>{t('adv.foot')}</p>
      </div>
    </div>
  )
}

/** On the pack card: the risk of the pack and the names of the advanced-use items it has. */
export function AdvancedPackNotice({ pack, items }: { pack: Pack; items: CatalogItem[] }) {
  const { t, tx, ptx } = useI18n()
  const marked = items.filter(isAdvanced)
  if (!isAdvanced(pack) && !marked.length) return null
  return (
    <div className={s.box} role="note">
      <Icon name="alert" />
      <div>
        <b>{t('adv.h')}</b>
        {isAdvanced(pack) && <p>{ptx(pack, 'risco')}</p>}
        {marked.length > 0 && <p>{t('adv.items', marked.map((m) => tx(m, 'name')).join(', '))}</p>}
      </div>
    </div>
  )
}

/** In the plan: each warning, and the "li os avisos" box, which enables the install button. */
export function AdvancedPlanNotice({ items, packs, acked, onAck }: { items: CatalogItem[]; packs: Pack[]; acked: boolean; onAck: (v: boolean) => void }) {
  const { t, tx, ptx } = useI18n()
  if (!items.length && !packs.length) return null
  return (
    <div className={s.box} role="group" aria-labelledby="adv-plan-h">
      <Icon name="alert" />
      <div>
        <b id="adv-plan-h">{t('adv.h')}</b>
        <ul>
          {packs.map((p) => (
            <li key={'p:' + p.id}>
              <b>{ptx(p, 'name')}:</b> {ptx(p, 'risco')}
            </li>
          ))}
          {items.map((m) => (
            <li key={m.id}>
              <b>{tx(m, 'name')}:</b> {tx(m, 'risco')}
              {tx(m, 'rede') && (
                <>
                  {' '}
                  <b>{t('adv.net')}</b> {tx(m, 'rede')}
                </>
              )}
            </li>
          ))}
        </ul>
        <p className={s.foot}>{t('adv.foot')}</p>
        <label className={s.ack}>
          <input type="checkbox" checked={acked} onChange={(e) => onAck(e.currentTarget.checked)} />
          {t('adv.ack')}
        </label>
      </div>
    </div>
  )
}
