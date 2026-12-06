import { useId, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from '../lib/format'
import { useActions } from '../state/context'
import s from './ItemCard.module.css'

interface Props {
  id: string
  title: string
  text: ReactNode
  foot: ReactNode
  eyebrow?: ReactNode
  tags?: ReactNode
  meta?: ReactNode
  className?: string
  /** Name for the screen reader when the title alone does not say what the card opens (a pack suggestion opens one of its items). */
  label?: string
  /** The heading level of the title: 2 in a list of its own, 3 inside a titled section. */
  level?: 2 | 3
}

/** Card of a catalog item. Click (or Enter) opens the details. */
export function ItemCard({ id, title, text, foot, eyebrow, tags, meta, className, label, level = 2 }: Props) {
  const { openItem } = useActions()
  const titleId = useId()
  const Heading = level === 3 ? 'h3' : 'h2'
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) openItem(id)
  }
  // The card takes the focus, so it is named by its title (without the marks) for the screen reader, or by `label`.
  return (
    <article className={cx(s.item, className)} tabIndex={0} {...(label ? { 'aria-label': label } : { 'aria-labelledby': titleId })} onClick={() => openItem(id)} onKeyDown={onKey}>
      {eyebrow}
      <Heading>
        <span id={titleId}>{title}</span>
        {tags}
      </Heading>
      {meta && <div className={s.meta}>{meta}</div>}
      <p className={s.text}>{text}</p>
      <div className={s.foot}>{foot}</div>
    </article>
  )
}
