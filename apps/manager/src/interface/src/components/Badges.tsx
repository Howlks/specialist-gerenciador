// Small tags: status, type, stars, "roda no seu PC", "instalado" and the loading circle.
import type { CSSProperties, ReactNode } from 'react'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { cx } from '../lib/format'
import { kindColor } from '../lib/catalog'
import type { VerdictKind } from '../lib/verdict'
import { useI18n } from '../state/context'
import { Icon, type IconName } from './Icon'
import s from './Badges.module.css'

export type Tone = 'ok' | 'up' | 'dead' | 'stale' | 'off' | 'run' | ''

interface PillProps {
  tone?: Tone
  title?: string
  icon?: IconName
  spinning?: boolean
  /** Without the leading dot. */
  bare?: boolean
  children: ReactNode
}

export function Pill({ tone = '', title, icon, spinning, bare, children }: PillProps) {
  const lead = spinning ? <Spinner /> : icon ? <Icon name={icon} /> : bare ? null : <i className={s.dot} />
  return (
    <span className={cx(s.pill, tone && s[tone])} title={title}>
      {lead}
      {children}
    </span>
  )
}

export type TagTone = 'off' | 'official' | 'risk' | 'plain'
const TAG: Record<TagTone, string | undefined> = { off: s.tagOff, official: s.tagOfficial, risk: s.tagRisk, plain: undefined }

export function Tag({ tone = 'plain', title, children }: { tone?: TagTone; title?: string; children: ReactNode }) {
  return (
    <span className={cx(s.tag, TAG[tone])} title={title}>
      {children}
    </span>
  )
}

/** Marks an item or a pack of the private catalog (core/private-catalog.md R17). */
export function PrivateTag({ of: x }: { of: { private?: unknown } | null | undefined }) {
  const { t } = useI18n()
  return isPrivate(x) ? <Tag title={t('priv.tip')}>{t('priv.tag')}</Tag> : null
}

/** Item type with the small colored square. */
export function Kind({ kind, label, className }: { kind: string; label: string; className?: string }) {
  return (
    <span className={cx(s.kind, className)} style={{ '--c': kindColor(kind) } as CSSProperties}>
      <i />
      {label}
    </span>
  )
}

export function Stars({ count, text }: { count: number; text: string }) {
  if (!count) return null
  return (
    <span className={s.stars}>
      <Icon name="star" />
      {text}
    </span>
  )
}

export function VerdictTag({ kind, label, title, as: Tag = 'span' }: { kind: VerdictKind; label: string; title?: string; as?: 'span' | 'small' | 'p' }) {
  return (
    <Tag className={cx(s.vd, s['vd' + kind], Tag === 'p' && s.block)} title={title}>
      <i />
      {label}
    </Tag>
  )
}

export function Got({ children }: { children: ReactNode }) {
  return (
    <span className={s.got}>
      <Icon name="check" />
      {children}
    </span>
  )
}

/** data-pulse: with reduced motion it stops turning and pulses (global.css). */
export function Spinner({ size }: { size?: 'sm' | 'xs' }) {
  return <span className={cx(s.spin, size === 'sm' && s.spinSm, size === 'xs' && s.spinXs)} data-pulse="" aria-hidden="true" />
}
