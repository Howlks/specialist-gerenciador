'use client'
// Ficha técnica do item: tipo, categorias, nível, sistemas, placa, dependências e como usar.
import { Fragment, type ReactNode } from 'react'
import { ITENS, SISTEMAS, itemPorId, type Item } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useGaveta } from './GavetaProvider'
import { comoUsar } from '../instalador/comum'

function LinkItem({ id }: { id: string }) {
  const T = useT()
  const { abrirItem } = useGaveta()
  const m = itemPorId(id)
  if (!m) return null
  return (
    <button type="button" className="link" onClick={() => abrirItem(id)}>
      {T.nome(m)}
    </button>
  )
}

const juntar = (ids: string[]) => ids.map((id, i) => <Fragment key={id}>{i > 0 && ', '}<LinkItem id={id} /></Fragment>)

export function FichaItem({ item }: { item: Item }) {
  const T = useT()
  const { os: osSalvo, pc } = useEstado()
  const os = osSalvo === 'mac' ? 'mac' : 'win'
  const r = item.req
  const linhas: [string, ReactNode][] = [
    [T.t('dr.kind'), T.kindL(item.kind)],
    [T.t('dr.cats'), item.cats.map((c) => T.catL(c)).join(', ')],
    [T.t('dr.lvl'), T.t('dr.lvlV', { x: T.lvlL(item.lvl) })],
  ]
  if (item.env.includes('app')) linhas.push([T.t('dr.sys'), SISTEMAS.filter((o) => item.os[o]).map((o) => T.osN(o)).join(', ')])
  if (r.r) {
    const marca = T.t(r.gpu === 'nvidia' ? 'dr.gpuNv' : r.gpu === 'nv+apple' ? 'dr.gpuNvMac' : 'dr.gpuAny')
    linhas.push([T.t('dr.gpu'), T.t('dr.gpuV', { r: r.r, b: marca }) + (r.cpu ? T.t('dr.gpuCpu') : '')], [T.t('dr.ram'), `${r.ram} GB`])
  }
  if (item.models) linhas.push([T.t('dr.models'), T.t('dr.modelsV')])
  if (item.need.length) linhas.push([T.t('dr.needs'), T.t('dr.needsV', { x: item.need.map((n) => T.preL(n)).join(', ') })])
  if (item.deps.length) linhas.push([T.t('dr.deps'), juntar(item.deps)])
  const usadoPor = ITENS.filter((x) => x.deps.includes(item.id)).map((x) => x.id)
  if (usadoPor.length) linhas.push([T.t('dr.usedBy'), juntar(usadoPor)])
  if (item.run) linhas.push([T.t('dr.run'), comoUsar(item, os, { T, marca: pc.brand })])
  if (item.note) linhas.push([T.t('dr.note'), T.tx(item, 'note')])
  return (
    <dl className="kv">
      {linhas.map(([k, v]) => (
        <Fragment key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </Fragment>
      ))}
    </dl>
  )
}
