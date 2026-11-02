import type { Entry, ItemStatus } from '../../../shared/types'
import { useI18n, useUi } from '../state/context'
import { Pill, type Tone } from './Badges'
import u from '../styles/utils.module.css'

const TONE: Record<ItemStatus, Tone> = { atualizado: 'ok', atualizar: 'up', descontinuado: 'dead', parado: 'stale', desconhecido: '' }

/** Situação de uma coisa instalada: em dia, tem atualização, parada, descontinuada. */
export function StatusPill({ entry }: { entry: Entry }) {
  const { t, tl } = useI18n()
  const info = useUi((s) => s.scan.statuses[entry.key])
  const checking = useUi((s) => s.scan.checking)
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
    <Pill tone={TONE[st]} title={tl('sd.' + st)}>
      {tl('s.' + st)}
      {st === 'atualizar' && info.latest && (
        <>
          {' '}
          <span className={u.mono}>→ {info.latest}</span>
        </>
      )}
    </Pill>
  )
}
