'use client'
// The logo in the center of the home page: the cube assembles, floats and the tags (Skills, Plugins, MCP, Mods) appear.
// With "reduce motion", everything stays still.
import { useEffect, useRef, useState } from 'react'
import { CubeParts } from '@/components/Logo'
import { startScene } from './scene'
import s from './LogoScene.module.css'

const PARTS = { topo: `${s.parte} ${s.topo}`, esq: `${s.parte} ${s.esq}`, dir: `${s.parte} ${s.dir}`, f1: `${s.parte} ${s.faixa} ${s.f1}`, f2: `${s.parte} ${s.faixa} ${s.f2}` }
const LABELS = [['Skills', s.e1], ['Plugins', s.e2], ['MCP', s.e3], ['Mods', s.e4]] as const

export function LogoScene() {
  const root = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const cube = useRef<SVGSVGElement>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOn(true)
      return
    }
    if (!root.current || !back.current || !front.current || !cube.current || typeof ResizeObserver === 'undefined') return
    const scene = startScene(root.current, back.current, front.current, cube.current, () => setOn(true))
    return () => scene.parar()
  }, [])
  return (
    <div className={s.arte}>
      <div ref={root} className={[s.cena, on && s.ligada].filter(Boolean).join(' ')} aria-hidden="true">
        <canvas ref={back} className={s.atras} />
        <div className={s.brilho} />
        {LABELS.map(([name, cls]) => (
          <div key={name} className={`${s.etiqueta} ${cls}`} data-etiqueta>
            <span>{name}</span>
          </div>
        ))}
        <svg ref={cube} className={s.cubo} viewBox="5 10.9 54 54">
          <CubeParts cls={PARTS} />
        </svg>
        <canvas ref={front} className={s.frente} />
      </div>
    </div>
  )
}
