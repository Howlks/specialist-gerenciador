'use client'
// Explore: typo-tolerant search, combinable filters (saved in the URL), counts and order.
import { useEffect, useMemo, useState, type SyntheticEvent } from 'react'
import { SORT_ORDERS, notEnoughDisk, filterEntries, activeFilterCount, type FilterContext, type SortOrder } from '@specialist-agent/core/filters'
import { orderLabel, filterText } from '@specialist-agent/core/filter-texts'
import { CATALOG, STAR_THRESHOLD, itemById } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button, buttonClasses } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { SectionHeader } from '@/components/Section'
import { useToast } from '@/components/Toast'
import { Empty } from '@/components/Empty'
import { ItemCard, ItemGrid } from '../catalog/ItemCard'
import { useAccount } from '../account/AccountProvider'
import { useVerdict } from '../my-pc/usePC'
import { ITEM_ENTRIES } from './filters'
import { FilterPanel } from './FilterPanel'
import { useFilters } from './useFilters'
import s from './Explore.module.css'

/** Filter panel box: open in the HTML; in the browser, closed on a screen up to 880 px and open past that.
 *  `pronto` turns on in the same render that sets the first state: until then, the CSS hides the box body
 *  on a small screen (`html.js`, set by the pre-paint script), so the open panel does not flash. */
export function useFilterBox() {
  const [open, setOpen] = useState(true)
  const [pronto, setPronto] = useState(false)
  useEffect(() => {
    const mq = matchMedia('(max-width:880px)')
    setOpen(!mq.matches)
    setPronto(true)
    const changed = (e: MediaQueryListEvent) => setOpen(!e.matches)
    mq.addEventListener('change', changed)
    return () => mq.removeEventListener('change', changed)
  }, [])
  return { open, 'data-pronto': pronto ? '' : undefined, onToggle: (e: SyntheticEvent<HTMLDetailsElement>) => setOpen(e.currentTarget.open) }
}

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
      now: T.agora,
      starThreshold: STAR_THRESHOLD,
      lang: T.lang,
      doesNotFit: (id: string) => {
        const m = itemById(id)
        return !!m && (verdictOf(m).k === 'no' || notEnoughDisk(ATR.get(id)!, free))
      },
      status: (id: string) => (have.includes(id) || account.computersWith(id).length ? 'instalado' : null),
    }
  }, [T, verdictOf, have, pc.disk, account])
}

/** Copies the address with the filter (the URL already has everything). */
export function CopyFilterButton() {
  const T = useT()
  const notify = useToast()
  const copy = () => {
    void navigator.clipboard?.writeText(location.href).then(
      () => notify(filterText('copied', T.lang)),
      () => undefined,
    )
  }
  return (
    <Button tamanho="sm" icone="copy" onClick={copy}>
      {filterText('copy', T.lang)}
    </Button>
  )
}

export function Explore() {
  const T = useT()
  const { f, mudar, limpar } = useFilters()
  const ctx = useFilterContext()
  const filterBox = useFilterBox()
  const r = useMemo(() => filterEntries(ITEM_ENTRIES, f, ctx), [f, ctx])
  const n = activeFilterCount(f)
  return (
    <div className="tela">
      <SectionHeader titulo={T.t('ex.h')} sub={T.t('ex.sub', { date: T.data(CATALOG.atualizadoEm) })} principal />
      <div className={s.ex}>
        <details className={s.caixa} {...filterBox}>
          <summary className={buttonClasses()}>
            {T.t('ex.filters')} {n ? `(${n})` : ''}
          </summary>
          <FilterPanel f={f} mudar={mudar} limpar={limpar} r={r} entradas={ITEM_ENTRIES} />
        </details>
        <div>
          <div className={s.barra}>
            <label className={s.busca}>
              <Icon nome="search" />
              <input type="search" placeholder={T.t('ex.qph')} aria-label={T.t('ex.qaria')} autoComplete="off" value={f.q} onChange={(e) => mudar((x) => ({ ...x, q: e.target.value }))} />
            </label>
            <select aria-label={filterText('order', T.lang)} value={f.order} onChange={(e) => mudar((x) => ({ ...x, order: e.target.value as SortOrder }))}>
              {SORT_ORDERS.map((o) => <option key={o} value={o}>{orderLabel(o, T.lang)}</option>)}
            </select>
          </div>
          <div className={s.resumo}>
            <p className={s.contagem} aria-live="polite">
              {T.tn('ex.count', r.list.length)}
              {r.counts.newProjects > 0 && (
                <>
                  {' · '}
                  {T.tn('ex.hidden', r.counts.newProjects)}{' '}
                  <button type="button" className="link" onClick={() => mudar((x) => ({ ...x, newProjects: true }))}>
                    {T.t('ex.show')}
                  </button>
                </>
              )}
            </p>
            {(n > 0 || f.q) && (
              <span className="row-btns">
                <Button tamanho="sm" onClick={limpar}>
                  {filterText('clear', T.lang)}
                </Button>
                <CopyFilterButton />
              </span>
            )}
          </div>
          {r.list.length ? (
            <ItemGrid>{r.list.flatMap((e) => itemById(e.id) ?? []).map((m) => <ItemCard key={m.id} item={m} />)}</ItemGrid>
          ) : (
            <Empty>
              <span>
                {T.t('ex.none')}{' '}
                <button type="button" className="link" onClick={limpar}>
                  {filterText('clear', T.lang)}
                </button>
              </span>
            </Empty>
          )}
        </div>
      </div>
    </div>
  )
}
