import { useMemo } from 'react'
import { Button } from '../../components/Button'
import { Banner, Empty } from '../../components/Blocks'
import { Spinner } from '../../components/Badges'
import { ScanCube } from '../../components/Logo'
import { securityLevel } from '../../lib/catalog'
import { counts, idleEntries, nameOf } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { TopBar } from '../shell/TopBar'
import { ChosenOnSite } from './ChosenOnSite'
import { EntryTable } from './EntryTable'
import { Suggestions } from './Suggestions'

export function InstalledTop() {
  const { t, rel } = useI18n()
  const a = useActions()
  const scan = useUi((s) => s.scan)
  const p = useUi((s) => s.progress.check)
  const n = counts(scan)
  return (
    <TopBar
      title={t('nav.installed')}
      sub={t('inst.sub', n.all, n.up, n.off)}
      actions={
        <>
          {scan.checking ? (
            <Button disabled>
              <Spinner />
              {p && p.total ? t('check.progress', p.done, p.total) : t('s.checking')}
            </Button>
          ) : (
            <Button icon="refresh" title={scan.lastCheck ? t('check.last', rel(scan.lastCheck)) : ''} onClick={a.check}>
              {t('check.btn')}
            </Button>
          )}
          {/* Counts and sends only what can be updated from here; with none, the button disappears, like the "Atualizar" of the row. */}
          {n.upAllowed > 0 && (
            <Button variant="pri" icon="up" onClick={() => void a.updateAll()}>
              {t('update.all', n.upAllowed)}
            </Button>
          )}
        </>
      }
    />
  )
}

function Warnings() {
  const i18n = useI18n()
  const { t } = i18n
  const a = useActions()
  const scan = useUi((s) => s.scan)
  const byId = useUi((s) => s.byId)
  const risky = useMemo(() => scan.entries.filter((e) => e.itemId && securityLevel(byId[e.itemId]) === 'risco'), [scan.entries, byId])
  return (
    <>
      {scan.claudeCli === false && (
        <Banner
          tone="warn"
          icon="alert"
          action={
            byId['claude-code'] && (
              <Button variant="pri" small onClick={() => void a.openPlan(['claude-code'], 'app')}>
                {t('noClaude.btn')}
              </Button>
            )
          }
        >
          {t('noClaude')}
        </Banner>
      )}
      {risky.length > 0 && (
        <Banner
          tone="bad"
          icon="shield"
          alert
          action={
            <Button small onClick={() => a.openEntry(risky[0]!.key)}>
              {t('seg.see')}
            </Button>
          }
        >
          {t('seg.installedRisk', risky.map((e) => nameOf(e, scan.entries, byId, i18n)))}
        </Banner>
      )}
    </>
  )
}

export function InstalledBody() {
  const { t } = useI18n()
  const a = useActions()
  const scan = useUi((s) => s.scan)
  const usage = useUi((s) => s.usage)
  const idle = idleEntries(scan.entries, usage?.[30])
  if (!scan.entries.length && !scan.scannedAt)
    return (
      <>
        <Warnings />
        <Empty title={t('inst.scanning')} visual={<ScanCube />}>
          <p>{t('inst.scanningSub')}</p>
        </Empty>
      </>
    )
  if (!scan.entries.length)
    return (
      <>
        <Warnings />
        <ChosenOnSite />
        <Empty title={t('inst.empty')}>
          <p>{t('inst.emptySub')}</p>
          <Button variant="pri" icon="layers" onClick={() => a.nav('packs')}>
            {t('inst.emptyBtn')}
          </Button>
        </Empty>
        <Suggestions />
      </>
    )
  return (
    <>
      <Warnings />
      <ChosenOnSite />
      <EntryTable />
      {idle.length >= 3 && usage && (
        <Banner
          tone="info"
          icon="info"
          action={
            <Button small onClick={() => a.nav('usage')}>
              {t('tip.idleBtn')}
            </Button>
          }
        >
          {t('tip.idle', idle.length)}
        </Banner>
      )}
      <Suggestions />
    </>
  )
}
