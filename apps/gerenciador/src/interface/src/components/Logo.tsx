import { useState, type CSSProperties } from 'react'
import { cx } from '../lib/format'
import s from './Logo.module.css'

const STROKE = { strokeWidth: 2.4, strokeLinejoin: 'round' } as const

function Cube() {
  return (
    <svg viewBox="5 10.9 54 54" aria-hidden="true">
      <g className={cx(s.lg, s.top)}>
        <polygon points="32,13 54,25.7 32,38.4 10,25.7" fill="#FFB25E" stroke="#FFB25E" {...STROKE} />
      </g>
      <g className={cx(s.lg, s.left)}>
        <polygon points="10,25.7 32,38.4 32,62.8 10,50.1" fill="#F07B1F" stroke="#F07B1F" {...STROKE} />
      </g>
      <g className={cx(s.lg, s.right)}>
        <polygon points="32,38.4 54,25.7 54,50.1 32,62.8" fill="#C7570F" stroke="#C7570F" {...STROKE} />
      </g>
      <g className={cx(s.lg, s.band, s.band1)}>
        <polygon points="10,31.9 32,44.6 32,48.8 10,36.1" fill="#FFF4E8" />
        <polygon points="32,44.6 54,31.9 54,36.1 32,48.8" fill="#F1D4BB" />
      </g>
      <g className={cx(s.lg, s.band, s.band2)}>
        <polygon points="10,39.3 32,52 32,56.2 10,43.5" fill="#FFF4E8" />
        <polygon points="32,52 54,39.3 54,43.5 32,56.2" fill="#F1D4BB" />
      </g>
    </svg>
  )
}

/** Logo da barra lateral: a animação de entrada roda uma vez, quando a janela abre. */
export function Brand() {
  return (
    <div className={s.brand}>
      <Cube />
      <b>
        Specialist<span>Agent</span>
      </b>
    </div>
  )
}

/** Cubo flutuando enquanto o app procura o que está instalado. A fase vem do relógio, para não pular ao redesenhar. */
export function ScanCube() {
  const [phase] = useState(() => `-${((performance.now() % 3000) / 1000).toFixed(3)}s`)
  return (
    <div className={s.cube} style={{ '--ph': phase } as CSSProperties} aria-hidden="true">
      <Cube />
    </div>
  )
}
