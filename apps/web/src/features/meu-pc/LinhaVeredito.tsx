import type { NivelVeredito } from './veredito'
import s from './LinhaVeredito.module.css'

/** O veredito numa linha, com a explicação no title. */
export function LinhaVeredito({ k, texto, dica }: { k: NivelVeredito; texto: string; dica?: string }) {
  return (
    <div className={`${s.vd} ${s[k]}`} title={dica}>
      <i />
      {texto}
    </div>
  )
}
