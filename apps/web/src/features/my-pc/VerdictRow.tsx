import type { VerdictLevel } from './verdict'
import s from './VerdictRow.module.css'

/** The verdict in one line, with the explanation in the title. */
export function VerdictRow({ k, text, hint }: { k: VerdictLevel; text: string; hint?: string }) {
  return (
    <div className={`${s.vd} ${s[k]}`} title={hint}>
      <i />
      {text}
    </div>
  )
}
