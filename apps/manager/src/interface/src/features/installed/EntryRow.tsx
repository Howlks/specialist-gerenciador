import type { Entry } from '../../../../shared/types'
import { Kind, PrivateTag, Spinner, Tag } from '../../components/Badges'
import { BlockedTag } from '../../components/Blocked'
import { IconButton } from '../../components/Button'
import { StatusPill } from '../../components/StatusPill'
import { Switch } from '../../components/Switch'
import { Row, cell } from '../../components/Table'
import { securityLevel } from '../../lib/catalog'
import { cx } from '../../lib/format'
import { canUpdate, policyIds, sourceLine, statusOf, usageOf, versionText } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { PolicyTag } from '../team/Policy'

interface Props {
  entry: Entry
  name: string
  kindLabel: string
  busy: boolean
  /** Programs and folders tab: without the switch and uses cells (the table is lean). */
  lean?: boolean
}

/** A row of the installed list: enable and disable, status, usage and shortcuts. */
export function EntryRow({ entry: e, name, kindLabel, busy, lean }: Props) {
  const { t } = useI18n()
  const a = useActions()
  const scan = useUi((s) => s.scan)
  const usage = useUi((s) => s.usage?.[s.usageDays])
  const item = useUi((s) => (e.itemId ? s.byId[e.itemId] : undefined))
  const home = useUi((s) => s.paths.home)
  const u = usageOf(e, usage, scan.entries)
  const stop = (fn: () => void) => (ev: { stopPropagation(): void }) => {
    ev.stopPropagation()
    fn()
  }
  return (
    <Row off={e.enabled === false} onOpen={() => a.openEntry(e.key)}>
      {!lean && <div>{e.can.toggle && <Switch checked={e.enabled !== false} label={t('toggle', name)} busy={busy} onChange={() => void a.toggle(e.key)} />}</div>}
      <div className={cell.nm}>
        {/* Only the name is cut: the marks stay visible, and the full name goes in the title (R16). */}
        <b className={cell.marked}>
          <span className={cell.nmText} title={name}>
            {name}
          </span>
          {(securityLevel(item) === 'risk' || e.newer?.level === 'risk') && (
            <Tag tone="risk" title={t('security.tip.risk')}>
              {t('security.risk')}
            </Tag>
          )}
          {e.newer && <Tag tone="off">{t('newer.tag')}</Tag>}
          <PrivateTag of={item} />
          <BlockedTag ids={policyIds(e)} />
          <PolicyTag ids={policyIds(e)} />
          {e.enabled === false && <Tag tone="off">{t('off')}</Tag>}
          {busy && (
            <span style={{ color: 'var(--info)', display: 'inline-flex' }}>
              <Spinner size="sm" />
            </span>
          )}
        </b>
        <small title={sourceLine(e, t, home)}>{sourceLine(e, t, home)}</small>
      </div>
      <div>
        <Kind kind={e.kind} label={kindLabel} />
      </div>
      <div className={cx(cell.meta, cell.cver)} style={{ fontFamily: 'var(--mono)', fontSize: 12 }}>
        {versionText(e)}
      </div>
      <div>
        <StatusPill entry={e} />
      </div>
      {!lean && <div className={cell.uses}>{u ? u.uses ? <b>{u.uses}</b> : '0' : '—'}</div>}
      <div className={cell.acts}>
        {statusOf(scan, e) === 'update' && canUpdate(scan, e) && <IconButton icon="up" label={t('a.update')} disabled={busy} onClick={stop(() => void a.update([e.key]))} />}
        {e.path && e.can.open && <IconButton icon="folder" label={t('a.folder')} onClick={stop(() => a.open({ path: e.path || '' }))} />}
        <IconButton icon="dots" label={t('a.details')} onClick={stop(() => a.openEntry(e.key))} />
      </div>
    </Row>
  )
}
