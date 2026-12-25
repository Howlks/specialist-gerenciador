// Part of the drawer about what is installed, one piece per tab (drawer-and-media.md R25): the status and what it does
// go in "Visão geral", the actions, the versions and "Na web" in "Instalar", the numbers, the folder and the content in
// "Detalhes".
import type { Entry, ItemStatus, ScanState } from '../../../../shared/types'
import { ActionsRow, Facts, Note, PathText } from '../../components/Blocks'
import { BlockedNote } from '../../components/Blocked'
import { Tag } from '../../components/Badges'
import { Button } from '../../components/Button'
import { StatusPill, statusHint } from '../../components/StatusPill'
import { cx } from '../../lib/format'
import { AI_LABEL, canUpdate, isRefused, policyIds, sourceLine, statusOf, tokensText, usageOf, webSkills } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { PolicyNote } from '../team/Policy'
import { VersionActions, hasVersionActions } from '../versions/Versions'
import { ConnectorTools } from './ConnectorTools'
import { webBoxClass } from '../web/WebScreen'
import { webSummary } from '../web/rows'
import s from './Details.module.css'

const STATUS_CLASS: Partial<Record<ItemStatus, string>> = { update: s.up, discontinued: s.dead, stale: s.stale, current: s.ok }
const INV = [
  ['skills', 'skills'],
  ['cmds', 'commands'],
  ['agents', 'agents'],
] as const

/** "Visão geral": the status with the check time and, without a catalog item, its own description (R19). */
export function EntryOverview({ entry: e, hasItem }: { entry: Entry; hasItem: boolean }) {
  const { t, tl, rel, lang } = useI18n()
  const scan = useUi((st) => st.scan)
  const st = statusOf(scan, e)
  const info = scan.statuses[e.key]
  return (
    <>
      <div className={cx(s.status, st && STATUS_CLASS[st])}>
        <div>
          <StatusPill entry={e} />
        </div>
        <span className={s.small}>
          {st && info ? statusHint(info, tl, scan.noUpdate?.[e.key]?.[lang]) : t('sd.unchecked')}
          {info?.checkedAt ? ' · ' + t('check.last', rel(info.checkedAt)) : ''}
        </span>
      </div>
      {e.newer?.level === 'risk' && (
        <p>
          <Tag tone="risk" title={t('security.tip.risk')}>
            {t('security.risk')}
          </Tag>
        </p>
      )}
      {e.newer && <p>{t('newer.entry')}</p>}
      {!hasItem && e.description && (
        <div>
          <h3>{t('d.about')}</h3>
          <p style={{ color: 'var(--muted)' }}>{e.description}</p>
        </div>
      )}
      {/* A measured connector outside the catalog: its measured tools (connector-tools.md R7). */}
      {!hasItem && <ConnectorTools item={null} measured={e.measured} />}
    </>
  )
}

/** Whether the installed part has anything for "Instalar": an action, a version action or "Na web". */
export function hasEntryInstallPart(e: Entry, scan: Pick<ScanState, 'previous' | 'statuses'>) {
  return e.can.toggle || e.can.update || e.can.remove || (!!e.path && e.can.open) || webSkills(e) > 0 || hasVersionActions(scan, e.key)
}

/** "Instalar": enable or disable, update, folder and remove (R3, R4), the version actions (R5) and "Na web" (R9). */
export function EntryInstall({ entry: e }: { entry: Entry }) {
  const { t, relDay } = useI18n()
  const a = useActions()
  const scan = useUi((st) => st.scan)
  const sent = useUi((st) => st.web.find((w) => w.key === e.key))
  const web = webSummary(e, sent)
  const st = statusOf(scan, e)
  const refused = isRefused(scan, e)
  const update = canUpdate(scan, e)
  // What the policy refuses can be turned off, not on.
  const toggle = e.can.toggle && !(refused && e.enabled === false)
  const actions = toggle || update || e.can.remove || (!!e.path && e.can.open)
  return (
    <>
      <BlockedNote ids={policyIds(e)} />
      {refused && <PolicyNote ids={policyIds(e)} />}
      {actions && (
        <ActionsRow>
          {toggle && <Button onClick={() => void a.toggle(e.key)}>{e.enabled === false ? t('a.enable') : t('a.disable')}</Button>}
          {update && (
            <Button variant={st === 'update' ? 'pri' : undefined} icon="up" onClick={() => void a.update([e.key])}>
              {t('a.update')}
            </Button>
          )}
          {e.path && e.can.open && (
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
      )}
      <VersionActions entry={e} />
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

/** "Detalhes": the numbers (R6, R7), where it lives and what is inside (R8). */
export function EntryFacts({ entry: e }: { entry: Entry }) {
  const { t, tl, rel, relDay, fmtNum } = useI18n()
  const scan = useUi((st) => st.scan)
  const t30 = useUi((st) => st.usage?.[30])
  const tokens = useUi((st) => st.details[e.key]?.tokens)
  const u = usageOf(e, t30, scan.entries)
  const tok = tokens ?? e.tokens
  const facts: [string, string][] = [
    [t('d.version'), e.version ? e.version : e.commit ? e.commit.slice(0, 7) : '—'],
    [t('d.uses30'), u ? String(u.uses) : '—'],
    [t('d.lastUse'), u?.last ? relDay(u.last) : u ? t('u.never') : '—'],
  ]
  if (tok != null) facts.push([t('d.tokens'), tokensText(e, tok, fmtNum) + (e.tokensEstimated ? ` (${t('d.estimate')})` : '')])
  if (e.installedAt) facts.push([t('d.installed'), rel(e.installedAt)])
  if (e.updatedAt) facts.push([t('d.updated'), rel(e.updatedAt)])
  const inv = e.inventory ? INV.map(([k, f]) => [k, e.inventory![f]] as const).filter(([, l]) => l.length) : []
  return (
    <>
      <Facts items={facts} />
      <div>
        <h3>{t('d.where')}</h3>
        <PathText>{e.path || sourceLine(e, t)}</PathText>
        {!!e.alsoIn?.length && <p className={s.small}>{t('d.alsoIn', e.alsoIn.map((ai) => AI_LABEL[ai]).join(', '))}</p>}
        {e.stored && <p className={s.small}>{t('d.stored')}</p>}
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
    </>
  )
}
