import type { VerdictLevel } from './verdict'
import s from './VerdictRow.module.css'

/** The verdict in one line, with the explanation in the title. */
export function VerdictRow({ k, texto, dica }: { k: VerdictLevel; texto: string; dica?: string }) {
  return (
    <div className={`${s.vd} ${s[k]}`} title={dica}>
      <i />
      {texto}
    </div>
  )
}
