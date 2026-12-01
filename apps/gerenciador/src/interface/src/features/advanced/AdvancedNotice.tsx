// Uso avançado: o aviso de risco de itens e packs marcados com "avancado" no catálogo.
// Aparece na gaveta do item, no cartão do pack e no plano de instalação, onde é preciso confirmar a leitura.
import type { CatalogItem, Pack } from '../../../../shared/catalog'
import { Icon } from '../../components/Icon'
import { advancedPacksOf, isAdvanced } from '../../lib/catalog'
import { useI18n, useUi } from '../../state/context'
import s from './Advanced.module.css'

/** O aviso completo de um item: o risco, a rede (quando ele abre uma porta), o dos packs de uso avançado e a regra. */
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

/** No cartão do pack: o risco do pack e os nomes dos itens de uso avançado que ele tem. */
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

/** No plano: cada aviso, e a caixa "li os avisos", que libera o botão de instalar. Item sem a marca própria mostra só a rede. */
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
              <b>{tx(m, 'name')}:</b> {isAdvanced(m) && tx(m, 'risco')}
              {tx(m, 'rede') && (
                <>
                  {isAdvanced(m) && ' '}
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
