import { Spinner, VerdictTag } from '../../components/Badges'
import { Button } from '../../components/Button'
import { Empty, Note, PathText, SectionHeader, Tile, Tiles } from '../../components/Blocks'
import { useJudge } from '../../hooks/useVerdict'
import type { VerdictKind } from '../../lib/verdict'
import { useActions, useI18n, useUi } from '../../state/context'
import { SettingRow, SettingsList } from '../settings/SettingRow'
import { TopBar } from '../shell/TopBar'
import { CloudOffer } from './CloudOffer'
import { FixGpu } from './FixGpu'
import { PrereqCell, preGridClass } from './PrereqCell'

const OS_NAME: Record<string, string> = { win: 'Windows', mac: 'macOS', linux: 'Linux' }
/** The text of each call that failed in the window (R16). */
const CALL = { 'no-agent': 'pc.noAgent', 'no-session': 'pc.noSession', error: 'pc.agentError' } as const

export function PcTop() {
  const { t } = useI18n()
  const a = useActions()
  return (
    <TopBar
      title={t('nav.pc')}
      sub={t('pc.sub')}
      actions={
        <Button icon="refresh" onClick={() => void a.refreshHw()}>
          {t('pc.refresh')}
        </Button>
      }
    />
  )
}

export function PcBody() {
  const { t, tl } = useI18n()
  const a = useActions()
  const hw = useUi((s) => s.hw)
  const version = useUi((s) => s.version)
  const catalog = useUi((s) => s.catalog)
  const base = useUi((s) => s.paths.base)
  const reportedGpu = useUi((s) => s.settings.reportedGpu)
  const judge = useJudge()
  if (!hw)
    return (
      <Empty
        title={
          <>
            <Spinner /> {t('pc.reading')}
          </>
        }
      />
    )
  const h = hw.pc
  const gpu = !h?.brand ? t('pc.gpuUnknown') : h.brand === 'none' ? t('pc.noGpu') : h.name || h.brand
  // A Mac without RAM read has no shared memory to show (the verdict asks for the memory, as the core does).
  const vram = h?.brand === 'apple' ? (h.ram != null ? t('pc.shared', Math.floor(h.ram * 0.65)) : '—') : h?.vram != null ? `${h.vram} GB` : '—'
  const apps = catalog.items.filter((m) => m.env.includes('app') && (m.req?.v || m.req?.r))
  const by: Record<VerdictKind, number> = { ok: 0, slow: 0, no: 0, none: 0, addon: 0 }
  apps.forEach((m) => by[judge(m).k]++)
  const kinds = ['ok', 'slow', 'no', 'none'] as const
  return (
    <>
      <Tiles compact>
        <Tile label={t('pc.os')} value={OS_NAME[h?.os || ''] || h?.os || '—'} sub={version ? 'Specialist Agent ' + version : ''} />
        <Tile label={t('pc.ram')} value={h?.ram != null ? h.ram + ' GB' : '—'} />
        {/* With no PC read, the entered GPU has nowhere to go: no "informado por você" on a value that is not its own. */}
        <Tile label={t('pc.gpu')} value={gpu} valueStyle={{ fontSize: 14 }} sub={h && reportedGpu?.gpu ? t('pc.informed') : h?.source ? t('pc.source', h.source) : ''} />
        <Tile label={t('pc.vram')} value={vram} sub={h && reportedGpu?.vram != null ? t('pc.informed') : h?.approx ? t('pc.approx') : undefined} />
        <Tile label={t('pc.disk')} value={hw.freeDisk != null ? hw.freeDisk + ' GB' : '—'} />
      </Tiles>
      {hw.error && <Note icon="alert">{t('pc.failed', hw.error.call ? t(CALL[hw.error.call]) : hw.error.reason || (hw.error.code != null ? t('pc.exited', hw.error.code) : t('pc.noAnswer'))) + (h ? ' ' + t('pc.lastRead') : '')}</Note>}
      {h?.source === 'error' && <Note icon="alert">{t('pc.error', h.note || '')}</Note>}
      {h?.source !== 'error' && !reportedGpu && (h?.approx || h?.note) && <Note icon="info">{t('pc.check')}</Note>}
      <FixGpu />
      <SectionHeader title={t('pc.runs')} sub={t('pc.runsSub', apps.length)} />
      <Tiles>
        {kinds.map((k) => (
          <Tile key={k} label={<VerdictTag kind={k} label={tl('vk.' + k)} />} value={by[k]} />
        ))}
      </Tiles>
      <div>
        <Button icon="compass" onClick={a.seeFits}>
          {t('pc.seeFits')}
        </Button>
      </div>
      {by.no > 0 && <CloudOffer withSub />}
      <SectionHeader title={t('pc.prereqs')} sub={t('pc.prereqsSub')} />
      <div className={preGridClass}>
        {Object.entries(hw.prereqs || {}).map(([id, ok]) => (
          <PrereqCell key={id} id={id} ok={ok} />
        ))}
      </div>
      <SettingsList>
        {/* Here the folder only opens: the text points to Settings, where it changes (R12). */}
        <SettingRow title={t('set.base')} sub={t('pc.baseSub')}>
          <PathText>{base}</PathText>
          <Button small icon="folder" onClick={() => a.open({ path: base })}>
            {t('a.open')}
          </Button>
        </SettingRow>
      </SettingsList>
    </>
  )
}
