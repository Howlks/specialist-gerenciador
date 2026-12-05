'use client'
// Item spec sheet: type, categories, level, systems, GPU, dependencies and the note. "How to use" lives in the Install tab.
import { Fragment, type ReactNode } from 'react'
import { ITEMS, SYSTEMS, itemById, type Item } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useDrawer } from './DrawerProvider'
import { usePanelScope } from './panel-scope'
import { howToUse } from '../installer/common'
import s from './ItemDrawer.module.css'

function ItemLink({ id }: { id: string }) {
  const T = useT()
  const { openItem } = useDrawer()
  const m = itemById(id)
  if (!m) return null
  return (
    <button type="button" className="link" onClick={() => openItem(id)}>
      {T.name(m)}
    </button>
  )
}

const joinLinks = (ids: string[]) => ids.map((id, i) => <Fragment key={id}>{i > 0 && ', '}<ItemLink id={id} /></Fragment>)

export function ItemFacts({ item }: { item: Item }) {
  const T = useT()
  const r = item.req
  const lines: [string, ReactNode][] = [
    [T.t('dr.kind'), T.kindL(item.kind)],
    [T.t('dr.cats'), item.cats.map((c) => T.catL(c)).join(', ')],
    [T.t('dr.lvl'), T.t('dr.lvlV', { x: T.lvlL(item.lvl) })],
  ]
  if (item.env.includes('app')) lines.push([T.t('dr.sys'), SYSTEMS.filter((o) => item.os[o]).map((o) => T.osN(o)).join(', ')])
  if (r.r) {
    const brand = T.t(r.gpu === 'nvidia' ? 'dr.gpuNv' : r.gpu === 'nv+apple' ? 'dr.gpuNvMac' : 'dr.gpuAny')
    lines.push([T.t('dr.gpu'), T.t('dr.gpuV', { r: r.r, b: brand }) + (r.cpu ? T.t('dr.gpuCpu') : '')], [T.t('dr.ram'), `${r.ram} GB`])
  }
  if (item.models) lines.push([T.t('dr.models'), T.t('dr.modelsV')])
  if (item.need.length) lines.push([T.t('dr.needs'), T.t('dr.needsV', { x: item.need.map((n) => T.preL(n)).join(', ') })])
  if (item.deps.length) lines.push([T.t('dr.deps'), joinLinks(item.deps)])
  const usedBy = ITEMS.filter((x) => x.deps.includes(item.id)).map((x) => x.id)
  if (usedBy.length) lines.push([T.t('dr.usedBy'), joinLinks(usedBy)])
  if (item.note) lines.push([T.t('dr.note'), T.tx(item, 'note')])
  return (
    <dl className={s.facts}>
      {lines.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** "Como usar", in the Install tab: it follows the system picked for the script (Windows or Mac). */
export function HowToUse({ item, className }: { item: Item; className?: string }) {
  const T = useT()
  const { os: savedOs, pc } = useAppState()
  const { id, H } = usePanelScope()
  if (!item.run) return null
  const os = savedOs === 'mac' ? 'mac' : 'win'
  return (
    <section className={className} aria-labelledby={id('run')}>
      <H id={id('run')} className={s.h}>
        {T.t('dr.run')}
      </H>
      <p className={s.run}>{howToUse(item, os, { T, brand: pc.brand })}</p>
    </section>
  )
}
