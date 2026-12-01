import { ICONS, type IconName } from './icons'
import { cx } from '../lib/format'
import s from './Icon.module.css'

export type { IconName }

/** Ícone de linha que herda a cor do texto. Com `label`, o leitor de tela lê o ícone; sem, ele fica escondido. */
export function Icon({ name, className, label }: { name: IconName; className?: string; label?: string }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }
  return <svg className={cx(s.i, className)} viewBox="0 0 24 24" {...a11y} dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
}
