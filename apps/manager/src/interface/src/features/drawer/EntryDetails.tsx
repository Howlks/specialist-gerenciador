import type { Entry, ItemStatus } from '../../../../shared/types'
import { ActionsRow, Facts, Note, PathText } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { StatusPill, statusHint } from '../../components/StatusPill'
import { cx } from '../../lib/format'
import { sourceLine, statusOf, usageOf, webSkills } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { VersionActions } from '../versions/Versions'
import { webBoxClass } from '../web/WebScreen'
import { webSummary } from '../web/rows'
import s from './Details.module.css'

const STATUS_CLASS: Partial<Record<ItemStatus, string>> = { atualizar: s.up, descontinuado: s.dead, parado: s.stale, atualizado: s.ok }
const INV = [
  ['skills', 'skills'],
  ['cmds', 'commands'],
  ['agents', 'agents'],
] as const

/** Part of the drawer about what is installed: status, actions, numbers, folder, content and "Na web". */
export function EntryDetails({ entry: e, hasItem }: { entry: Entry; hasItem: boolean }) {
  const { t, tl, rel, relDay, fmtNum } = useI18n()
  const a = useActions()
  const scan = useUi((st) => st.scan)
  const t30 = useUi((st) => st.usage?.[30])
  const tokens = useUi((st) => st.details[e.key]?.tokens)
  const sent = useUi((st) => st.web.find((w) => w.key === e.key))
  const web = webSummary(e, sent)
  const st = statusOf(scan, e)
  const info = scan.statuses[e.key]
  const u = usageOf(e, t30, scan.entries)
  const tok = tokens ?? e.tokens
  const facts: [string, string][] = [
    [t('d.version'), e.version ? e.version : e.commit ? e.commit.slice(0, 7) : '—'],
    [t('d.uses30'), u ? String(u.uses) : '—'],
    [t('d.lastUse'), u?.last ? relDay(u.last) : u ? t('u.never') : '—'],
  ]
  if (tok != null) facts.push([t('d.tokens'), '~' + fmtNum(tok)])
  if (e.installedAt) facts.push([t('d.installed'), rel(e.installedAt)])
  if (e.updatedAt) facts.push([t('d.updated'), rel(e.updatedAt)])
  const inv = e.inventory ? INV.map(([k, f]) => [k, e.inventory![f]] as const).filter(([, l]) => l.length) : []
  return (
    <>
      <div className={cx(s.status, st && STATUS_CLASS[st])}>
        <div>
          <StatusPill entry={e} />
        </div>
        <span className={s.small}>
          {st && info ? statusHint(info, tl) : t('sd.unchecked')}
          {info?.checkedAt ? ' · ' + t('check.last', rel(info.checkedAt)) : ''}
        </span>
      </div>
      <ActionsRow>
        {e.can.toggle && <Button onClick={() => void a.toggle(e.key)}>{e.enabled === false ? t('a.enable') : t('a.disable')}</Button>}
        {e.can.update && (
          <Button variant={st === 'atualizar' ? 'pri' : undefined} icon="up" onClick={() => void a.update([e.key])}>
            {t('a.update')}
          </Button>
        )}
        {e.path && (
          <Button icon="folder" onClick={() => a.open({ path: e.path || '' })}>
            {t('a.folder')}
          </Button>
        )}
        {e.can.remove && (
          <Button variant="danger" icon="trash" onClick={() => a.askRemove(e.key)}>
            {t('a.remove')}
          </Button>
        )}
      </ActionsRow>
      <VersionActions entryKey={e.key} />
      <Facts items={facts} />
      <div>
        <h3>{t('d.where')}</h3>
        <PathText>{e.path || sourceLine(e, t)}</PathText>
      </div>
      {inv.length > 0 && (
        <div>
          <h3>{t('d.inside')}</h3>
          {inv.map(([k, l]) => (
            <p key={k} className={s.inv}>
              <b>{tl('d.' + k)}:</b>{' '}
              <span style={{ color: 'var(--muted)' }}>
                {l.slice(0, 18).join(', ')}
                {l.length > 18 ? '…' : ''}
              </span>
            </p>
          ))}
        </div>
      )}
      {!hasItem && e.description && (
        <div>
          <h3>{t('d.about')}</h3>
          <p style={{ color: 'var(--muted)' }}>{e.description}</p>
        </div>
      )}
      {webSkills(e) > 0 && (
        <div className={webBoxClass}>
          <h3>{t('web.drawerH')}</h3>
          <p className={s.small} style={{ fontSize: 13 }}>
            {t('web.drawerTxt')}
          </p>
          {web.lastSent && <Note icon="check">{t('web.sentAt', relDay(web.lastSent))}</Note>}
          {web.changed && <Note icon="alert">{t('web.changedTip')}</Note>}
          {web.pending > 0 && (
            <ActionsRow>
              <Button variant="pri" icon={web.changed ? 'refresh' : 'up'} onClick={() => void a.webSendMany([e.key])}>
                {web.changed ? t('web.sendAgain') : t('web.send')}
              </Button>
            </ActionsRow>
          )}
        </div>
      )}
    </>
  )
}
