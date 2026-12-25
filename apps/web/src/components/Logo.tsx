// The Specialist Agent cube. In parts, for the animation: the faces drop and the bands snap in.
import Link from '@/components/SiteLink'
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
export function CubeParts({ cls }: { cls: Record<'top' | 'left' | 'right' | 'f1' | 'f2', string> }) {
  return (
    <>
      <g className={cls.top}>{TOP}</g>
      <g className={cls.left}>{LEFT}</g>
      <g className={cls.right}>{DIR}</g>
      <g className={cls.f1}>{STRIPE1}</g>
      <g className={cls.f2}>{STRIPE2}</g>
    </>
  )
}

const CLASSES = { top: `${s.part} ${s.top}`, left: `${s.part} ${s.left}`, right: `${s.part} ${s.right}`, f1: `${s.part} ${s.stripe} ${s.f1}`, f2: `${s.part} ${s.stripe} ${s.f2}` }

/** `current`: this page is the one the logo links to (the header on the home page, where the row has no "Início" link). */
export function Logo({ label, animated, href = '/', current }: { label: string; animated?: boolean; href?: string; current?: boolean }) {
  return (
    <Link className={[s.brand, animated && s.intro].filter(Boolean).join(' ')} href={href} aria-label={label} aria-current={current ? 'page' : undefined}>
      <svg viewBox="5 10.9 54 54" aria-hidden="true">
        <CubeParts cls={CLASSES} />
      </svg>
      <span className={s.name}>
        Specialist <b>Agent</b>
      </span>
    </Link>
  )
}
