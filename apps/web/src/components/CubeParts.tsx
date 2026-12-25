// The drawing of the Specialist Agent cube, in parts, for the animation: the faces drop and the bands snap in. Alone in
// its file, so a page that only draws it does not load the links and the catalog behind Logo (site/site-speed.md R4).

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
