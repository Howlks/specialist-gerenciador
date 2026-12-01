'use client'
// Filter panel for Explore and Packs: value groups with the count for each, ranges and marks.
// The most used groups stay open; the others open with a click (or on their own, when they have a checked value).
import { useState, type ReactNode } from 'react'
import {
  CONTRIB_STEPS, DAY_STEPS, STAR_STEPS, toggle, activeFilterCount, facetValues,
  type Entry, type Facet, type Filter, type FilterResult,
} from '@specialist-agent/core/filters'
import { daysLabel, groupLabel, valueLabel, filterText } from '@specialist-agent/core/filter-texts'
import { CATALOGO, COR_AMBIENTE, type Ambiente } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { Chip, Chips } from '@/components/Chip'
import { useJanelas } from '../janelas/JanelasProvider'
import { pcConhecido } from '../meu-pc/pc'
import s from './Explorar.module.css'

/** Groups with many values: only the ones with results (or checked) show. */
const LONGOS: readonly Facet[] = ['cat', 'licenca', 'linguagem']
const ABERTOS: readonly Facet[] = ['tipo', 'alvo', 'uso', 'so']

function Grupo({ titulo, ativos, aberto, children }: { titulo: string; ativos: number; aberto?: boolean; children: ReactNode }) {
  const [abrir, setAbrir] = useState(!!aberto || ativos > 0)
  return (
    <details className={s.grupo} open={abrir} onToggle={(e) => setAbrir(e.currentTarget.open)}>
      <summary>
        <span>{titulo}</span>
        {ativos > 0 && <span className={s.valor}>{ativos}</span>}
      </summary>
      <div className={s.grupoCorpo}>{children}</div>
    </details>
  )
}

interface Props {
  f: Filter
  mudar: (novo: Filter | ((f: Filter) => Filter)) => void
  limpar: () => void
  r: FilterResult
  entradas: readonly Entry[]
  /** Packs: no "projetos novos" (it only applies to items). */
  packs?: boolean
}

export function PainelFiltros({ f, mudar, limpar, r, entradas, packs }: Props) {
  const T = useT()
  const { pc } = useEstado()
  const { abrir } = useJanelas()
  const lang = T.lang
  const n = activeFilterCount(f)
  const rotulo = (k: Facet, v: string) =>
    k === 'tipo' ? T.kindL(v) : k === 'cat' ? T.catL(v) : k === 'env' ? T.envL(v, 'curto') : valueLabel(k, v, lang)
  const facetas = (k: Facet) => {
    const cont = r.contagens.f[k]
    const marcados = f.f[k] || []
    const valores = facetValues(k, entradas, CATALOGO).filter((v) => marcados.includes(v) || cont[v] || !LONGOS.includes(k))
    if (!valores.length) return null
    return (
      <Grupo key={k} titulo={groupLabel(k, lang)} ativos={marcados.length} aberto={ABERTOS.includes(k)}>
        <Chips rotulo={groupLabel(k, lang)}>
          {valores.map((v) => (
            <Chip
              key={v}
              ativo={marcados.includes(v)}
              contagem={cont[v] || 0}
              desligado={!cont[v]}
              cor={k === 'env' ? COR_AMBIENTE[v as Ambiente] : undefined}
              title={k === 'env' ? `${T.envL(v, 'nome')}. ${T.envL(v, 'desc')}` : undefined}
              aoClicar={() => mudar((x) => toggle(x, k, v))}
            >
              {rotulo(k, v)}
            </Chip>
          ))}
        </Chips>
      </Grupo>
    )
  }
  const num = (v: number) => T.num(v)
  return (
    <div className={s.filtros}>
      <div className={s.topoFiltros}>
        <b>{filterText('filtros', lang)}{n ? ` (${n})` : ''}</b>
        {(n > 0 || f.q) && (
          <Botao tamanho="sm" onClick={limpar}>
            {filterText('limpar', lang)}
          </Botao>
        )}
      </div>
      <div className={s.marcas}>
        <label className="check" title={filterText('cabeDica', lang)}>
          <input type="checkbox" checked={f.cabe} onChange={(e) => mudar((x) => ({ ...x, cabe: e.target.checked }))} />
          <span>
            {filterText('cabe', lang)} <span className={s.n}>{r.contagens.cabe}</span>
          </span>
        </label>
        {!pcConhecido(pc) && (
          <button type="button" className="link" onClick={() => abrir('pc')}>
            {T.t('pcs.adjust')}
          </button>
        )}
      </div>
      {facetas('estado')}
      {facetas('tipo')}
      {facetas('alvo')}
      {facetas('uso')}
      {facetas('so')}
      {facetas('gpu')}
      {facetas('env')}
      {facetas('cat')}
      <Grupo titulo={filterText('estrelas', lang)} ativos={(f.estrelasMin ? 1 : 0) + (f.estrelasMax ? 1 : 0) + (f.contrib ? 1 : 0)}>
        <div className={s.faixa}>
          <label>
            <span>{filterText('de', lang)}</span>
            <select value={f.estrelasMin} onChange={(e) => mudar((x) => ({ ...x, estrelasMin: Number(e.target.value) }))}>
              {STAR_STEPS.map((v) => (
                <option key={v} value={v}>
                  {v ? num(v) : filterText('qualquer', lang)} ({r.contagens.estrelas[v] ?? 0})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{filterText('ate', lang)}</span>
            <select value={f.estrelasMax} onChange={(e) => mudar((x) => ({ ...x, estrelasMax: Number(e.target.value) }))}>
              {[0, ...STAR_STEPS.slice(1)].map((v) => (
                <option key={v} value={v}>
                  {v ? num(v) : filterText('qualquer', lang)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={s.faixaUma}>
          <span>{filterText('contrib', lang)}</span>
          <select value={f.contrib} onChange={(e) => mudar((x) => ({ ...x, contrib: Number(e.target.value) }))}>
            {CONTRIB_STEPS.map((v) => (
              <option key={v} value={v}>
                {v ? T.t('ex.orMore', { n: num(v) }) : filterText('qualquer', lang)}
              </option>
            ))}
          </select>
        </label>
      </Grupo>
      <Grupo titulo={filterText('dias', lang)} ativos={f.dias ? 1 : 0}>
        <select aria-label={filterText('dias', lang)} value={f.dias} onChange={(e) => mudar((x) => ({ ...x, dias: Number(e.target.value) }))}>
          {DAY_STEPS.map((d) => (
            <option key={d} value={d}>
              {daysLabel(d, lang)} ({r.contagens.dias[d] ?? 0})
            </option>
          ))}
        </select>
      </Grupo>
      {facetas('seg')}
      {facetas('midia')}
      {facetas('tamanho')}
      {facetas('rede')}
      {facetas('acesso')}
      {facetas('licenca')}
      {facetas('linguagem')}
      <Grupo titulo={filterText('mais', lang)} ativos={(f.apoio ? 1 : 0) + (f.novos ? 1 : 0)}>
        <label className="check">
          <input type="checkbox" checked={f.apoio} onChange={(e) => mudar((x) => ({ ...x, apoio: e.target.checked }))} />
          <span>
            {filterText('apoio', lang)} <span className={s.n}>{r.contagens.apoio}</span>
          </span>
        </label>
        {!packs && (
          <label className="check">
            <input type="checkbox" checked={f.novos} onChange={(e) => mudar((x) => ({ ...x, novos: e.target.checked }))} />
            <span>{T.t('ex.f.novos')}</span>
          </label>
        )}
      </Grupo>
    </div>
  )
}
