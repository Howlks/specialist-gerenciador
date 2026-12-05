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
}

/** Card of a catalog item. Click (or Enter) opens the details. */
export function ItemCard({ id, title, text, foot, eyebrow, tags, meta, className }: Props) {
  const { openItem } = useActions()
  const titleId = useId()
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) openItem(id)
  }
  // The card takes the focus, so it is named by its title (without the marks) for the screen reader.
  return (
    <article className={cx(s.item, className)} tabIndex={0} aria-labelledby={titleId} onClick={() => openItem(id)} onKeyDown={onKey}>
      {eyebrow}
      <h2>
        <span id={titleId}>{title}</span>
        {tags}
      </h2>
      {meta && <div className={s.meta}>{meta}</div>}
      <p className={s.text}>{text}</p>
      <div className={s.foot}>{foot}</div>
    </article>
  )
}
