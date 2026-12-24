import type { UsageTotals } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { Button } from '../../components/Button'
import { Card, Empty, Note, SectionHeader, Tile, Tiles } from '../../components/Blocks'
import { Segmented } from '../../components/Segmented'
import { lastDays } from '../../lib/format'
import { idleEligible, isOtherAi, nameOf, usageOf } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { TopBar } from '../shell/TopBar'
import { AgentList } from './AgentList'
import { AiWeight } from './AiWeight'
import { ContextShare } from './ContextShare'
import { IdleList } from './IdleList'
import { Sparkline, UsageBars } from './UsageBars'

export function UsageTop() {
  const { t } = useI18n()
  const a = useActions()
  const days = useUi((s) => s.usageDays)
  const p = useUi((s) => s.progress.usage)
  return (
    <TopBar
      title={t('nav.usage')}
      sub={t('u.sub')}
      actions={
        <>
          <Segmented label={t('u.period')} value={days} onChange={a.setUsageDays} options={([7, 30, 90] as const).map((d) => ({ value: d, label: t('u.days', d) }))} />
          {p && p.done < p.total ? (
            <Button disabled>
              <Spinner />
              {t('u.reading', p.done, p.total)}
            </Button>
          ) : (
            <Button icon="refresh" onClick={a.refreshUsage}>
              {t('u.refresh')}
            </Button>
          )}
        </>
      }
    />
  )
}

const sum = (tt: UsageTotals, pre: string) => Object.entries(tt.count).filter(([k]) => k.startsWith(pre)).reduce((n, [, v]) => n + v, 0)

export function UsageBody() {
  const i18n = useI18n()
  const { t, lab, relDay, fmtNum } = i18n
  const days = useUi((s) => s.usageDays)
  const tt = useUi((s) => s.usage?.[s.usageDays])
  const entries = useUi((s) => s.scan.entries)
  const byId = useUi((s) => s.byId)
  const error = useUi((s) => s.usageError)
  if (!tt && error)
    return (
      <>
        <Empty title={t('u.error')}>
          <p>{t('u.errorSub')}</p>
        </Empty>
        <AiWeight />
      </>
    )
  if (!tt)
    return (
      <Empty title={t('u.loading')}>
        <p>{t('u.loadingSub')}</p>
      </Empty>
    )
  if (!tt.files)
    return (
      <>
        <Empty title={t('u.none')}>
          <p>{t('u.noneSub')}</p>
        </Empty>
        <AiWeight />
      </>
    )
  const kindLabel = (k: string) => (k === 'folder' ? t('k.folder') : lab('kinds', k))
  // Cursor and Codex have no usage history here (manager-across-ais.md R10): they stay out of the lines.
  const rows = entries.filter((e) => ['plugin', 'skill', 'mcp'].includes(e.source) && !isOtherAi(e)).map((e) => ({ e, u: usageOf(e, tt, entries) || { uses: 0, last: null } }))
  const used = rows.filter((r) => r.u.uses).sort((x, y) => y.u.uses - x.u.uses)
  const idle = rows.filter((r) => !r.u.uses && idleEligible(r.e))
  const agents = Object.entries(tt.count).filter(([k]) => k.startsWith('agent:')).sort((x, y) => y[1] - x[1]).slice(0, 8)
  return (
    <>
      <Tiles>
        <Tile label={t('u.skills')} value={fmtNum(sum(tt, 'skill:') + sum(tt, 'cmd:'))} />
        <Tile label={t('u.mcp')} value={fmtNum(sum(tt, 'mcp:') + sum(tt, 'plugin:'))} />
        <Tile label={t('u.agents')} value={fmtNum(sum(tt, 'agent:'))} />
        <Tile label={t('u.idle')} value={idle.length} />
      </Tiles>
      <ContextShare />
      <Card>
        <Sparkline label={`${t('u.perDay')} · ${t('u.days', days)}`} days={lastDays(days)} perDay={tt.perDay || {}} />
      </Card>
      <SectionHeader title={t('u.top')} sub={t('u.topSub')} />
      {used.length ? (
        <UsageBars rows={used.slice(0, 12).map((r) => ({ key: r.e.key, label: nameOf(r.e, entries, byId, i18n), sub: kindLabel(r.e.kind), value: r.u.uses, when: relDay(r.u.last) }))} />
      ) : (
        <Empty>
          <p>{t('u.noUse')}</p>
        </Empty>
      )}
      <IdleList idle={idle} kindLabel={kindLabel} />
      <AiWeight />
      {agents.length > 0 && (
        <>
          <SectionHeader title={t('u.agentsTitle')} sub={t('u.agentsSub')} />
          <AgentList tt={tt} keys={agents} />
        </>
      )}
      <Note icon="shield">{t('u.privacy')}</Note>
    </>
  )
}
