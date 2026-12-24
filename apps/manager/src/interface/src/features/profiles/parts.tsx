// Small pieces the "Perfis" screen, its editor and its confirmations share.
import { Spinner } from '../../components/Badges'
import { useI18n } from '../../state/context'
import s from './Profiles.module.css'

/** The type of an item of the AI; the library knows more types than the catalog. */
export function useKindLabel() {
  const { lab, tl } = useI18n()
  return (kind: string) => (['command', 'agent', 'rule', 'instructions'].includes(kind) ? tl(`pf.kind.${kind}`) : lab('kinds', kind))
}

export const Loading = ({ children }: { children: string }) => (
  <p className={s.loading} role="status">
    <Spinner /> {children}
  </p>
)
