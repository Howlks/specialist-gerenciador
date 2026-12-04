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
const LONG_FACETS: readonly Facet[] = ['cat', 'license', 'language']
const OPEN_FACETS: readonly Facet[] = ['kind', 'target', 'use', 'os']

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
    k === 'kind' ? T.kindL(v) : k === 'cat' ? T.catL(v) : k === 'env' ? T.envL(v, 'curto') : valueLabel(k, v, lang)
  const facets = (k: Facet) => {
    const counts = r.counts.f[k]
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
        <b>{filterText('filters', lang)}{n ? ` (${n})` : ''}</b>
        {(n > 0 || f.q) && (
          <Button tamanho="sm" onClick={limpar}>
            {filterText('clear', lang)}
          </Button>
        )}
      </div>
      <div className={s.marcas}>
        <label className="check" title={filterText('fitsHint', lang)}>
          <input type="checkbox" checked={f.fits} onChange={(e) => mudar((x) => ({ ...x, fits: e.target.checked }))} />
          <span>
            {filterText('fits', lang)} <span className={s.n}>{r.counts.fits}</span>
          </span>
        </label>
        {!pcIsKnown(pc) && (
          <button type="button" className="link" onClick={() => abrir('pc')}>
            {T.t('pcs.adjust')}
          </button>
        )}
      </div>
      {facets('status')}
      {facets('kind')}
      {facets('target')}
      {facets('use')}
      {facets('os')}
      {facets('gpu')}
      {facets('env')}
      {facets('cat')}
      <Group titulo={filterText('stars', lang)} ativos={(f.minStars ? 1 : 0) + (f.maxStars ? 1 : 0) + (f.contrib ? 1 : 0)}>
        <div className={s.faixa}>
          <label>
            <span>{filterText('from', lang)}</span>
            <select value={f.minStars} onChange={(e) => mudar((x) => ({ ...x, minStars: Number(e.target.value) }))}>
              {STAR_STEPS.map((v) => (
                <option key={v} value={v}>
                  {v ? num(v) : filterText('any', lang)} ({r.counts.stars[v] ?? 0})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{filterText('upTo', lang)}</span>
            <select value={f.maxStars} onChange={(e) => mudar((x) => ({ ...x, maxStars: Number(e.target.value) }))}>
              {[0, ...STAR_STEPS.slice(1)].map((v) => (
                <option key={v} value={v}>
                  {v ? num(v) : filterText('any', lang)}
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
                {v ? T.t('ex.orMore', { n: num(v) }) : filterText('any', lang)}
              </option>
            ))}
          </select>
        </label>
      </Group>
      <Group titulo={filterText('days', lang)} ativos={f.days ? 1 : 0}>
        <select aria-label={filterText('days', lang)} value={f.days} onChange={(e) => mudar((x) => ({ ...x, days: Number(e.target.value) }))}>
          {DAY_STEPS.map((d) => (
            <option key={d} value={d}>
              {daysLabel(d, lang)} ({r.counts.days[d] ?? 0})
            </option>
          ))}
        </select>
      </Group>
      {facets('security')}
      {facets('media')}
      {facets('size')}
      {facets('network')}
      {facets('access')}
      {facets('license')}
      {facets('language')}
      <Group titulo={filterText('more', lang)} ativos={(f.funding ? 1 : 0) + (f.newProjects ? 1 : 0)}>
        <label className="check">
          <input type="checkbox" checked={f.funding} onChange={(e) => mudar((x) => ({ ...x, funding: e.target.checked }))} />
          <span>
            {filterText('funding', lang)} <span className={s.n}>{r.counts.funding}</span>
          </span>
        </label>
        {!packs && (
          <label className="check">
            <input type="checkbox" checked={f.newProjects} onChange={(e) => mudar((x) => ({ ...x, newProjects: e.target.checked }))} />
            <span>{T.t('ex.f.novos')}</span>
          </label>
        )}
      </Group>
    </div>
  )
}
