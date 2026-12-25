// The Specialist Agent logo: the cube and the name, a link to the home page.
import Link from '@/components/SiteLink'
import { CubeParts } from './CubeParts'
import s from './Logo.module.css'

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
