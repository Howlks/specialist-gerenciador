import type { NivelVeredito } from './veredito'
import s from './LinhaVeredito.module.css'

/** The verdict in one line, with the explanation in the title. */
export function LinhaVeredito({ k, texto, dica }: { k: NivelVeredito; texto: string; dica?: string }) {
  return (
    <div className={`${s.vd} ${s[k]}`} title={dica}>
      <i />
      {texto}
    </div>
  )
}
