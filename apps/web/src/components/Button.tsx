// Site button. With href it becomes a link (internal via next/link, external in a new tab when asked).
import Link from 'next/link'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import s from './Button.module.css'

type Variant = 'pri' | 'feito' | undefined
type Size = 'sm' | 'lg' | 'big' | undefined

interface Common {
  variante?: Variant
  tamanho?: Size
  icone?: IconName
  /** Smaller second line, only in the "big" size. */
  sub?: ReactNode
  className?: string
  children: ReactNode
}

type AsButton = Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & { href?: undefined }
type AsLink = Common & { href: string; externo?: boolean; rel?: string; onClick?: () => void; 'aria-label'?: string }

export function buttonClasses(variant?: Variant, size?: Size, extra?: string) {
  return [s.btn, variant && s[variant], size && s[size], extra].filter(Boolean).join(' ')
}

function Content({ icone, sub, children }: Pick<Common, 'icone' | 'sub' | 'children'>) {
  return (
    <>
      {icone && <Icon nome={icone} />}
      {sub ? (
        <span className={s.rotulo}>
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
  const cls = buttonClasses(props.variante, props.tamanho, props.className)
  if (props.href !== undefined) {
    const { href, externo, rel, onClick } = props
    const content = <Content icone={props.icone} sub={props.sub}>{props.children}</Content>
    if (/^(https?:|mailto:)/.test(href)) {
      return (
        <a className={cls} href={href} target={externo ? '_blank' : undefined} rel={rel ?? (externo ? 'noopener' : undefined)} onClick={onClick} aria-label={props['aria-label']}>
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
  const { variante: _v, tamanho: _t, icone, sub, className: _c, children, type, ...rest } = props
  return (
    <button type={type ?? 'button'} className={cls} {...rest}>
      <Content icone={icone} sub={sub}>{children}</Content>
    </button>
  )
}
