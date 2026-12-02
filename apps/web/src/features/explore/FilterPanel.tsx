'use client'
// Filter panel for Explore and Packs: value groups with the count for each, ranges and marks.
// The most used groups stay open; the others open with a click (or on their own, when they have a checked value).
import { useEffect, useState, type ReactNode } from 'react'
import {
  CONTRIB_STEPS, DAY_STEPS, STAR_STEPS, toggle, activeFilterCount, facetValues,
  type Entry, type Facet, type Filter, type FilterResult,
} from '@specialist-agent/core/filters'
import { daysLabel, groupLabel, valueLabel, filterText } from '@specialist-agent/core/filter-texts'
import { CATALOG, ENVIRONMENT_COLOR, type Environment } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Chip, Chips } from '@/components/Chip'
import { useWindows } from '../windows/WindowsProvider'
import { pcIsKnown } from '../my-pc/pc'
import { SITE_HIDDEN_VALUES } from './filters'
import s from './Explore.module.css'

/** Groups with many values: only the ones with results (or checked) show. */
const LONG_FACETS: readonly Facet[] = ['cat', 'licenca', 'linguagem']
const OPEN_FACETS: readonly Facet[] = ['tipo', 'alvo', 'uso', 'so']

function Group({ titulo, ativos, aberto, children }: { titulo: string; ativos: number; aberto?: boolean; children: ReactNode }) {
  const [expanded, setExpanded] = useState(!!aberto || ativos > 0)
  // The filter from the link or the saved one arrives after the first render: a group that gains a
  // checked value opens. A closed group has no visible values to check, so this never reopens one the user closed.
  const checked = ativos > 0
  useEffect(() => {
    if (checked) setExpanded(true)
  }, [checked])
  return (
    <details className={s.grupo} open={expanded} onToggle={(e) => setExpanded(e.currentTarget.open)}>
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
  mudar: (update: Filter | ((f: Filter) => Filter)) => void
  limpar: () => void
  r: FilterResult
  entradas: readonly Entry[]
  /** Packs: no "projetos novos" (it only applies to items). */
  packs?: boolean
}

export function FilterPanel({ f, mudar, limpar, r, entradas, packs }: Props) {
  const T = useT()
  const { pc } = useAppState()
  const { abrir } = useWindows()
  const lang = T.lang
  const n = activeFilterCount(f)
  const label = (k: Facet, v: string) =>
    k === 'tipo' ? T.kindL(v) : k === 'cat' ? T.catL(v) : k === 'env' ? T.envL(v, 'curto') : valueLabel(k, v, lang)
  const facets = (k: Facet) => {
    const counts = r.contagens.f[k]
    const checked = f.f[k] || []
    const values = facetValues(k, entradas, CATALOG).filter(
      (v) => !SITE_HIDDEN_VALUES[k]?.includes(v) && (checked.includes(v) || counts[v] || !LONG_FACETS.includes(k)),
    )
    if (!values.length) return null
    return (
      <Group key={k} titulo={groupLabel(k, lang)} ativos={checked.length} aberto={OPEN_FACETS.includes(k)}>
        <Chips rotulo={groupLabel(k, lang)}>
          {values.map((v) => (
            <Chip
              key={v}
              ativo={checked.includes(v)}
              contagem={counts[v] || 0}
              desligado={!counts[v]}
              cor={k === 'env' ? ENVIRONMENT_COLOR[v as Environment] : undefined}
              title={k === 'env' ? `${T.envL(v, 'nome')}. ${T.envL(v, 'desc')}` : undefined}
              aoClicar={() => mudar((x) => toggle(x, k, v))}
            >
              {label(k, v)}
            </Chip>
          ))}
        </Chips>
      </Group>
    )
  }
  const num = (v: number) => T.num(v)
  return (
    <div className={s.filtros}>
      <div className={s.topoFiltros}>
        <b>{filterText('filtros', lang)}{n ? ` (${n})` : ''}</b>
        {(n > 0 || f.q) && (
          <Button tamanho="sm" onClick={limpar}>
            {filterText('limpar', lang)}
          </Button>
        )}
      </div>
      <div className={s.marcas}>
        <label className="check" title={filterText('cabeDica', lang)}>
          <input type="checkbox" checked={f.cabe} onChange={(e) => mudar((x) => ({ ...x, cabe: e.target.checked }))} />
          <span>
            {filterText('cabe', lang)} <span className={s.n}>{r.contagens.cabe}</span>
          </span>
        </label>
        {!pcIsKnown(pc) && (
          <button type="button" className="link" onClick={() => abrir('pc')}>
            {T.t('pcs.adjust')}
          </button>
        )}
      </div>
      {facets('estado')}
      {facets('tipo')}
      {facets('alvo')}
      {facets('uso')}
      {facets('so')}
      {facets('gpu')}
      {facets('env')}
      {facets('cat')}
      <Group titulo={filterText('estrelas', lang)} ativos={(f.estrelasMin ? 1 : 0) + (f.estrelasMax ? 1 : 0) + (f.contrib ? 1 : 0)}>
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
      </Group>
      <Group titulo={filterText('dias', lang)} ativos={f.dias ? 1 : 0}>
        <select aria-label={filterText('dias', lang)} value={f.dias} onChange={(e) => mudar((x) => ({ ...x, dias: Number(e.target.value) }))}>
          {DAY_STEPS.map((d) => (
            <option key={d} value={d}>
              {daysLabel(d, lang)} ({r.contagens.dias[d] ?? 0})
            </option>
          ))}
        </select>
      </Group>
      {facets('seg')}
      {facets('midia')}
      {facets('tamanho')}
      {facets('rede')}
      {facets('acesso')}
      {facets('licenca')}
      {facets('linguagem')}
      <Group titulo={filterText('mais', lang)} ativos={(f.apoio ? 1 : 0) + (f.novos ? 1 : 0)}>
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
      </Group>
    </div>
  )
}
