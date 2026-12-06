'use client'
// A connector's tools in the overview (core/connector-tools.md R6): the author's list, the day it was checked and the
// token estimate the build wrote, marked as an estimate without the input schemas. Nothing without a list.
import { toolDesc } from '@specialist-agent/core/connector-tools'
import type { Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { usePanelScope } from './panel-scope'
import s from './ItemDrawer.module.css'

export function ConnectorTools({ item }: { item: Item }) {
  const T = useT()
  const { id, H } = usePanelScope()
  const tools = Array.isArray(item.tools) ? item.tools : []
  if (!tools.length) return null
  const heading = id(`tools-${item.id}`)
  return (
    <section className={s.block} aria-labelledby={heading}>
      <H id={heading} className={s.h}>
        {T.t('ct.h')}
      </H>
      <p className={s.toolsNote}>{T.tn('ct.author', tools.length, { d: item.toolsCheckedAt ? T.data(item.toolsCheckedAt) : '' })}</p>
      <ul className={s.tools}>
        {tools.map((x) => (
          <li key={x.name}>
            <code>{x.name}</code>
            <span>{toolDesc(x, T.en)}</span>
          </li>
        ))}
      </ul>
      {typeof item.toolsTok === 'number' && <p className={s.toolsNote}>{T.t('ct.estimate', { n: T.num(item.toolsTok) })}</p>}
    </section>
  )
}
