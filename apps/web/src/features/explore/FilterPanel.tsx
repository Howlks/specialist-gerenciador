'use client'
// Explore's filter panel: value groups with the count for each, ranges and marks.
// The most used groups stay open; the others open with a click (or on their own, when they have a checked value).
// The title, the clearing and the active filters live around it (FilterShell): the sidebar on a wide screen, the sheet on a small one.
import { useEffect, useState, type ReactNode } from 'react'
import {
  CONTRIB_STEPS, DAY_STEPS, SCORE_STEPS, STAR_STEPS, hasScores, toggle, facetValues,
  type Entry, type Facet, type Filter, type FilterResult,
} from '@specialist-agent/core/filters'
import { daysLabel, groupLabel, filterText, scoreLabel } from '@specialist-agent/core/filter-texts'
import { CATALOG, ENVIRONMENT_COLOR, type Environment } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Chip, Chips } from '@/components/Chip'
import { useWindows } from '../windows/WindowsProvider'
import { pcIsKnown } from '../my-pc/pc'
import { SITE_HIDDEN_VALUES, facetValueLabel } from './filters'
import s from './Explore.module.css'

/** Groups with many values: only the ones with results (or checked) show. */
const LONG_FACETS: readonly Facet[] = ['cat', 'license', 'language']
const OPEN_FACETS: readonly Facet[] = ['kind', 'target', 'use', 'os']

function Group({ title, active, open, children }: { title: string; active: number; open?: boolean; children: ReactNode }) {
  const [expanded, setExpanded] = useState(!!open || active > 0)
  // The filter from the link or the saved one arrives after the first render: a group that gains a
  // checked value opens. A closed group has no visible values to check, so this never reopens one the user closed.
  const checked = active > 0
  useEffect(() => {
    if (checked) setExpanded(true)
  }, [checked])
  return (
    <details className={s.group} open={expanded} onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>
        <span>{title}</span>
        {active > 0 && <span className={s.value}>{active}</span>}
      </summary>
      <div className={s.groupBody}>{children}</div>
    </details>
  )
}

interface Props {
  f: Filter
  change: (update: Filter | ((f: Filter) => Filter)) => void
  r: FilterResult
  entries: readonly Entry[]
}

export function FilterPanel({ f, change, r, entries }: Props) {
  const T = useT()
  const { pc } = useAppState()
  const { open } = useWindows()
  const lang = T.lang
  const label = (k: Facet, v: string) => facetValueLabel(k, v, T)
  const facets = (k: Facet) => {
    const counts = r.counts.f[k]
    const checked = f.f[k] || []
    const values = facetValues(k, entries, CATALOG).filter(
      (v) => !SITE_HIDDEN_VALUES[k]?.includes(v) && (checked.includes(v) || counts[v] || !LONG_FACETS.includes(k)),
    )
    if (!values.length) return null
    return (
      <Group key={k} title={groupLabel(k, lang)} active={checked.length} open={OPEN_FACETS.includes(k)}>
        <Chips label={groupLabel(k, lang)}>
          {values.map((v) => (
            <Chip
              key={v}
              active={checked.includes(v)}
              count={counts[v] || 0}
              disabled={!counts[v]}
              color={k === 'env' ? ENVIRONMENT_COLOR[v as Environment] : undefined}
              title={k === 'env' ? `${T.envL(v, 'name')}. ${T.envL(v, 'desc')}` : undefined}
              onClick={() => change((x) => toggle(x, k, v))}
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
    <div className={s.filters}>
      <div className={s.marks}>
        <label className="check" title={filterText('fitsHint', lang)}>
          <input type="checkbox" checked={f.fits} onChange={(e) => change((x) => ({ ...x, fits: e.target.checked }))} />
          <span>
            {filterText('fits', lang)} <span className={s.n}>{r.counts.fits}</span>
          </span>
        </label>
        {!pcIsKnown(pc) && (
          <button type="button" className="link" onClick={() => open('pc')}>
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
      <Group title={filterText('stars', lang)} active={(f.minStars ? 1 : 0) + (f.maxStars ? 1 : 0) + (f.contrib ? 1 : 0)}>
        <div className={s.range}>
          <label>
            <span>{filterText('from', lang)}</span>
            <select value={f.minStars} onChange={(e) => change((x) => ({ ...x, minStars: Number(e.target.value) }))}>
              {STAR_STEPS.map((v) => (
                <option key={v} value={v}>
                  {v ? num(v) : filterText('any', lang)} ({r.counts.stars[v] ?? 0})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{filterText('upTo', lang)}</span>
            <select value={f.maxStars} onChange={(e) => change((x) => ({ ...x, maxStars: Number(e.target.value) }))}>
              {[0, ...STAR_STEPS.slice(1)].map((v) => (
                <option key={v} value={v}>
                  {v ? num(v) : filterText('any', lang)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={s.rangeOne}>
          <span>{filterText('contrib', lang)}</span>
          <select value={f.contrib} onChange={(e) => change((x) => ({ ...x, contrib: Number(e.target.value) }))}>
            {CONTRIB_STEPS.map((v) => (
              <option key={v} value={v}>
                {v ? T.t('ex.orMore', { n: num(v) }) : filterText('any', lang)}
              </option>
            ))}
          </select>
        </label>
      </Group>
      {hasScores(entries) && (
        <Group title={filterText('score', lang)} active={f.minScore ? 1 : 0}>
          <select aria-label={filterText('score', lang)} value={f.minScore} onChange={(e) => change((x) => ({ ...x, minScore: Number(e.target.value) }))}>
            {[...new Set([...SCORE_STEPS, f.minScore])].sort((a, b) => a - b).map((n) => (
              <option key={n} value={n}>
                {scoreLabel(n, lang)}
              </option>
            ))}
          </select>
        </Group>
      )}
      <Group title={filterText('days', lang)} active={f.days ? 1 : 0}>
        <select aria-label={filterText('days', lang)} value={f.days} onChange={(e) => change((x) => ({ ...x, days: Number(e.target.value) }))}>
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
      <Group title={filterText('more', lang)} active={(f.funding ? 1 : 0) + (f.newProjects ? 1 : 0)}>
        <label className="check">
          <input type="checkbox" checked={f.funding} onChange={(e) => change((x) => ({ ...x, funding: e.target.checked }))} />
          <span>
            {filterText('funding', lang)} <span className={s.n}>{r.counts.funding}</span>
          </span>
        </label>
        <label className="check">
          <input type="checkbox" checked={f.newProjects} onChange={(e) => change((x) => ({ ...x, newProjects: e.target.checked }))} />
          <span>{T.t('ex.f.new')}</span>
        </label>
      </Group>
    </div>
  )
}
