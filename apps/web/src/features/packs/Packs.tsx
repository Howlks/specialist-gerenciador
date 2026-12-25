'use client'
// Packs: the official ones (a search field, the theme chips and the groups by theme), the setup code and the community
// showcase. The filter column and the sort order are Explore's: this page has neither (site/packs.md R3, R20).
import Link from '@/components/SiteLink'
import { useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from 'react'
import { activeFilterCount, emptyFilter, filterEntries, type Filter } from '@specialist-agent/core/filters'
import { filterText } from '@specialist-agent/core/filter-texts'
import { THEMES, themeColor, packById, type Pack } from '@/lib/catalog'
import { changeState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { SectionHeader, Section } from '@/components/Section'
import { Empty } from '@/components/Empty'
import { Icon } from '@/components/Icon'
import { ItemGrid } from '../catalog/ItemCard'
import { Community } from '../community/Community'
import { COMMUNITY_PACKS } from '../community/data'
import { ExploreTabs } from '../explore/ExploreTabs'
import { PACK_ENTRIES } from '../explore/filters'
import { useFilters } from '../explore/useFilters'
import { OpenFromDrive } from '../drive/DriveButtons'
import { PackCard } from './PackCard'
import { ImportCode } from './ImportCode'
import { ThemeChips, useSelectedTheme, useThemeInUrl } from './ThemeChips'
import s from './Packs.module.css'

/** The count is announced once the typing stops (R19). */
const ANNOUNCE_MS = 700
/** Mark from filter-script.ts: the search or the theme of the link is about to apply. */
const WAIT = 'filter-wait'

/**
 * What the packs page keeps from the link: only the search, `q`. A filter group, a sort order or "projetos novos" from an
 * Explore link is dropped, and the URL is rewritten without it (R3). The same object when nothing changes.
 */
function searchOnly(f: Filter): Filter {
  return activeFilterCount(f) === 0 && f.order === 'relevance' ? f : { ...emptyFilter(), q: f.q }
}

/** No search and no theme: packs grouped by theme. With a search or a chosen theme: one grid, by relevance (R1, R2). */
function List({ packs, grouped }: { packs: readonly Pack[]; grouped: boolean }) {
  const T = useT()
  if (!grouped) return <ItemGrid>{packs.map((p, i) => <PackCard key={p.id} pack={p} first={i === 0} />)}</ItemGrid>
  const noTheme = packs.filter((p) => !THEMES.includes(p.theme))
  // The first card on the screen loads its cover at once (site/pack-cover.md R5): the first theme's first pack.
  const firstId = (THEMES.flatMap((id) => packs.filter((p) => p.theme === id))[0] ?? noTheme[0])?.id
  return (
    <div className={s.groups}>
      {THEMES.map((id) => {
        const list = packs.filter((p) => p.theme === id)
        if (!list.length) return null
        return (
          <div key={id}>
            <h3 className={s.groupTitle} style={{ '--c': themeColor(id) } as CSSProperties}>
              <i />
              {T.themeL(id)}
              <span>{list.length}</span>
            </h3>
            <ItemGrid>{list.map((p) => <PackCard key={p.id} pack={p} level={4} first={p.id === firstId} />)}</ItemGrid>
          </div>
        )
      })}
      {noTheme.length > 0 && <ItemGrid>{noTheme.map((p) => <PackCard key={p.id} pack={p} first={p.id === firstId} />)}</ItemGrid>}
    </div>
  )
}

function Official() {
  const T = useT()
  const { f, change, clear, ready } = useFilters({ save: false, normalize: searchOnly })
  const theme = useSelectedTheme()
  useThemeInUrl(theme)
  const r = useMemo(() => filterEntries(PACK_ENTRIES, f, { now: 0 }), [f])
  const passing = r.list.flatMap((x) => packById(x.id) ?? [])
  const ofTheme = passing.filter((p) => !theme || p.theme === theme)
  const found = T.tn('pk.found', ofTheme.length)
  // Each search typed here (not the one read from the link on open) is announced once the typing stops.
  const [typed, setTyped] = useState(0)
  const [said, setSaid] = useState('')
  // The list hidden before the first paint (filter-script.ts) shows in the same frame as the search of the link.
  useLayoutEffect(() => {
    if (ready) document.documentElement.classList.remove(WAIT)
  }, [ready])
  useEffect(() => {
    if (!typed) return
    const t = setTimeout(() => setSaid(found), ANNOUNCE_MS)
    return () => clearTimeout(t)
  }, [typed, found])
  const search = (q: string) => {
    change((x) => ({ ...x, q }))
    setTyped((n) => n + 1)
  }
  const clearAll = () => {
    clear()
    changeState((e) => ({ ...e, theme: '' }))
  }
  return (
    <div className={s.official}>
      <div className={s.search} role="search">
        <Icon name="search" className={s.searchIcon} />
        <input
          className={s.input}
          type="search"
          enterKeyHint="search"
          placeholder={T.t('pk.qph')}
          aria-label={T.t('pk.qaria')}
          autoComplete="off"
          spellCheck={false}
          value={f.q}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <ThemeChips packs={passing} />
      <p className="sr" role="status">
        {said}
      </p>
      <div className={s.results}>
        {ofTheme.length ? (
          <List packs={ofTheme} grouped={!f.q.trim() && !theme} />
        ) : (
          <Empty>
            <span>
              {filterText('none', T.lang)}{' '}
              <button type="button" className="link" onClick={clearAll}>
                {filterText('clear', T.lang)}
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
    <div className="screen">
      <ExploreTabs current="packs" />
      <SectionHeader title={T.t('pk.h')} sub={T.t('pk.sub')} primary />
      <Section id="oficiais" title={T.t('pk.offH')} sub={T.t('pk.offSub')}>
        <Official />
      </Section>
      <ImportCode />
      {/* The profiles by task, linked from here and from /community, not from the header (site/profile-showcase.md R10). */}
      <p className="note">
        <Link className="link" href="/profiles">
          {T.t('pf.packsLink')}
        </Link>
      </p>
      {/* A pack from Drive opens its preview on /pack, never straight into the setup (site/drive-share.md R6). */}
      <OpenFromDrive />
      {/* The community showcase only with an approved pack (community.md R8). */}
      {COMMUNITY_PACKS.length > 0 && (
        <Section id="comunidade" title={T.t('pk.commH')} sub={T.t('pk.commSub')}>
          <Community />
        </Section>
      )}
    </div>
  )
}
