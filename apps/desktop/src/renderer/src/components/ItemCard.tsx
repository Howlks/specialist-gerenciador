import type { KeyboardEvent, ReactNode } from 'react'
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

/** Cartão de um item do catálogo. Clique (ou Enter) abre os detalhes. */
export function ItemCard({ id, title, text, foot, eyebrow, tags, meta, className }: Props) {
  const { openItem } = useActions()
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) openItem(id)
  }
  return (
    <article className={cx(s.item, className)} tabIndex={0} onClick={() => openItem(id)} onKeyDown={onKey}>
      {eyebrow}
      <h3>
        {title}
        {tags}
      </h3>
      {meta && <div className={s.meta}>{meta}</div>}
      <p className={s.text}>{text}</p>
      <div className={s.foot}>{foot}</div>
    </article>
  )
}
