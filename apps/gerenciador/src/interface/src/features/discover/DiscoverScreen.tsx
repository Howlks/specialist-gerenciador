import { useMemo } from 'react'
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
import { installedIds } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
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

export function DiscoverBody() {
  const { t, tx, lab } = useI18n()
  const a = useActions()
  const catalog = useUi((st) => st.catalog)
  const entries = useUi((st) => st.scan.entries)
  const d = useUi((st) => st.filters.discover)
  const judge = useJudge()
  const have = useMemo(() => installedIds(entries), [entries])
  const q = d.q.trim().toLowerCase()
  const fits = (m: CatalogItem) => judge(m).k !== 'no'
  const base = catalog.itens.filter(
    (m) => (d.kind === 'all' || m.kind === d.kind) && (!d.fits || fits(m)) && (!q || [m.name, tx(m, 'name'), tx(m, 'sub'), tx(m, 'what'), m.repo].join(' ').toLowerCase().includes(q)),
  )
  const list = base.filter((m) => d.cat === 'all' || m.cats.includes(d.cat)).sort((x, y) => (y.gh?.estrelas || 0) - (x.gh?.estrelas || 0))
  const catCount = (c: string) => base.filter((m) => m.cats.includes(c)).length
  const cats = Object.keys(catalog.categorias || {}).filter((c) => catCount(c))
  const kinds = Object.keys(catalog.tipos || {})
  return (
    <>
      <Toolbar>
        <SearchField grow label={t('search')} placeholder={t('search.discover')} value={d.q} onChange={(v) => a.setFilter('discover', { q: v })} />
        <Select
          label={t('col.type')}
          value={d.kind}
          onChange={(kind) => a.setFilter('discover', { kind })}
          options={[{ value: 'all', label: t('f.allTypes') }, ...kinds.map((k) => ({ value: k, label: lab('tipos', k) }))]}
        />
        <Chip pressed={d.fits} onClick={() => a.setFilter('discover', { fits: !d.fits })}>
          <Icon name="cpu" />
          {t('disc.fits')}
        </Chip>
      </Toolbar>
      <Chips>
        <Chip pressed={d.cat === 'all'} count={base.length} onClick={() => a.setFilter('discover', { cat: 'all' })}>
          {t('f.all')}
        </Chip>
        {cats.map((c) => (
          <Chip key={c} pressed={d.cat === c} count={catCount(c)} onClick={() => a.setFilter('discover', { cat: c })}>
            {lab('categorias', c)}
          </Chip>
        ))}
      </Chips>
      <div className={s.grid}>
        {list.length ? list.map((m) => <DiscoverCard key={m.id} m={m} have={have.has(m.id)} />) : <Empty title={t('f.none')} />}
      </div>
    </>
  )
}
