'use client'
// The measured score (core/eval-score.md R12): the same task without and with the skill. Without a measurement, nothing shows.
import { evaluationView } from '@specialist-agent/core/evaluation'
import type { Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import s from './Media.module.css'

interface Props {
  item: Item
  id: string
  /** Title level, the same as the preview's. */
  level?: 2 | 3 | 4 | 5
  headingClass?: string
}

export function Score({ item, id, level = 3, headingClass = 'h4' }: Props) {
  const v = evaluationView(item, useT().lang)
  if (!v) return null
  const H = `h${level}` as const
  return (
    <section className={s.section} aria-labelledby={id}>
      <H id={id} className={headingClass}>
        {v.title}
      </H>
      <p className="note">{v.task}</p>
      <table className={s.score}>
        <thead>
          <tr>
            <td />
            <th scope="col">{v.columns.success}</th>
            <th scope="col">{v.columns.tokens}</th>
          </tr>
        </thead>
        <tbody>
          {v.rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.label}</th>
              <td>{r.success}</td>
              <td>{r.tokens}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={s.gain}>
        <b>{v.gain}</b> · {v.tokenChange}
      </p>
      {v.stale && <p className="note">{v.stale}</p>}
      <p className={s.credit}>{v.source}</p>
    </section>
  )
}
