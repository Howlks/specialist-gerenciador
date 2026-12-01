'use client'
// The logo in the center of the home page: the cube assembles, floats and the tags (Skills, Plugins, MCP, Mods) appear.
// With "reduce motion", everything stays still.
import { useEffect, useRef, useState } from 'react'
import { CuboPartes } from '@/components/Marca'
import { iniciarCena } from './cena'
import s from './CenaLogo.module.css'

const PARTES = { topo: `${s.parte} ${s.topo}`, esq: `${s.parte} ${s.esq}`, dir: `${s.parte} ${s.dir}`, f1: `${s.parte} ${s.faixa} ${s.f1}`, f2: `${s.parte} ${s.faixa} ${s.f2}` }
const ETIQUETAS = [['Skills', s.e1], ['Plugins', s.e2], ['MCP', s.e3], ['Mods', s.e4]] as const

export function CenaLogo() {
  const raiz = useRef<HTMLDivElement>(null)
  const atras = useRef<HTMLCanvasElement>(null)
  const frente = useRef<HTMLCanvasElement>(null)
  const cubo = useRef<SVGSVGElement>(null)
  const [ligada, setLigada] = useState(false)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLigada(true)
      return
    }
    if (!raiz.current || !atras.current || !frente.current || !cubo.current || typeof ResizeObserver === 'undefined') return
    const cena = iniciarCena(raiz.current, atras.current, frente.current, cubo.current, () => setLigada(true))
    return () => cena.parar()
  }, [])
  return (
    <div className={s.arte}>
      <div ref={raiz} className={[s.cena, ligada && s.ligada].filter(Boolean).join(' ')} aria-hidden="true">
        <canvas ref={atras} className={s.atras} />
        <div className={s.brilho} />
        {ETIQUETAS.map(([nome, cls]) => (
          <div key={nome} className={`${s.etiqueta} ${cls}`} data-etiqueta>
            <span>{nome}</span>
          </div>
        ))}
        <svg ref={cubo} className={s.cubo} viewBox="5 10.9 54 54">
          <CuboPartes cls={PARTES} />
        </svg>
        <canvas ref={frente} className={s.frente} />
      </div>
    </div>
  )
}
