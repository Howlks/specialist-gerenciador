'use client'
// The /compare page (site/compare-items.md R4 to R8): the items of `?items=` side by side, one column each, in a real
// table. The query is read in the browser: the page has nothing of its own in the build.
import Link from '@/components/SiteLink'
import { useSyncExternalStore, type ReactNode } from 'react'
import { groupLabel } from '@specialist-agent/core/filter-texts'
import { itemById, type Item } from '@/lib/catalog'
import { itemRoute } from '@/lib/seo'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { SectionHeader } from '@/components/Section'
import { Cables } from '../catalog/Cables'
import { PlugButton } from '../catalog/ItemCard'
import { ITEM_ENTRIES, facetValueLabel } from '../explore/filters'
import { VerdictRow } from '../my-pc/VerdictRow'
import { useVerdict } from '../my-pc/usePC'
import { SecuritySeal } from '../security/SecuritySeal'
import { labelOf, notRead } from '../security/security'
import { contextInfo } from '../setup/resolve'
import { idsFromSearch, sizeText, useCompareActions } from './compare-items'
import s from './Compare.module.css'

const ATTRS = new Map(ITEM_ENTRIES.map((e) => [e.id, e.attrs]))

// The query as a small store: read after the commit too, so a client navigation that changes the address shows the new
// items; `replaceItems` changes it in place.
const listeners = new Set<() => void>()
function subscribe(f: () => void) {
  listeners.add(f)
  window.addEventListener('popstate', f)
  return () => {
    listeners.delete(f)
    window.removeEventListener('popstate', f)
  }
}
const useSearch = () => useSyncExternalStore(subscribe, () => location.search, () => null)

/** Writes `?items=` (keeping the other parameters, `?lang=` too) without a new history entry. */
function replaceItems(ids: readonly string[]) {
  const u = new URL(location.href)
  if (ids.length) u.searchParams.set('items', ids.join(','))
  else u.searchParams.delete('items')
  history.replaceState(history.state, '', u.pathname + u.search.replace(/%2C/gi, ',') + u.hash)
  for (const f of listeners) f()
}

/** "A, B e C". */
const joinNames = (names: string[], T: Translator) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')}${T.t('ui.and')}${names[names.length - 1]}`)

function SealCell({ item }: { item: Item }) {
  const T = useT()
  // The pack page's rule (site/pack-page.md R3): "Não lido" without a reading; the label beside the seal, none for risk
  // nor for "Código não lido", which the seal already says.
  if (notRead(item)) return <span className={s.muted}>{T.t('pp.notRead')}</span>
  const label = labelOf(item)
  return (
    <div className={s.stack}>
      <SecuritySeal item={item} />
      {label && label !== 'risk' && label !== 'not-analyzed' && (
        <span className={s.muted} title={T.t(`security.labelTip.${label}` as 'security.labelTip.pinned')}>
          {T.t(`security.label.${label}` as 'security.label.pinned')}
        </span>
      )}
    </div>
  )
}

function WeightCell({ item }: { item: Item }) {
  const T = useT()
  const ctx = contextInfo([item], T)
  return (
    <div className={s.stack}>
      <span>{ctx.label}</span>
      {typeof item.toolsTok === 'number' && <span className={s.muted}>{T.t('cmp.tok', { n: T.num(item.toolsTok) })}</span>}
    </div>
  )
}

function VerdictCell({ item }: { item: Item }) {
  const v = useVerdict()(item)
  return <VerdictRow k={v.k} text={v.t} hint={v.d} />
}

/** A list of filter values (the Explore names), or "Não informado" when there is none. */
function Values({ k, values }: { k: 'target' | 'os'; values: readonly string[] }) {
  const T = useT()
  return <>{(values.length ? values : ['?']).map((v) => facetValueLabel(k, v, T)).join(', ')}</>
}

interface Row {
  id: string
  label: (T: Translator) => string
  cell: (m: Item, T: Translator) => ReactNode
}

const t = (k: Key) => (T: Translator) => T.t(k)

/** The rows, in order (R6). Each one reads what the card and the drawer already show. */
const ROWS: readonly Row[] = [
  { id: 'what', label: t('cmp.what'), cell: (m, T) => T.tx(m, 'what') },
  { id: 'kind', label: t('dr.kind'), cell: (m, T) => T.kindL(m.kind) },
  { id: 'seal', label: t('cmp.seal'), cell: (m) => <SealCell item={m} /> },
  { id: 'weight', label: t('set.ctxL'), cell: (m) => <WeightCell item={m} /> },
  {
    id: 'size',
    label: (T) => groupLabel('size', T.lang),
    cell: (m, T) => {
      const mb = ATTRS.get(m.id)?.sizeMb
      return mb == null ? facetValueLabel('size', '?', T) : sizeText(mb, T)
    },
  },
  { id: 'where', label: t('cmp.where'), cell: (m) => <Cables env={m.env} /> },
  { id: 'target', label: (T) => groupLabel('target', T.lang), cell: (m) => <Values k="target" values={ATTRS.get(m.id)?.target ?? []} /> },
  { id: 'os', label: (T) => groupLabel('os', T.lang), cell: (m) => <Values k="os" values={ATTRS.get(m.id)?.os ?? []} /> },
  {
    id: 'github',
    label: t('dr.onGithub'),
    cell: (m, T) => (
      <span className={s.github}>
        <Icon name="star" />
        {T.t('dr.ghLine', { s: T.num(m.gh.stars), u: T.rel(m.gh.push) })}
      </span>
    ),
  },
  { id: 'pc', label: t('dr.onYourPc'), cell: (m) => <VerdictCell item={m} /> },
  { id: 'install', label: t('cmp.install'), cell: (m) => <PlugButton item={m} /> },
]

function Empty() {
  const T = useT()
  const { compare } = useAppState()
  return (
    <div className={s.empty}>
      <p>{T.t('cmp.empty')}</p>
      <div className={s.emptyActions}>
        {compare.length >= 2 && (
          <Button variant="pri" icon="scale" onClick={() => replaceItems(compare)}>
            {T.t('cmp.marked', { n: compare.length })}
          </Button>
        )}
        <Button href="/explore">{T.t('cmp.toExplore')}</Button>
      </div>
    </div>
  )
}

export function ComparePage() {
  const T = useT()
  const search = useSearch()
  const { remove } = useCompareActions()
  const items = search === null ? [] : idsFromSearch(search).flatMap((id) => itemById(id) ?? [])
  const drop = (id: string) => {
    replaceItems(items.filter((m) => m.id !== id).map((m) => m.id))
    remove(id)
  }
  return (
    <div className={s.page} data-filling={search === null ? '' : undefined}>
      <SectionHeader primary title={T.t('cmp.title')} sub={T.t('cmp.sub')} />
      {search === null ? null : items.length < 2 ? (
        <Empty />
      ) : (
        <div className={s.scroll} role="region" aria-label={T.t('cmp.scroll')} tabIndex={0}>
          <table className={s.table} data-cols={items.length}>
            <caption className="sr">{T.t('cmp.cap', { x: joinNames(items.map((m) => T.name(m)), T) })}</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr">{T.t('cmp.feature')}</span>
                </th>
                {items.map((m) => (
                  <th scope="col" key={m.id}>
                    <div className={s.head}>
                      <Link className={s.name} href={itemRoute(m.id)}>
                        {T.name(m)}
                      </Link>
                      <span className={s.repo}>{m.repo}</span>
                      <button type="button" className={`link ${s.drop}`} aria-label={T.t('cmp.remove', { x: T.name(m) })} onClick={() => drop(m.id)}>
                        <Icon name="x" />
                        {T.t('cmp.drop')}
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.id} data-row={r.id}>
                  <th scope="row">{r.label(T)}</th>
                  {items.map((m) => (
                    <td key={m.id}>{r.cell(m, T)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
