// The Specialist Agent cube. In parts, for the animation: the faces drop and the bands snap in.
import Link from 'next/link'
import s from './Logo.module.css'

const TOP = <polygon points="32,13 54,25.7 32,38.4 10,25.7" fill="#FFB25E" stroke="#FFB25E" strokeWidth="2.4" strokeLinejoin="round" />
const LEFT = <polygon points="10,25.7 32,38.4 32,62.8 10,50.1" fill="#F07B1F" stroke="#F07B1F" strokeWidth="2.4" strokeLinejoin="round" />
const DIR = <polygon points="32,38.4 54,25.7 54,50.1 32,62.8" fill="#C7570F" stroke="#C7570F" strokeWidth="2.4" strokeLinejoin="round" />
const STRIPE1 = (
  <>
    <polygon points="10,31.9 32,44.6 32,48.8 10,36.1" fill="#FFF4E8" />
    <polygon points="32,44.6 54,31.9 54,36.1 32,48.8" fill="#F1D4BB" />
  </>
)
const STRIPE2 = (
  <>
    <polygon points="10,39.3 32,52 32,56.2 10,43.5" fill="#FFF4E8" />
    <polygon points="32,52 54,39.3 54,43.5 32,56.2" fill="#F1D4BB" />
  </>
)

/** Cube in parts. The classes of each part come from the caller (the top brand or the home page scene). */
export function CubeParts({ cls }: { cls: Record<'topo' | 'esq' | 'dir' | 'f1' | 'f2', string> }) {
  return (
    <>
      <g className={cls.topo}>{TOP}</g>
      <g className={cls.esq}>{LEFT}</g>
      <g className={cls.dir}>{DIR}</g>
      <g className={cls.f1}>{STRIPE1}</g>
      <g className={cls.f2}>{STRIPE2}</g>
    </>
  )
}

const CLASSES = { topo: `${s.parte} ${s.topo}`, esq: `${s.parte} ${s.esq}`, dir: `${s.parte} ${s.dir}`, f1: `${s.parte} ${s.faixa} ${s.f1}`, f2: `${s.parte} ${s.faixa} ${s.f2}` }

export function Logo({ rotulo, animada, href = '/' }: { rotulo: string; animada?: boolean; href?: string }) {
  return (
    <Link className={[s.marca, animada && s.intro].filter(Boolean).join(' ')} href={href} aria-label={rotulo}>
      <svg viewBox="5 10.9 54 54" aria-hidden="true">
        <CubeParts cls={CLASSES} />
      </svg>
      <span className={s.nome}>
        Specialist <b>Agent</b>
      </span>
    </Link>
  )
}
