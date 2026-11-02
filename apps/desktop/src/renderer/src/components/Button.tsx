import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '../lib/format'
import { Icon, type IconName } from './Icon'
import s from './Button.module.css'

export type ButtonVariant = 'pri' | 'ghost' | 'danger' | 'solidDanger'

export const buttonClass = (variant?: ButtonVariant, small?: boolean, className?: string) =>
  cx(s.btn, variant && s[variant], small && s.sm, className)

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  small?: boolean
  icon?: IconName
}

export function Button({ variant, small, icon, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, small, className)} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName
  label: string
  children?: ReactNode
}

/** Botão só com ícone: o nome vai no aria-label e na dica. */
export function IconButton({ icon, label, className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} className={cx(s.iconBtn, className)} title={label} aria-label={label} {...rest}>
      <Icon name={icon} />
    </button>
  )
}

export const linkButtonClass = (variant?: ButtonVariant, small = true) => cx(buttonClass(variant, small), s.link, variant === 'pri' && s.pri)
export const iconButtonClass = s.iconBtn
