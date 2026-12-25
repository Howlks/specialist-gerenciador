import type { Entry, ItemStatus, StatusInfo } from '../../../shared/types'
import type { TranslateLoose } from '../i18n'
import { useI18n, useUi } from '../state/context'
import { isRefused } from '../state/derived'
import { Pill, type Tone } from './Badges'
import u from '../styles/utils.module.css'

const TONE: Record<ItemStatus, Tone> = { current: 'ok', update: 'up', discontinued: 'dead', stale: 'stale', unknown: '' }

/** The explanation of the state: the one for the reason (for example, no git), if there is text for it; otherwise, the one for the state.
    `refused`: the team policy does not let the item update, so the text does not send to a button that says no. */
export function statusHint(info: StatusInfo, tl: TranslateLoose, refused = false): string {
  if (refused && info.status === 'update') return tl('sd.updateRefused')
  const why = info.reason ? 'sd.why.' + info.reason : ''
  const txt = why ? tl(why) : why
  return txt && txt !== why ? txt : tl('sd.' + info.status)
}

/** State of an installed thing: up to date, has an update, stale, discontinued. */
export function StatusPill({ entry }: { entry: Entry }) {
  const { t, tl } = useI18n()
  const info = useUi((s) => s.scan.statuses[entry.key])
  const checking = useUi((s) => s.scan.checking)
  const refused = useUi((s) => isRefused(s.scan, entry))
  if (!info?.status)
    return checking ? (
      <Pill tone="run" spinning>
        {t('s.checking')}
      </Pill>
    ) : (
      <Pill bare>{t('s.unchecked')}</Pill>
    )
  const st = info.status
  return (
    <Pill tone={TONE[st]} title={statusHint(info, tl, refused)}>
      {tl('s.' + st)}
      {st === 'update' && info.latest && (
        <>
          {' '}
          <span className={u.mono}>→ {info.latest}</span>
        </>
      )}
    </Pill>
  )
}
