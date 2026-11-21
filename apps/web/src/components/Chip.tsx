// Chip de filtro (liga e desliga) ou só de leitura, com o ponto de cor e a contagem opcionais.
import type { CSSProperties, ReactNode } from 'react'
import s from './Chip.module.css'

interface Props {
  ativo?: boolean
  aoClicar?: () => void
  cor?: string
  contagem?: number
  title?: string
  /** Sem resultado com este valor: aparece apagado e não clica (a não ser que já esteja marcado). */
  desligado?: boolean
  children: ReactNode
}

export function Chip({ ativo, aoClicar, cor, contagem, title, desligado, children }: Props) {
  const estilo = cor ? ({ '--c': cor } as CSSProperties) : undefined
  const conteudo = (
    <>
      {cor && <i className={s.ponto} />}
      {children}
      {contagem !== undefined && <span className={s.n}>{contagem}</span>}
    </>
  )
  if (!aoClicar) return <span className={`${s.chip} ${s.fixo}`} style={estilo} title={title}>{conteudo}</span>
  return (
    <button type="button" className={s.chip} style={estilo} title={title} aria-pressed={!!ativo} disabled={desligado && !ativo} onClick={aoClicar}>
      {conteudo}
    </button>
  )
}

export function Chips({ children, rotulo }: { children: ReactNode; rotulo?: string }) {
  return (
    <div className={s.lista} role={rotulo ? 'group' : undefined} aria-label={rotulo}>
      {children}
    </div>
  )
}
