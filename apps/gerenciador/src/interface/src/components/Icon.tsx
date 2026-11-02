import { ICONS, type IconName } from './icons'
import { cx } from '../lib/format'
import s from './Icon.module.css'

export type { IconName }

/** Ícone de linha que herda a cor do texto. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return <svg className={cx(s.i, className)} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
}
