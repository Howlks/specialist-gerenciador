import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  CONTRIB_STEPS, DAY_STEPS, SCORE_STEPS, STAR_STEPS, hasScores, sortOrders, toggle, itemEntries, notEnoughDisk, filterEntries, emptyFilter, activeFilterCount, toParams,
  facetValues, type FilterContext, type Facet, type Filter, type SortOrder,
} from '@specialist-agent/core/filters'
import { daysLabel, groupLabel, orderLabel, valueLabel, filterText, scoreLabel } from '@specialist-agent/core/filter-texts'
import { newerNote } from '@specialist-agent/core/newer-types'
import type { Catalog as CoreCatalog } from '@specialist-agent/core/types'
import type { CatalogItem } from '../../../../shared/catalog'
import { Got, Kind, PrivateTag, Stars, Tag } from '../../components/Badges'
import { Button } from '../../components/Button'
import { Banner, Empty } from '../../components/Blocks'
import { Chip, Chips } from '../../components/Chip'
import { SearchField, Select, Toolbar } from '../../components/Field'
import { Icon } from '../../components/Icon'
import { ItemCard } from '../../components/ItemCard'
import { SecurityBadge } from '../../components/SecurityBadge'
import { VerdictBadge } from '../../components/VerdictBadge'
import { useJudge } from '../../hooks/useVerdict'
import { blockedReason, isAdvancedItem, isNewItem } from '../../lib/catalog'
import { installedIds, statusOf } from '../../state/derived'
import { DestinationNote } from '../plan/Destination'
import { useActions, useI18n, useUi } from '../../state/context'
import { DISCOVER_HASH } from '../../state/store'
import { TopBar } from '../shell/TopBar'
import { PrivateProblem } from '../team/PrivateProblem'
import { CommunityPacks, Trending } from './Community'
import s from './Discover.module.css'

export function DiscoverTop() {
  const { t } = useI18n()
  const total = useUi((st) => st.catalog.items.length)
  return <TopBar title={t('nav.discover')} sub={t('disc.sub', total)} />
}

function DiscoverCard({ m, have }: { m: CatalogItem; have: boolean }) {
  const { t, tx, lab, fmtNum, lang } = useI18n()
  const catalog = useUi((st) => st.catalog)
  const { openPlan } = useActions()
  // Curation blocked it (security-phase-2 R13): the button says so and is disabled.
  const blocked = blockedReason(m, t('security.label.blocked'), lang)
  return (
    <ItemCard
      id={m.id}
      title={tx(m, 'name')}
      tags={
        <>
          {m.official ? <Tag tone="official">{t('official')}</Tag> : null}
          <PrivateTag of={m} />
          {isNewItem(m, catalog) && <Tag>{t('new')}</Tag>}
          {isAdvancedItem(m, catalog.packs) && <Tag tone="risk">{t('adv.tag')}</Tag>}
        </>
      }
      meta={
        <>
          <Kind kind={m.kind} label={lab('kinds', m.kind)} />
          <Stars count={m.gh?.stars || 0} text={fmtNum(m.gh?.stars)} />
          <SecurityBadge item={m} />
        </>
      }
      text={
        <>
          <b className={s.sub}>{tx(m, 'sub')}.</b> {tx(m, 'what')}
        </>
      }
      foot={
        <>
          <VerdictBadge item={m} />
          {have ? (
            <Got>{t('got')}</Got>
          ) : (
            <Button
              small
              aria-label={blocked ? `${tx(m, 'name')}: ${blocked}` : t('a.named', t('a.install'), tx(m, 'name'))}
              title={blocked || undefined}
              disabled={!!blocked}
              onClick={(e) => (e.stopPropagation(), void openPlan([m.id], 'app'))}
            >
              {blocked ? t('security.label.blocked') : t('a.install')}
            </Button>
          )}
        </>
      }
    />
  )
}

/** Groups with many values: only the ones that have results (or are checked). */
const LONG_FACETS: readonly Facet[] = ['cat', 'license', 'language']
/** Id of the filter panel, pointed to by the "Filtros" button. */
const PANEL = 'discover-filters'
const GROUPS: readonly Facet[] = ['status', 'kind', 'target', 'use', 'os', 'gpu', 'env', 'security', 'media', 'size', 'network', 'access', 'cat', 'license', 'language']

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={s.group} role="group" aria-label={title}>
      <span className={s.groupTitle}>{title}</span>
      {children}
    </div>
  )
}

/** The filter lives in the # of the window: reloading or saving the link opens Discover with it. */
function useUrlFilter(f: Filter) {
  useEffect(() => {
    const p = toParams(f).toString()
    history.replaceState(history.state, '', location.pathname + location.search + DISCOVER_HASH + (p ? `?${p}` : ''))
  }, [f])
  useEffect(() => () => history.replaceState(history.state, '', location.pathname + location.search), [])
}

export function DiscoverBody() {
  const { t, lang, lab, envShort, fmtNum } = useI18n()
  const a = useActions()
  const catalog = useUi((st) => st.catalog)
  const scan = useUi((st) => st.scan)
  const destination = useUi((st) => st.destination)
  const disk = useUi((st) => st.hw?.freeDisk ?? null)
  const f = useUi((st) => st.filters.discover)
  const judge = useJudge()
  // The panel opens on its own when a filter is already checked (for example, coming from a link); otherwise, the list comes first.
  const [isOpen, setIsOpen] = useState(() => activeFilterCount(f) > 0)
  const change = (next: Filter) => a.setFilter('discover', next)
  useUrlFilter(f)
  const entries = useMemo(() => itemEntries(catalog as unknown as CoreCatalog), [catalog])
  const newer = newerNote(catalog as unknown as CoreCatalog)
  const byId = useUi((st) => st.byId)
  const ctx = useMemo<FilterContext>(() => {
    const attrs = new Map(entries.map((e) => [e.id, e.attrs]))
    const have = installedIds(scan.entries, destination)
    const update = new Set(scan.entries.filter((e) => e.itemId && statusOf(scan, e) === 'update').map((e) => e.itemId!))
    return {
      now: Date.parse(catalog.updatedAt) || Date.now(),
      lang,
      doesNotFit: (id) => {
        const m = byId[id]
        return !!m && (judge(m).k === 'no' || notEnoughDisk(attrs.get(id)!, disk))
      },
      status: (id) => (update.has(id) ? 'update' : have.has(id) ? 'installed' : null),
    }
  }, [entries, scan, destination, catalog.updatedAt, lang, byId, judge, disk])
  const r = useMemo(() => filterEntries(entries, f, ctx), [entries, f, ctx])
  const have = useMemo(() => installedIds(scan.entries, destination), [scan.entries, destination])
  const n = activeFilterCount(f)
  const filtered = n > 0 || !!f.q
  const search = useRef<HTMLInputElement>(null)
  // Clearing keeps the order (R2). Both "Limpar tudo" buttons hide themselves on click, so the focus goes to the search (R18).
  const clear = () => {
    change({ ...emptyFilter(), order: f.order })
    search.current?.focus()
  }
  const label = (k: Facet, v: string) => (k === 'kind' ? lab('kinds', v) : k === 'cat' ? lab('categories', v) : k === 'env' ? envShort(v) : valueLabel(k, v, lang))
  const group = (k: Facet) => {
    const counts = r.counts.f[k]
    const checked = f.f[k] || []
    const values = facetValues(k, entries, catalog).filter((v) => checked.includes(v) || counts[v] || !LONG_FACETS.includes(k))
    if (!values.length) return null
    return (
      <Group key={k} title={groupLabel(k, lang)}>
        <Chips>
          {values.map((v) => (
            <Chip key={v} pressed={checked.includes(v)} count={counts[v] || 0} disabled={!counts[v] && !checked.includes(v)} onClick={() => change(toggle(f, k, v))}>
              {label(k, v)}
            </Chip>
          ))}
        </Chips>
      </Group>
    )
  }
  const toNumber = (v: number) => (v ? fmtNum(v) : filterText('any', lang))
  return (
    <>
      <PrivateProblem />
      {newer && (
        <Banner tone="info" icon="up">
          {newer[lang]} {t('newer.how')}
        </Banner>
      )}
      <DestinationNote />
      <Toolbar>
        <SearchField grow inputRef={search} label={t('search')} placeholder={t('search.discover')} value={f.q} onChange={(q) => change({ ...f, q })} />
        <Select label={filterText('order', lang)} value={f.order} onChange={(order) => change({ ...f, order: order as SortOrder })} options={sortOrders(entries, f.order).map((o) => ({ value: o, label: orderLabel(o, lang) }))} />
        <Chip pressed={f.fits} count={r.counts.fits} onClick={() => change({ ...f, fits: !f.fits })}>
          <Icon name="cpu" />
          {t('disc.fits')}
        </Chip>
        {/* The new ones always appear here; "novos" only arrives by link and counts in "Filtros (n)": the chip lets it be turned off. */}
        {f.newProjects && (
          <Chip pressed onClick={() => change({ ...f, newProjects: false })}>
            {filterText('newProjects', lang)}
            <Icon name="x" />
          </Chip>
        )}
        <Button small aria-expanded={isOpen} aria-controls={PANEL} onClick={() => setIsOpen(!isOpen)}>
          {filterText('filters', lang)}
          {n ? ` (${n})` : ''}
        </Button>
        {filtered && (
          <Button small variant="ghost" onClick={clear}>
            {filterText('clear', lang)}
          </Button>
        )}
      </Toolbar>
      {isOpen && (
        <div className={s.panel} id={PANEL}>
          {GROUPS.map(group)}
          <Group title={filterText('stars', lang)}>
            <div className={s.ranges}>
              <Select label={`${filterText('stars', lang)}: ${filterText('from', lang)}`} value={String(f.minStars)} onChange={(v) => change({ ...f, minStars: Number(v) })} options={STAR_STEPS.map((v) => ({ value: String(v), label: `${filterText('from', lang)} ${toNumber(v)} (${r.counts.stars[v] ?? 0})` }))} />
              <Select label={`${filterText('stars', lang)}: ${filterText('upTo', lang)}`} value={String(f.maxStars)} onChange={(v) => change({ ...f, maxStars: Number(v) })} options={[0, ...STAR_STEPS.slice(1)].map((v) => ({ value: String(v), label: `${filterText('upTo', lang)} ${toNumber(v)}` }))} />
            </div>
          </Group>
          <Group title={`${filterText('contrib', lang)} · ${filterText('days', lang)}`}>
            <div className={s.ranges}>
              <Select label={filterText('contrib', lang)} value={String(f.contrib)} onChange={(v) => change({ ...f, contrib: Number(v) })} options={CONTRIB_STEPS.map((v) => ({ value: String(v), label: v ? `${v}+` : filterText('any', lang) }))} />
              <Select label={filterText('days', lang)} value={String(f.days)} onChange={(v) => change({ ...f, days: Number(v) })} options={DAY_STEPS.map((d) => ({ value: String(d), label: `${daysLabel(d, lang)} (${r.counts.days[d] ?? 0})` }))} />
            </div>
          </Group>
          {hasScores(entries) && (
            <Group title={filterText('score', lang)}>
              <div className={s.ranges}>
                <Select label={filterText('score', lang)} value={String(f.minScore)} onChange={(v) => change({ ...f, minScore: Number(v) })} options={[...new Set([...SCORE_STEPS, f.minScore])].sort((x, y) => x - y).map((v) => ({ value: String(v), label: scoreLabel(v, lang) }))} />
              </div>
            </Group>
          )}
          <Group title={filterText('more', lang)}>
            <Chips>
              <Chip pressed={f.funding} count={r.counts.funding} onClick={() => change({ ...f, funding: !f.funding })}>
                {filterText('funding', lang)}
              </Chip>
            </Chips>
          </Group>
        </div>
      )}
      {/* The community and the week's trending items only above the unfiltered list (community.md R9). */}
      {!n && !f.q && (
        <>
          <CommunityPacks have={have} />
          <Trending entries={entries} ctx={ctx} have={have} />
        </>
      )}
      <p className={s.count} aria-live="polite">
        {t('disc.count', r.list.length)}
      </p>
      <div className={s.grid}>
        {r.list.length ? (
          r.list.flatMap((e) => byId[e.id] ?? []).map((m) => <DiscoverCard key={m.id} m={m} have={have.has(m.id)} />)
        ) : (
          // Across the whole grid, with the way out when a filter or a search caused it; with nothing filtered, the catalog is empty (R18).
          <Empty className={s.none} title={filtered ? t('f.none') : t('disc.empty')}>
            {filtered && (
              <Button onClick={clear}>{filterText('clear', lang)}</Button>
            )}
          </Empty>
        )}
      </div>
    </>
  )
}
