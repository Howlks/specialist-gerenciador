'use client'
// Explore: typo-tolerant search, combinable filters (saved in the URL), counts and order.
import { useEffect, useMemo, useState } from 'react'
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

export function useSmallScreen(): boolean {
  const [small, setSmall] = useState(false)
  useEffect(() => {
    const mq = matchMedia('(max-width:880px)')
    setSmall(mq.matches)
    const changed = (e: MediaQueryListEvent) => setSmall(e.matches)
    mq.addEventListener('change', changed)
    return () => mq.removeEventListener('change', changed)
  }, [])
  return small
}

const ATR = new Map(ITEM_ENTRIES.map((e) => [e.id, e.atr]))

/** What the filter needs to know about the user: whether each item runs on their PC and what they already have installed. */
export function useFilterContext(): FilterContext {
  const T = useT()
  const verdictOf = useVerdict()
  const { have, pc } = useAppState()
  const account = useAccount()
  return useMemo(() => {
    const free = pc.disco ? Number(pc.disco) : null
    return {
      agora: T.agora,
      limiteEstrelas: STAR_THRESHOLD,
      lang: T.lang,
      naoCabe: (id: string) => {
        const m = itemById(id)
        return !!m && (verdictOf(m).k === 'no' || notEnoughDisk(ATR.get(id)!, free))
      },
      estado: (id: string) => (have.includes(id) || account.computadoresCom(id).length ? 'instalado' : null),
    }
  }, [T, verdictOf, have, pc.disco, account])
}

/** Copies the address with the filter (the URL already has everything). */
export function CopyFilterButton() {
  const T = useT()
  const notify = useToast()
  const copy = () => {
    void navigator.clipboard?.writeText(location.href).then(
      () => notify(filterText('copiado', T.lang)),
      () => undefined,
    )
  }
  return (
    <Button tamanho="sm" icone="copy" onClick={copy}>
      {filterText('copiar', T.lang)}
    </Button>
  )
}

export function Explore() {
  const T = useT()
  const { f, mudar, limpar } = useFilters()
  const ctx = useFilterContext()
  const small = useSmallScreen()
  const [open, setOpen] = useState(true)
  useEffect(() => setOpen(!small), [small])
  const r = useMemo(() => filterEntries(ITEM_ENTRIES, f, ctx), [f, ctx])
  const n = activeFilterCount(f)
  return (
    <div className="tela">
      <SectionHeader titulo={T.t('ex.h')} sub={T.t('ex.sub', { date: T.data(CATALOG.atualizadoEm) })} principal />
      <div className={s.ex}>
        <details className={s.caixa} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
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
            <select aria-label={filterText('ordem', T.lang)} value={f.ordem} onChange={(e) => mudar((x) => ({ ...x, ordem: e.target.value as SortOrder }))}>
              {SORT_ORDERS.map((o) => <option key={o} value={o}>{orderLabel(o, T.lang)}</option>)}
            </select>
          </div>
          <div className={s.resumo}>
            <p className={s.contagem} aria-live="polite">
              {T.tn('ex.count', r.lista.length)}
              {r.contagens.novos > 0 && (
                <>
                  {' · '}
                  {T.tn('ex.hidden', r.contagens.novos)}{' '}
                  <button type="button" className="link" onClick={() => mudar((x) => ({ ...x, novos: true }))}>
                    {T.t('ex.show')}
                  </button>
                </>
              )}
            </p>
            {(n > 0 || f.q) && (
              <span className="row-btns">
                <Button tamanho="sm" onClick={limpar}>
                  {filterText('limpar', T.lang)}
                </Button>
                <CopyFilterButton />
              </span>
            )}
          </div>
          {r.lista.length ? (
            <ItemGrid>{r.lista.flatMap((e) => itemById(e.id) ?? []).map((m) => <ItemCard key={m.id} item={m} />)}</ItemGrid>
          ) : (
            <Empty>
              <span>
                {T.t('ex.none')}{' '}
                <button type="button" className="link" onClick={limpar}>
                  {filterText('limpar', T.lang)}
                </button>
              </span>
            </Empty>
          )}
        </div>
      </div>
    </div>
  )
}
