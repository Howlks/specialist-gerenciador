// Site button. With href it becomes a link (internal via next/link, external in a new tab when asked).
import Link from '@/components/SiteLink'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import s from './Button.module.css'

type Variant = 'pri' | 'done' | undefined
type Size = 'sm' | 'lg' | 'big' | undefined

interface Common {
  variant?: Variant
  size?: Size
  icon?: IconName
  /** Smaller second line, only in the "big" size. */
  sub?: ReactNode
  className?: string
  children: ReactNode
}

type AsButton = Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & { href?: undefined }
type AsLink = Common & { href: string; external?: boolean; rel?: string; onClick?: () => void; 'aria-label'?: string }

export function buttonClasses(variant?: Variant, size?: Size, extra?: string) {
  return [s.btn, variant && s[variant], size && s[size], extra].filter(Boolean).join(' ')
}

function Content({ icon, sub, children }: Pick<Common, 'icon' | 'sub' | 'children'>) {
  return (
    <>
      {icon && <Icon name={icon} />}
      {sub ? (
        <span className={s.label}>
          {children}
          <small>{sub}</small>
        </span>
      ) : (
        children
      )}
    </>
  )
}

export function Button(props: AsButton | AsLink) {
  const cls = buttonClasses(props.variant, props.size, props.className)
  if (props.href !== undefined) {
    const { href, external, rel, onClick } = props
    const content = <Content icon={props.icon} sub={props.sub}>{props.children}</Content>
    if (/^(https?:|mailto:)/.test(href)) {
      return (
        <a className={cls} href={href} target={external ? '_blank' : undefined} rel={rel ?? (external ? 'noopener' : undefined)} onClick={onClick} aria-label={props['aria-label']}>
          {content}
        </a>
      )
    }
    return (
      <Link className={cls} href={href} onClick={onClick} aria-label={props['aria-label']}>
        {content}
      </Link>
    )
  }
  const { variant: _v, size: _t, icon, sub, className: _c, children, type, ...rest } = props
  return (
    <button type={type ?? 'button'} className={cls} {...rest}>
      <Content icon={icon} sub={sub}>{children}</Content>
    </button>
  )
}
