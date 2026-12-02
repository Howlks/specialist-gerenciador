'use client'
// Packs: the official ones (by theme, with the same search and the same filters as Explore), the setup code and the community showcase.
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { SORT_ORDERS, filterEntries, activeFilterCount, type SortOrder } from '@specialist-agent/core/filters'
import { orderLabel, filterText } from '@specialist-agent/core/filter-texts'
import { THEMES, themeColor, packById, type Pack } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { buttonClasses } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { SectionHeader, Section } from '@/components/Section'
import { Empty } from '@/components/Empty'
import { ItemGrid } from '../catalog/ItemCard'
import { Community } from '../community/Community'
import { CopyFilterButton, useFilterContext, useSmallScreen } from '../explore/Explore'
import { PACK_ENTRIES, forPacks } from '../explore/filters'
import { FilterPanel } from '../explore/FilterPanel'
import { useFilters } from '../explore/useFilters'
import { PackCard } from './PackCard'
import { ImportCode } from './ImportCode'
import { ThemeChips, useSelectedTheme, useThemeInUrl } from './ThemeChips'
import e from '../explore/Explore.module.css'
import s from './Packs.module.css'

/** No filter: packs grouped by theme. With a filter or a chosen theme: only the ones that pass, in the requested order. */
function List({ packs, agrupar }: { packs: readonly Pack[]; agrupar: boolean }) {
  const T = useT()
  if (!agrupar) return <ItemGrid>{packs.map((p) => <PackCard key={p.id} pack={p} />)}</ItemGrid>
  const noTheme = packs.filter((p) => !THEMES.includes(p.tema))
  return (
    <div className={s.grupos}>
      {THEMES.map((id) => {
        const list = packs.filter((p) => p.tema === id)
        if (!list.length) return null
        return (
          <div key={id}>
            <h3 className={s.grupoTitulo} style={{ '--c': themeColor(id) } as CSSProperties}>
              <i />
              {T.temaL(id)}
              <span>{list.length}</span>
            </h3>
            <ItemGrid>{list.map((p) => <PackCard key={p.id} pack={p} nivel={4} />)}</ItemGrid>
          </div>
        )
      })}
      {noTheme.length > 0 && <ItemGrid>{noTheme.map((p) => <PackCard key={p.id} pack={p} />)}</ItemGrid>}
    </div>
  )
}

function Official() {
  const T = useT()
  const { f, mudar, limpar } = useFilters({ salvar: false, normalizar: forPacks })
  const ctx = useFilterContext()
  const theme = useSelectedTheme()
  useThemeInUrl(theme)
  const r =useMemo(() => filterEntries(PACK_ENTRIES, f, { ...ctx, limiteEstrelas: 0 }), [f, ctx])
  const passing = r.lista.flatMap((x) => packById(x.id) ?? [])
  const withFilter = activeFilterCount(f) > 0 || !!f.q.trim() || f.ordem !== 'relevancia'
  const ofTheme = passing.filter((p) => !theme || p.tema === theme)
  const small = useSmallScreen()
  const [open, setOpen] = useState(true)
  useEffect(() => setOpen(!small), [small])
  return (
    <div className={e.ex}>
      <details className={e.caixa} open={open} onToggle={(ev) => setOpen(ev.currentTarget.open)}>
        <summary className={buttonClasses()}>
          {T.t('ex.filters')} {activeFilterCount(f) ? `(${activeFilterCount(f)})` : ''}
        </summary>
        <FilterPanel f={f} mudar={mudar} limpar={limpar} r={r} entradas={PACK_ENTRIES} packs />
      </details>
      <div className={s.coluna}>
        <div className={e.barra}>
          <label className={e.busca}>
            <Icon nome="search" />
            <input type="search" placeholder={T.t('pk.qph')} aria-label={T.t('pk.qaria')} autoComplete="off" value={f.q} onChange={(ev) => mudar((x) => ({ ...x, q: ev.target.value }))} />
          </label>
          <select aria-label={filterText('ordem', T.lang)} value={f.ordem} onChange={(ev) => mudar((x) => ({ ...x, ordem: ev.target.value as SortOrder }))}>
            {SORT_ORDERS.filter((o) => o !== 'novos').map((o) => <option key={o} value={o}>{orderLabel(o, T.lang)}</option>)}
          </select>
        </div>
        <ThemeChips packs={passing} />
        <div className={e.resumo}>
          <p className={e.contagem} aria-live="polite">{T.tn('pk.count', ofTheme.length)}</p>
          {(withFilter || !!theme) && (
            <span className="row-btns">
              {activeFilterCount(f) + (f.q ? 1 : 0) > 0 && (
                <button type="button" className="link" onClick={limpar}>
                  {filterText('limpar', T.lang)}
                </button>
              )}
              <CopyFilterButton />
            </span>
          )}
        </div>
        {ofTheme.length ? (
          <List packs={ofTheme} agrupar={!withFilter && !theme} />
        ) : (
          <Empty>
            <span>
              {filterText('nenhum', T.lang)}{' '}
              <button type="button" className="link" onClick={limpar}>
                {filterText('limpar', T.lang)}
              </button>
            </span>
          </Empty>
        )}
      </div>
    </div>
  )
}

export function Packs() {
  const T = useT()
  return (
    <div className="tela">
      <SectionHeader titulo={T.t('pk.h')} sub={T.t('pk.sub')} principal />
      <Section id="oficiais" titulo={T.t('pk.offH')} sub={T.t('pk.offSub')}>
        <Official />
      </Section>
      <ImportCode />
      <Section id="comunidade" titulo={T.t('pk.commH')} sub={T.t('pk.commSub')}>
        <Community />
      </Section>
    </div>
  )
}
