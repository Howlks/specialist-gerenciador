// Small pieces the "Perfis" screen, its editor and its confirmations share.
import type { ProfileChange } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { useI18n } from '../../state/context'
import s from './Profiles.module.css'

/** The type of an item of the AI; the library knows more types than the catalog. */
export function useKindLabel() {
  const { lab, tl } = useI18n()
  return (kind: string) => (['command', 'agent', 'rule', 'instructions'].includes(kind) ? tl(`pf.kind.${kind}`) : lab('kinds', kind))
}

/** The connectors with chosen tools that stay whole, and the chosen tools that are not there (core/per-tool-profile.md R3, R4). */
export function WholeNotes({ change }: { change: ProfileChange }) {
  const { t, tl } = useI18n()
  return (
    <>
      {change.whole?.map((x) => (
        <p key={x.connector} className={s.note}>
          {t('pf.whole', x.connector)} {tl(`pf.whole.${x.reason}`)}
        </p>
      ))}
      {change.unknown?.map((x) => (
        <p key={x.connector} className={s.note}>
          {t('pf.unknownTools', x.connector, x.tools.join(', '))}
        </p>
      ))}
    </>
  )
}

export const Loading = ({ children }: { children: string }) => (
  <p className={s.loading} role="status">
    <Spinner /> {children}
  </p>
)
