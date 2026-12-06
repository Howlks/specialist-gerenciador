'use client'
// Packs: the official ones (by theme, with the same search and the same filters as Explore), the setup code and the community showcase.
import Link from 'next/link'
import { useMemo, type CSSProperties } from 'react'
import { SORT_ORDERS, filterEntries, activeFilterCount } from '@specialist-agent/core/filters'
import { filterText } from '@specialist-agent/core/filter-texts'
import { THEMES, themeColor, packById, type Pack } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { SectionHeader, Section } from '@/components/Section'
import { Empty } from '@/components/Empty'
import { ItemGrid } from '../catalog/ItemCard'
import { Community } from '../community/Community'
import { useFilterContext } from '../explore/Explore'
import { PACK_ENTRIES, forPacks } from '../explore/filters'
import { FilterShell } from '../explore/FilterShell'
import { useFilters } from '../explore/useFilters'
import { OpenFromDrive } from '../drive/DriveButtons'
import { PackCard } from './PackCard'
import { ImportCode } from './ImportCode'
import { ThemeChips, useSelectedTheme, useThemeInUrl } from './ThemeChips'
import s from './Packs.module.css'

const PACK_ORDERS = SORT_ORDERS.filter((o) => o !== 'newest')

/** No filter: packs grouped by theme. With a filter or a chosen theme: only the ones that pass, in the requested order. */
function List({ packs, grouped }: { packs: readonly Pack[]; grouped: boolean }) {
  const T = useT()
  if (!grouped) return <ItemGrid>{packs.map((p) => <PackCard key={p.id} pack={p} />)}</ItemGrid>
  const noTheme = packs.filter((p) => !THEMES.includes(p.tema))
  return (
    <div className={s.groups}>
      {THEMES.map((id) => {
        const list = packs.filter((p) => p.tema === id)
        if (!list.length) return null
        return (
          <div key={id}>
            <h3 className={s.groupTitle} style={{ '--c': themeColor(id) } as CSSProperties}>
              <i />
              {T.themeL(id)}
              <span>{list.length}</span>
            </h3>
            <ItemGrid>{list.map((p) => <PackCard key={p.id} pack={p} level={4} />)}</ItemGrid>
          </div>
        )
      })}
      {noTheme.length > 0 && <ItemGrid>{noTheme.map((p) => <PackCard key={p.id} pack={p} />)}</ItemGrid>}
    </div>
  )
}

function Official() {
  const T = useT()
  const { f, change, clear, ready } = useFilters({ save: false, normalize: forPacks })
  const ctx = useFilterContext()
  const theme = useSelectedTheme()
  useThemeInUrl(theme)
  const r = useMemo(() => filterEntries(PACK_ENTRIES, f, { ...ctx, starThreshold: 0 }), [f, ctx])
  const passing = r.list.flatMap((x) => packById(x.id) ?? [])
  const withFilter = activeFilterCount(f) > 0 || !!f.q.trim() || f.order !== 'relevance'
  const ofTheme = passing.filter((p) => !theme || p.tema === theme)
  return (
    <FilterShell
      f={f}
      change={change}
      clear={clear}
      ready={ready}
      r={r}
      entries={PACK_ENTRIES}
      packs
      orders={PACK_ORDERS}
      placeholder={T.t('pk.qph')}
      searchLabel={T.t('pk.qaria')}
      count={T.tn('pk.count', ofTheme.length)}
      found={T.tn('pk.found', ofTheme.length)}
      total={ofTheme.length}
      copy={withFilter || !!theme}
    >
      <ThemeChips packs={passing} />
      {ofTheme.length ? (
        <List packs={ofTheme} grouped={!withFilter && !theme} />
      ) : (
        <Empty>
          <span>
            {filterText('none', T.lang)}{' '}
            <button type="button" className="link" onClick={clear}>
              {filterText('clear', T.lang)}
            </button>
          </span>
        </Empty>
      )}
    </FilterShell>
  )
}

export function Packs() {
  const T = useT()
  return (
    <div className="screen">
      <SectionHeader title={T.t('pk.h')} sub={T.t('pk.sub')} primary />
      <Section id="oficiais" title={T.t('pk.offH')} sub={T.t('pk.offSub')}>
        <Official />
      </Section>
      <ImportCode />
      {/* The profiles by task, linked from here and from /community, not from the header (planned/profile-showcase.md R10). */}
      <p className="note">
        <Link className="link" href="/profiles">
          {T.t('pf.packsLink')}
        </Link>
      </p>
      {/* A pack from Drive opens its preview on /pack, never straight into the setup (site/drive-share.md R6). */}
      <OpenFromDrive />
      <Section id="comunidade" title={T.t('pk.commH')} sub={T.t('pk.commSub')}>
        <Community />
      </Section>
    </div>
  )
}
