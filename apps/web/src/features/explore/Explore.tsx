'use client'
// Explore: typo-tolerant search, combinable filters (saved in the URL), counts and order.
// The search, the count and the active filters stay stuck under the header (FilterShell). With a search, the packs it
// finds come first, in a row above the items (PackMatches).
import { useMemo } from 'react'
import { sortOrders, notEnoughDisk, filterEntries, activeFilterCount, toParams, type FilterContext } from '@specialist-agent/core/filters'
import { filterText } from '@specialist-agent/core/filter-texts'
import { CATALOG, STAR_THRESHOLD, itemById } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { SectionHeader } from '@/components/Section'
import { Button } from '@/components/Button'
import { Empty } from '@/components/Empty'
import { ItemCard, ItemGrid } from '../catalog/ItemCard'
import { useAccount } from '../account/AccountProvider'
import { useVerdict } from '../my-pc/usePC'
import { ITEM_ENTRIES } from './filters'
import { FilterShell } from './FilterShell'
import { ExploreTabs } from './ExploreTabs'
import { PackMatches } from './PackMatches'
import { TrendingWeek } from './TrendingWeek'
import { useFilters } from './useFilters'
import { PAGE_SIZE, useShowMore } from './useShowMore'
import s from './Explore.module.css'

const ATR = new Map(ITEM_ENTRIES.map((e) => [e.id, e.attrs]))

/** What the filter needs to know about the user: whether each item runs on their PC and what they already have installed. */
export function useFilterContext(): FilterContext {
  const T = useT()
  const verdictOf = useVerdict()
  const { have, pc } = useAppState()
  const account = useAccount()
  return useMemo(() => {
    const free = pc.disk ? Number(pc.disk) : null
    return {
      now: T.now,
      starThreshold: STAR_THRESHOLD,
      lang: T.lang,
      doesNotFit: (id: string) => {
        const m = itemById(id)
        return !!m && (verdictOf(m).k === 'no' || notEnoughDisk(ATR.get(id)!, free))
      },
      status: (id: string) => (have.includes(id) || account.computersWith(id).length ? 'installed' : null),
    }
  }, [T, verdictOf, have, pc.disk, account])
}

export function Explore() {
  const T = useT()
  const { f, change, clear, ready } = useFilters()
  const ctx = useFilterContext()
  const r = useMemo(() => filterEntries(ITEM_ENTRIES, f, ctx), [f, ctx])
  const total = r.list.length
  const { shown, more, grid } = useShowMore(toParams(f).toString(), total, ready)
  return (
    <div className="screen">
      <ExploreTabs current="items" />
      <SectionHeader title={T.t('ex.h')} sub={T.t('ex.sub', { date: T.data(CATALOG.updatedAt) })} primary />
      <FilterShell
        f={f}
        change={change}
        clear={clear}
        ready={ready}
        r={r}
        entries={ITEM_ENTRIES}
        orders={sortOrders(ITEM_ENTRIES, f.order)}
        placeholder={T.t('ex.qph')}
        searchLabel={T.t('ex.qaria')}
        count={T.tn('ex.count', total)}
        found={T.tn('ex.found', total)}
        total={total}
        copy={activeFilterCount(f) > 0 || !!f.q}
      >
        <PackMatches q={f.q} />
        {r.counts.newProjects > 0 && (
          <p className={s.hidden}>
            {T.tn('ex.hidden', r.counts.newProjects, { min: STAR_THRESHOLD })}
            {' · '}
            <button type="button" className="link" onClick={() => change((x) => ({ ...x, newProjects: true }))}>
              {T.t('ex.show')}
            </button>
          </p>
        )}
        {activeFilterCount(f) === 0 && !f.q && f.order !== 'trending' && (
          <TrendingWeek items={r.list.flatMap((e) => itemById(e.id) ?? [])} onSeeAll={() => change((x) => ({ ...x, order: 'trending' }))} />
        )}
        {total ? (
          <>
            <div ref={grid} className={ready ? undefined : s.whole}>
              <ItemGrid>{r.list.slice(0, shown).flatMap((e) => itemById(e.id) ?? []).map((m) => <ItemCard key={m.id} item={m} />)}</ItemGrid>
            </div>
            {shown < total && (
              <div className={s.more}>
                <p className="note">{T.t('ex.shown', { n: shown, total })}</p>
                <Button onClick={more}>{T.t('ex.more', { n: Math.min(PAGE_SIZE, total - shown) })}</Button>
              </div>
            )}
          </>
        ) : (
          <Empty>
            <span>
              {T.t('ex.none')}{' '}
              <button type="button" className="link" onClick={clear}>
                {filterText('clear', T.lang)}
              </button>
            </span>
          </Empty>
        )}
      </FilterShell>
    </div>
  )
}
