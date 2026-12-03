import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  SORT_ORDERS, CONTRIB_STEPS, DAY_STEPS, STAR_STEPS, toggle, itemEntries, notEnoughDisk, filterEntries, emptyFilter, activeFilterCount, toParams,
  facetValues, type FilterContext, type Facet, type Filter, type SortOrder,
} from '@specialist-agent/core/filters'
import { daysLabel, groupLabel, orderLabel, valueLabel, filterText } from '@specialist-agent/core/filter-texts'
import type { Catalog as CoreCatalog } from '@specialist-agent/core/types'
import type { CatalogItem } from '../../../../shared/catalog'
import { Got, Kind, Stars, Tag } from '../../components/Badges'
import { Button } from '../../components/Button'
import { Empty } from '../../components/Blocks'
import { Chip, Chips } from '../../components/Chip'
import { SearchField, Select, Toolbar } from '../../components/Field'
import { Icon } from '../../components/Icon'
import { ItemCard } from '../../components/ItemCard'
import { SecurityBadge } from '../../components/SecurityBadge'
import { VerdictBadge } from '../../components/VerdictBadge'
import { useJudge } from '../../hooks/useVerdict'
import { isAdvancedItem, isNewItem } from '../../lib/catalog'
import { installedIds, statusOf } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { DISCOVER_HASH } from '../../state/store'
import { TopBar } from '../shell/TopBar'
import s from './Discover.module.css'

export function DiscoverTop() {
  const { t } = useI18n()
  const total = useUi((st) => st.catalog.itens.length)
  return <TopBar title={t('nav.discover')} sub={t('disc.sub', total)} />
}

function DiscoverCard({ m, have }: { m: CatalogItem; have: boolean }) {
  const { t, tx, lab, fmtNum } = useI18n()
  const catalog = useUi((st) => st.catalog)
  const { openPlan } = useActions()
  return (
    <ItemCard
      id={m.id}
      title={tx(m, 'name')}
      tags={
        <>
          {m.official ? <Tag tone="official">{t('official')}</Tag> : null}
          {isNewItem(m, catalog) && <Tag>{t('new')}</Tag>}
          {isAdvancedItem(m, catalog.pacotes) && <Tag tone="risk">{t('adv.tag')}</Tag>}
        </>
      }
      meta={
        <>
          <Kind kind={m.kind} label={lab('tipos', m.kind)} />
          <Stars count={m.gh?.estrelas || 0} text={fmtNum(m.gh?.estrelas)} />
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
            <Button small onClick={(e) => (e.stopPropagation(), void openPlan([m.id], 'app'))}>
              {t('a.install')}
            </Button>
          )}
        </>
      }
    />
  )
}

/** Groups with many values: only the ones that have results (or are checked). */
const LONG_FACETS: readonly Facet[] = ['cat', 'licenca', 'linguagem']
const GROUPS: readonly Facet[] = ['estado', 'tipo', 'alvo', 'uso', 'so', 'gpu', 'env', 'seg', 'midia', 'tamanho', 'rede', 'acesso', 'cat', 'licenca', 'linguagem']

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
  const disk = useUi((st) => st.hw?.discoLivre ?? null)
  const f = useUi((st) => st.filters.discover)
  const judge = useJudge()
  // The panel opens on its own when a filter is already checked (for example, coming from a link); otherwise, the list comes first.
  const [isOpen, setIsOpen] = useState(() => activeFilterCount(f) > 0)
  const change = (next: Filter) => a.setFilter('discover', next)
  useUrlFilter(f)
  const entries = useMemo(() => itemEntries(catalog as unknown as CoreCatalog), [catalog])
  const byId = useUi((st) => st.byId)
  const ctx = useMemo<FilterContext>(() => {
    const attrs = new Map(entries.map((e) => [e.id, e.atr]))
    const have = installedIds(scan.entries)
    const update = new Set(scan.entries.filter((e) => e.itemId && statusOf(scan, e) === 'atualizar').map((e) => e.itemId!))
    return {
      agora: Date.parse(catalog.atualizadoEm) || Date.now(),
      lang,
      naoCabe: (id) => {
        const m = byId[id]
        return !!m && (judge(m).k === 'no' || notEnoughDisk(attrs.get(id)!, disk))
      },
      estado: (id) => (update.has(id) ? 'atualizar' : have.has(id) ? 'instalado' : null),
    }
  }, [entries, scan, catalog.atualizadoEm, lang, byId, judge, disk])
  const r = useMemo(() => filterEntries(entries, f, ctx), [entries, f, ctx])
  const have = useMemo(() => installedIds(scan.entries), [scan.entries])
  const n = activeFilterCount(f)
  const label = (k: Facet, v: string) => (k === 'tipo' ? lab('tipos', v) : k === 'cat' ? lab('categorias', v) : k === 'env' ? envShort(v) : valueLabel(k, v, lang))
  const group = (k: Facet) => {
    const counts = r.contagens.f[k]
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
  const toNumber = (v: number) => (v ? fmtNum(v) : filterText('qualquer', lang))
  return (
    <>
      <Toolbar>
        <SearchField grow label={t('search')} placeholder={t('search.discover')} value={f.q} onChange={(q) => change({ ...f, q })} />
        <Select label={filterText('ordem', lang)} value={f.ordem} onChange={(order) => change({ ...f, ordem: order as SortOrder })} options={SORT_ORDERS.map((o) => ({ value: o, label: orderLabel(o, lang) }))} />
        <Chip pressed={f.cabe} count={r.contagens.cabe} onClick={() => change({ ...f, cabe: !f.cabe })}>
          <Icon name="cpu" />
          {t('disc.fits')}
        </Chip>
        {/* The new ones always appear here; "novos" only arrives by link and counts in "Filtros (n)": the chip lets it be turned off. */}
        {f.novos && (
          <Chip pressed onClick={() => change({ ...f, novos: false })}>
            {filterText('novos', lang)}
            <Icon name="x" />
          </Chip>
        )}
        <Button small aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {filterText('filtros', lang)}
          {n ? ` (${n})` : ''}
        </Button>
        {(n > 0 || f.q) && (
          <Button small variant="ghost" onClick={() => change({ ...emptyFilter(), ordem: f.ordem })}>
            {filterText('limpar', lang)}
          </Button>
        )}
      </Toolbar>
      {isOpen && (
        <div className={s.panel}>
          {GROUPS.map(group)}
          <Group title={filterText('estrelas', lang)}>
            <div className={s.ranges}>
              <Select label={`${filterText('estrelas', lang)}: ${filterText('de', lang)}`} value={String(f.estrelasMin)} onChange={(v) => change({ ...f, estrelasMin: Number(v) })} options={STAR_STEPS.map((v) => ({ value: String(v), label: `${filterText('de', lang)} ${toNumber(v)} (${r.contagens.estrelas[v] ?? 0})` }))} />
              <Select label={`${filterText('estrelas', lang)}: ${filterText('ate', lang)}`} value={String(f.estrelasMax)} onChange={(v) => change({ ...f, estrelasMax: Number(v) })} options={[0, ...STAR_STEPS.slice(1)].map((v) => ({ value: String(v), label: `${filterText('ate', lang)} ${toNumber(v)}` }))} />
            </div>
          </Group>
          <Group title={`${filterText('contrib', lang)} · ${filterText('dias', lang)}`}>
            <div className={s.ranges}>
              <Select label={filterText('contrib', lang)} value={String(f.contrib)} onChange={(v) => change({ ...f, contrib: Number(v) })} options={CONTRIB_STEPS.map((v) => ({ value: String(v), label: v ? `${v}+` : filterText('qualquer', lang) }))} />
              <Select label={filterText('dias', lang)} value={String(f.dias)} onChange={(v) => change({ ...f, dias: Number(v) })} options={DAY_STEPS.map((d) => ({ value: String(d), label: `${daysLabel(d, lang)} (${r.contagens.dias[d] ?? 0})` }))} />
            </div>
          </Group>
          <Group title={filterText('mais', lang)}>
            <Chips>
              <Chip pressed={f.apoio} count={r.contagens.apoio} onClick={() => change({ ...f, apoio: !f.apoio })}>
                {filterText('apoio', lang)}
              </Chip>
            </Chips>
          </Group>
        </div>
      )}
      <p className={s.count} aria-live="polite">
        {t('disc.count', r.lista.length)}
      </p>
      <div className={s.grid}>
        {r.lista.length ? r.lista.flatMap((e) => byId[e.id] ?? []).map((m) => <DiscoverCard key={m.id} m={m} have={have.has(m.id)} />) : <Empty title={t('f.none')} />}
      </div>
    </>
  )
}
