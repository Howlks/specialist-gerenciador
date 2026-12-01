import { ICONS, type IconName } from './icons'
import { cx } from '../lib/format'
import s from './Icon.module.css'

export type { IconName }

/** Line icon that inherits the text color. With `label`, the screen reader reads the icon; without it, the icon is hidden. */
export function Icon({ name, className, label }: { name: IconName; className?: string; label?: string }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }
  return <svg className={cx(s.i, className)} viewBox="0 0 24 24" {...a11y} dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
}
