import { useEffect, useRef, type KeyboardEvent } from 'react'
import { hasHooksView } from '@specialist-agent/core/hooks-view'
import type { Ai, Entry } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { LoadingStrip, Note, ProgressBar, loadingClass } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Chip, Chips } from '../../components/Chip'
import { SearchField, Toolbar } from '../../components/Field'
import { Row, Table, cell } from '../../components/Table'
import { AI_LABEL, ENTRY_AIS, STATUS_RANK, busyKeys, counts, isInAi, nameOf, statusOf, tabOf, typeOf, type InstalledTab } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import type { Filters } from '../../state/store'
import { EntryRow } from './EntryRow'
import { HooksPanel } from './HooksPanel'
import u from '../../styles/utils.module.css'
import s from './Installed.module.css'

const TYPES = ['all', 'plugin', 'mod', 'skill', 'agent', 'mcp', 'rule', 'app']
const TABS: readonly InstalledTab[] = ['switchable', 'other', 'hooks']
const PANEL = 'inst-panel'
type StatusFilter = Filters['installed']['status']

function matchStatus(f: StatusFilter, s: string | null, e: Entry) {
  return f === 'all' || (f === 'up' && s === 'update') || (f === 'off' && e.enabled === false) || (f === 'dead' && s === 'discontinued') || (f === 'stale' && s === 'stale')
}

/** A check with the list on screen: a thin strip over the tabs, and the list stays usable. */
function CheckStrip() {
  const { t } = useI18n()
  const p = useUi((st) => st.progress.check)
  const count = p?.total ? t('check.count', p.done, p.total) : undefined
  return (
    <LoadingStrip label={t('inst.checking')}>
      <Spinner />
      <span className={loadingClass.stripText}>
        {t('inst.checking')}
        {count && <span aria-hidden="true"> · {count}</span>}
      </span>
      <ProgressBar label={t('inst.checking')} done={p?.done} total={p?.total} valueText={count} className={loadingClass.stripBar} />
    </LoadingStrip>
  )
}

/** Check strip, tabs, search, filters and the installed table. */
export function EntryTable() {
  const i18n = useI18n()
  const { t, tl, lab, locale } = i18n
  const a = useActions()
  const scan = useUi((st) => st.scan)
  const byId = useUi((st) => st.byId)
  const f = useUi((st) => st.filters.installed)
  const jobs = useUi((st) => st.jobs)
  const pending = useUi((st) => st.pending)
  const hooks = useUi((st) => st.hooks)
  const tabButtons = useRef<Partial<Record<InstalledTab, HTMLButtonElement | null>>>({})
  const busy = busyKeys(jobs, pending)
  const name = (e: Entry) => nameOf(e, scan.entries, byId, i18n)
  const kindLabel = (k: string) => (k === 'folder' ? t('k.folder') : lab('kinds', k))

  // The hooks and permissions are read when the screen opens and after each scan: a plugin switched off turns its hooks off (hooks-and-permissions.md R9).
  useEffect(() => {
    void a.loadHooks()
  }, [a, scan.scannedAt])
  // The tab bar only shows when more than one tab has items; the open one starts as the first with items.
  const groups: Record<Exclude<InstalledTab, 'hooks'>, Entry[]> = { switchable: [], other: [] }
  for (const e of scan.entries) groups[tabOf(e)].push(e)
  const hooksShown = hasHooksView(hooks)
  const size = (x: InstalledTab) => (x === 'hooks' ? (hooksShown && hooks ? hooks.hooks.length + hooks.permissions.length : 0) : groups[x].length)
  const shown = (x: InstalledTab) => (x === 'hooks' ? hooksShown : groups[x].length > 0)
  const withItems = TABS.filter(shown)
  const tab = f.tab && shown(f.tab) ? f.tab : (withItems[0] ?? 'switchable')
  const tabbed = withItems.length > 1
  const entries = tab === 'hooks' ? [] : groups[tab]
  const lean = tab === 'other'
  const n = counts(scan, entries)
  const typeCount = (ty: string) => (ty === 'all' ? entries.length : entries.filter((e) => typeOf(e) === ty).length)
  // AI chips (manager-across-ais.md R9): only with entries of more than one AI; an entry without an AI only shows in "all".
  // A skill of a folder two AIs read counts in both.
  const uses = (e: Entry, ai: Ai) => !!e.ai && isInAi(e, ai)
  const aiCount = (ai: Ai) => entries.filter((e) => uses(e, ai)).length
  const ais = ENTRY_AIS.filter((ai) => aiCount(ai))
  const aiFilter = ais.length > 1 && f.ai !== 'all' && ais.includes(f.ai) ? f.ai : 'all'

  const q = f.q.trim().toLowerCase()
  const matchQ = (e: Entry) => !q || [name(e), e.name, e.id, e.description || ''].join(' ').toLowerCase().includes(q)
  const rank = (e: Entry) => STATUS_RANK[statusOf(scan, e) || 'unknown']
  const list = entries
    .filter((e) => aiFilter === 'all' || uses(e, aiFilter))
    .filter((e) => f.type === 'all' || typeOf(e) === f.type)
    .filter((e) => matchStatus(f.status, statusOf(scan, e), e))
    .filter(matchQ)
    .sort((x, y) => rank(y) - rank(x) || name(x).localeCompare(name(y), locale))
  // A search with nothing here, but with results in the other tab: the empty row says so and opens it.
  const otherTab: Exclude<InstalledTab, 'hooks'> = tab === 'switchable' ? 'other' : 'switchable'
  const elsewhere = !list.length && q ? groups[otherTab].filter(matchQ).length : 0
  const tabName = (x: InstalledTab) => t(x === 'switchable' ? 'tab.switchable' : x === 'other' ? 'tab.other' : 'tab.hooks')

  // The chips follow the tab: changing tab keeps the search and sets type and status back to all.
  const openTab = (to: InstalledTab) => to !== tab && a.setFilter('installed', { tab: to, type: 'all', status: 'all', ai: 'all' })
  // Arrow keys, Home and End move between the tabs (WAI-ARIA tabs pattern, automatic activation).
  const onTabKey = (ev: KeyboardEvent) => {
    const i = withItems.indexOf(tab)
    const n = withItems.length
    const step = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0
    const to = ev.key === 'Home' ? 0 : ev.key === 'End' ? n - 1 : step ? (i + step + n) % n : -1
    if (to < 0) return
    ev.preventDefault()
    openTab(withItems[to]!)
    tabButtons.current[withItems[to]!]?.focus()
  }

  const statusChip = (v: StatusFilter, label: string, num: number) => (
    <Chip key={v} pressed={f.status === v} count={num} onClick={() => a.setFilter('installed', { status: v })}>
      {label}
    </Chip>
  )
  return (
    <>
      {scan.checking && <CheckStrip />}
      {tabbed && (
        <div className={s.tabs} role="tablist" aria-label={t('tab.label')} onKeyDown={onTabKey}>
          {withItems.map((x) => (
            <button
              key={x}
              ref={(b) => {
                tabButtons.current[x] = b
              }}
              id={`inst-tab-${x}`}
              type="button"
              role="tab"
              aria-selected={x === tab}
              aria-controls={PANEL}
              tabIndex={x === tab ? 0 : -1}
              onClick={() => openTab(x)}
            >
              {tabName(x)}
              <span className={s.tabCount}>{size(x)}</span>
            </button>
          ))}
        </div>
      )}
      <div className={s.panel} {...(tabbed ? { id: PANEL, role: 'tabpanel', 'aria-labelledby': `inst-tab-${tab}` } : {})}>
        {tab === 'hooks' ? (
          <HooksPanel />
        ) : (
          <>
        {lean && <Note>{t('tab.otherNote', t('a.remove'))}</Note>}
        <Toolbar>
          <SearchField label={t('search')} placeholder={t('search.installed')} value={f.q} onChange={(q) => a.setFilter('installed', { q })} />
          <Chips label={t('f.byStatus')}>
            {statusChip('all', t('f.all'), n.all)}
            {n.up > 0 && statusChip('up', t('f.up'), n.up)}
            {n.off > 0 && statusChip('off', t('f.off'), n.off)}
            {n.dead > 0 && statusChip('dead', t('f.dead'), n.dead)}
            {n.stale > 0 && statusChip('stale', t('f.stale'), n.stale)}
          </Chips>
          {/* The top bar has no room for one more button (analyze-in-the-window.md R6). */}
          <span className={s.address}>
            <Button small icon="search" onClick={a.openAnalyzeAddress}>
              {t('ana.address')}
            </Button>
          </span>
        </Toolbar>
        <Chips label={t('f.byType')}>
          {TYPES.filter((ty) => typeCount(ty)).map((ty) => (
            <Chip key={ty} pressed={f.type === ty} count={typeCount(ty)} onClick={() => a.setFilter('installed', { type: ty })}>
              {ty === 'all' ? t('f.allTypes') : tl('ty.' + ty)}
            </Chip>
          ))}
        </Chips>
        {ais.length > 1 && (
          <Chips label={t('f.byAi')}>
            <Chip pressed={aiFilter === 'all'} count={entries.length} onClick={() => a.setFilter('installed', { ai: 'all' })}>
              {t('f.allAis')}
            </Chip>
            {ais.map((ai) => (
              <Chip key={ai} pressed={aiFilter === ai} count={aiCount(ai)} onClick={() => a.setFilter('installed', { ai })}>
                {AI_LABEL[ai]}
              </Chip>
            ))}
          </Chips>
        )}
        <Table lean={lean}>
          {/* The switch and actions columns have no visible title, only a name for the screen reader (R33). */}
          <Row variant="head">
            {!lean && (
              <div>
                <span className={u.sr}>{t('col.toggle')}</span>
              </div>
            )}
            <div>{t('col.name')}</div>
            <div>{t('col.type')}</div>
            <div className={cell.cver}>{t('col.version')}</div>
            <div>{t('col.status')}</div>
            {!lean && <div>{t('col.uses')}</div>}
            <div>
              <span className={u.sr}>{t('col.actions')}</span>
            </div>
          </Row>
          {list.map((e) => (
            <EntryRow key={e.key} entry={e} name={name(e)} kindLabel={kindLabel(e.kind)} busy={busy.has(e.key)} lean={lean} />
          ))}
          {!list.length && (
            <Row variant="static">
              {!lean && <div />}
              <div className={cell.wide}>
                {elsewhere ? (
                  <span className={s.elsewhere}>
                    <span>{t('f.otherTab', elsewhere, tabName(otherTab))}</span>
                    <Button small onClick={() => openTab(otherTab)}>
                      {t('f.otherTabBtn', tabName(otherTab))}
                    </Button>
                  </span>
                ) : (
                  <span style={{ color: 'var(--muted)' }}>{t('f.none')}</span>
                )}
              </div>
            </Row>
          )}
        </Table>
          </>
        )}
      </div>
    </>
  )
}
