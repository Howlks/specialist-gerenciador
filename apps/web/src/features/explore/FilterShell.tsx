'use client'
// What wraps a filtered list (Explore and Packs): the search bar stuck under the header with the count and the active
// filters, the filter column that stays in view on a wide screen, and the filter sheet on a small one.
// The bar measures itself (--bar-h) so the column, the anchors and the focus land below it, not under it.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { activeFilterCount, emptyFilter, type Entry, type Filter, type FilterResult, type SortOrder } from '@specialist-agent/core/filters'
import { filterText, orderLabel } from '@specialist-agent/core/filter-texts'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Sheet } from '@/components/Sheet'
import { useToast } from '@/components/Toast'
import { ActiveFilters } from './ActiveFilters'
import { FilterPanel } from './FilterPanel'
import s from './FilterShell.module.css'

/** Up to this width the filters live in the sheet (the same breakpoint as the CSS). */
export const NARROW = '(max-width:880px)'
/** The count is announced once the typing or the clicking stops. */
const ANNOUNCE_MS = 700
/** Mark from filter-script.ts: a filter from the link is about to apply. */
const WAIT = 'filter-wait'

function subscribe(onChange: () => void) {
  const mq = matchMedia(NARROW)
  mq.addEventListener?.('change', onChange)
  return () => mq.removeEventListener?.('change', onChange)
}

/** Small screen: false in the HTML and during hydration (the CSS already hides the column there), then the real answer. */
export const useNarrow = () => useSyncExternalStore(subscribe, () => matchMedia(NARROW).matches, () => false)

/** Copies the address with the filter (the URL already has everything). */
function CopyFilterButton() {
  const T = useT()
  const notify = useToast()
  const label = filterText('copy', T.lang)
  const copy = () => {
    void navigator.clipboard?.writeText(location.href).then(
      () => notify(filterText('copied', T.lang)),
      () => undefined,
    )
  }
  return (
    <button type="button" className={s.copy} onClick={copy} aria-label={label} title={label}>
      <Icon name="copy" />
      <span className={s.copyText}>{label}</span>
    </button>
  )
}

/** Count badge; the parentheses are only for the screen reader ("Filtros (3)"). The space before it only counts for
 *  the name: every place that shows it is a flex row, where the gap does the spacing. */
function Badge({ n }: { n: number }) {
  return (
    <>
      {' '}
      <span className={s.badge}>
        <span className="sr">(</span>
        {n}
        <span className="sr">)</span>
      </span>
    </>
  )
}

interface Props {
  f: Filter
  change: (update: Filter | ((f: Filter) => Filter)) => void
  clear: () => void
  /** The filter of the link is applied (useFilters): the list hidden by `html.filter-wait` can show. */
  ready: boolean
  r: FilterResult
  entries: readonly Entry[]
  /** Packs: the panel without "projetos novos". */
  packs?: boolean
  orders: readonly SortOrder[]
  placeholder: string
  searchLabel: string
  /** Visible count ("130 projetos"). */
  count: string
  /** What the screen reader hears after a change ("130 projetos encontrados"). */
  found: string
  /** Results the sheet button shows. */
  total: number
  /** Shows "Copiar link do filtro". */
  copy: boolean
  children: ReactNode
}

export function FilterShell({ f, change, clear, ready, r, entries, packs, orders, placeholder, searchLabel, count, found, total, copy, children }: Props) {
  const T = useT()
  const lang = T.lang
  const n = activeFilterCount(f)
  const narrow = useNarrow()
  const [sheet, setSheet] = useState(false)
  const sheetId = useId()
  const shell = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  // Each change made here (not the filter read from the link on open) counts: it is announced and brings the results back to the top.
  const [tick, setTick] = useState(0)
  const [said, setSaid] = useState('')
  const userChange = useCallback<Props['change']>((u) => {
    change(u)
    setTick((t) => t + 1)
  }, [change])
  const userClear = useCallback(() => {
    clear()
    setTick((t) => t + 1)
  }, [clear])
  const clearFilters = () => userChange((x) => ({ ...emptyFilter(), q: x.q, order: x.order }))
  const setQuery = (q: string) => userChange((x) => ({ ...x, q }))

  // The list hidden before the first paint (filter-script.ts) shows in the same frame as the filter of the link.
  useLayoutEffect(() => {
    if (ready) document.documentElement.classList.remove(WAIT)
  }, [ready])

  // Bar height for the column and the anchors; "stuck" for the surface, the hairline and the shadow.
  useEffect(() => {
    const b = bar.current
    const box = shell.current
    if (!b || !box) return
    let frame = 0
    const check = () => {
      frame = 0
      const top = parseFloat(getComputedStyle(b).top) || 0
      if (scrollY > 0 && b.getBoundingClientRect().top <= top + 0.5) b.setAttribute('data-stuck', '')
      else b.removeAttribute('data-stuck')
    }
    const later = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    const size = () => {
      box.style.setProperty('--bar-h', `${Math.round(b.getBoundingClientRect().height)}px`)
      later()
    }
    size()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size)
    ro?.observe(b)
    addEventListener('scroll', later, { passive: true })
    addEventListener('resize', later)
    return () => {
      ro?.disconnect()
      removeEventListener('scroll', later)
      removeEventListener('resize', later)
      cancelAnimationFrame(frame)
    }
  }, [])

  // After a change, a list scrolled past its start goes back to it (the bar just stuck, the first results below it).
  useEffect(() => {
    if (!tick) return
    const b = bar.current
    const box = shell.current
    if (!b || !box) return
    const start = box.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(b).top) || 0)
    if (Number.isFinite(start) && scrollY > start + 1) scrollTo({ top: start, behavior: 'instant' })
  }, [tick])

  // A polite announcement once the typing or the clicking stops, never on open.
  useEffect(() => {
    if (!tick) return
    const t = setTimeout(() => setSaid(found), ANNOUNCE_MS)
    return () => clearTimeout(t)
  }, [tick, found])

  // "/" goes to the search, as on GitHub (not while typing or with a window open).
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return
      e.preventDefault()
      search.current?.focus()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])

  // The sheet only exists on a small screen: growing past it closes the sheet.
  useEffect(() => {
    if (!narrow) setSheet(false)
  }, [narrow])

  const order = (
    <select aria-label={filterText('order', lang)} value={f.order} onChange={(e) => userChange((x) => ({ ...x, order: e.target.value as SortOrder }))}>
      {orders.map((o) => <option key={o} value={o}>{orderLabel(o, lang)}</option>)}
    </select>
  )
  const panel = <FilterPanel f={f} change={userChange} r={r} entries={entries} packs={packs} />
  return (
    <div ref={shell} className={s.shell}>
      <div ref={bar} className={s.bar} role="search">
        <div className={s.row}>
          <div className={s.search}>
            <Icon name="search" className={s.searchIcon} />
            <input
              ref={search}
              className={s.input}
              type="search"
              enterKeyHint="search"
              placeholder={placeholder}
              aria-label={searchLabel}
              aria-keyshortcuts="/"
              autoComplete="off"
              spellCheck={false}
              value={f.q}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && f.q) {
                  e.preventDefault()
                  setQuery('')
                }
              }}
            />
            {f.q ? (
              <button
                type="button"
                className={s.clearQ}
                aria-label={T.t('ex.clearSearch')}
                onClick={() => {
                  setQuery('')
                  search.current?.focus()
                }}
              >
                <Icon name="x" />
              </button>
            ) : (
              <kbd className={s.kbd} aria-hidden="true">/</kbd>
            )}
          </div>
          {!narrow && (
            <span className={`${s.pick} ${s.sort}`}>
              {order}
              <Icon name="chevron" />
            </span>
          )}
          <button
            ref={opener}
            type="button"
            className={s.filtersBtn}
            aria-haspopup="dialog"
            aria-expanded={sheet}
            aria-controls={narrow ? sheetId : undefined}
            data-on={n ? '' : undefined}
            onClick={() => setSheet(true)}
          >
            <Icon name="sliders" />
            <span>{filterText('filters', lang)}</span>
            {n > 0 && <Badge n={n} />}
          </button>
        </div>
        <div className={s.meta}>
          <p className={s.count}>{count}</p>
          <ActiveFilters f={f} change={userChange} clear={userClear} onEmpty={() => search.current?.focus()} />
          {copy && <CopyFilterButton />}
        </div>
        <p className="sr" role="status">{said}</p>
      </div>
      <div className={s.body}>
        {!narrow && (
          <aside className={s.side} aria-label={filterText('filters', lang)}>
            <p className={s.sideHead}>
              {filterText('filters', lang)}
              {n > 0 && <Badge n={n} />}
            </p>
            {panel}
          </aside>
        )}
        <div className={s.results}>{children}</div>
      </div>
      {narrow && (
        <Sheet
          id={sheetId}
          open={sheet}
          onClose={() => setSheet(false)}
          returnTo={opener}
          title={
            <>
              {filterText('filters', lang)}
              {n > 0 && <Badge n={n} />}
            </>
          }
          footer={
            <>
              <Button size="lg" className={s.sheetClear} onClick={clearFilters} disabled={!n}>
                {T.t('ex.sheetClear')}
              </Button>
              <Button size="lg" variant="pri" className={s.sheetShow} onClick={() => setSheet(false)}>
                {total ? T.tn('ex.showN', total) : T.t('ex.showNone')}
              </Button>
            </>
          }
        >
          <label className={s.sheetSort}>
            <span className="lbl">{filterText('order', lang)}</span>
            <span className={s.pick}>
              {order}
              <Icon name="chevron" />
            </span>
          </label>
          {panel}
        </Sheet>
      )}
    </div>
  )
}
