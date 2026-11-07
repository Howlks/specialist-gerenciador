import { Kind, Stars, Tag } from '../../components/Badges'
import { Drawer } from '../../components/Drawer'
import { isAdvancedItem } from '../../lib/catalog'
import { installedIds, nameOf } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { CatalogDetails } from './CatalogDetails'
import { EntryDetails } from './EntryDetails'

/** Gaveta de detalhes de uma coisa instalada (key) ou de um item do catálogo (id). */
export function ItemDrawer() {
  const i18n = useI18n()
  const { t, tx, lab, fmtNum } = i18n
  const a = useActions()
  const target = useUi((s) => s.drawer)
  const entries = useUi((s) => s.scan.entries)
  const byId = useUi((s) => s.byId)
  const catalog = useUi((s) => s.catalog)
  if (!target) return null
  const e = 'key' in target ? entries.find((x) => x.key === target.key) || null : null
  const m = byId['id' in target ? target.id : e?.itemId || ''] || null
  if (!e && !m) return null
  const name = e ? nameOf(e, entries, byId, i18n) : tx(m, 'name')
  const kind = e ? e.kind : m!.kind
  const installed = !!m && installedIds(entries).has(m.id)
  const manageKey = !e && m ? entries.find((x) => x.itemId === m.id)?.key || null : null
  return (
    <Drawer
      key={'key' in target ? target.key : target.id}
      title={name}
      closeLabel={t('a.close')}
      onClose={a.closeDrawer}
      tags={
        <>
          <Kind kind={kind} label={kind === 'folder' ? t('k.folder') : lab('tipos', kind)} />
          {m?.official ? <Tag tone="official">{t('official')}</Tag> : null}
          {isAdvancedItem(m, catalog.pacotes) ? <Tag tone="risk">{t('adv.tag')}</Tag> : null}
          {e?.enabled === false && <Tag tone="off">{t('off')}</Tag>}
          {m && <Stars count={m.gh?.estrelas || 0} text={fmtNum(m.gh?.estrelas)} />}
        </>
      }
    >
      {e && <EntryDetails entry={e} hasItem={!!m} />}
      {m && <CatalogDetails item={m} installed={installed} manageKey={manageKey} />}
    </Drawer>
  )
}
