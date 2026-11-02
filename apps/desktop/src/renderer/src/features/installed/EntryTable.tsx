import type { Entry } from '../../../../shared/types'
import { Chip, Chips } from '../../components/Chip'
import { SearchField, Toolbar } from '../../components/Field'
import { Row, Table, cell } from '../../components/Table'
import { STATUS_RANK, busyKeys, counts, nameOf, statusOf, typeOf } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import type { Filters } from '../../state/store'
import { EntryRow } from './EntryRow'

const TYPES = ['all', 'plugin', 'mod', 'skill', 'mcp', 'app']
type StatusFilter = Filters['installed']['status']

function matchStatus(f: StatusFilter, s: string | null, e: Entry) {
  return f === 'all' || (f === 'up' && s === 'atualizar') || (f === 'off' && e.enabled === false) || (f === 'dead' && s === 'descontinuado') || (f === 'stale' && s === 'parado')
}

/** Busca, filtros e a tabela de instalados. */
export function EntryTable() {
  const i18n = useI18n()
  const { t, tl, lab, locale } = i18n
  const a = useActions()
  const scan = useUi((s) => s.scan)
  const byId = useUi((s) => s.byId)
  const f = useUi((s) => s.filters.installed)
  const jobs = useUi((s) => s.jobs)
  const pending = useUi((s) => s.pending)
  const n = counts(scan)
  const busy = busyKeys(jobs, pending)
  const name = (e: Entry) => nameOf(e, scan.entries, byId, i18n)
  const kindLabel = (k: string) => (k === 'folder' ? t('k.folder') : lab('tipos', k))
  const typeCount = (ty: string) => (ty === 'all' ? scan.entries.length : scan.entries.filter((e) => typeOf(e) === ty).length)

  const q = f.q.trim().toLowerCase()
  const rank = (e: Entry) => STATUS_RANK[statusOf(scan, e) || 'desconhecido']
  const list = scan.entries
    .filter((e) => f.type === 'all' || typeOf(e) === f.type)
    .filter((e) => matchStatus(f.status, statusOf(scan, e), e))
    .filter((e) => !q || [name(e), e.name, e.id, e.description || ''].join(' ').toLowerCase().includes(q))
    .sort((x, y) => rank(y) - rank(x) || name(x).localeCompare(name(y), locale))

  const statusChip = (v: StatusFilter, label: string, num: number) => (
    <Chip key={v} pressed={f.status === v} count={num} onClick={() => a.setFilter('installed', { status: v })}>
      {label}
    </Chip>
  )
  return (
    <>
      <Toolbar>
        <SearchField label={t('search')} placeholder={t('search.installed')} value={f.q} onChange={(q) => a.setFilter('installed', { q })} />
        <Chips>
          {statusChip('all', t('f.all'), n.all)}
          {n.up > 0 && statusChip('up', t('f.up'), n.up)}
          {n.off > 0 && statusChip('off', t('f.off'), n.off)}
          {n.dead > 0 && statusChip('dead', t('f.dead'), n.dead)}
          {n.stale > 0 && statusChip('stale', t('f.stale'), n.stale)}
        </Chips>
      </Toolbar>
      <Chips>
        {TYPES.filter((ty) => typeCount(ty)).map((ty) => (
          <Chip key={ty} pressed={f.type === ty} count={typeCount(ty)} onClick={() => a.setFilter('installed', { type: ty })}>
            {ty === 'all' ? t('f.allTypes') : tl('ty.' + ty)}
          </Chip>
        ))}
      </Chips>
      <Table>
        <Row variant="head">
          <div />
          <div>{t('col.name')}</div>
          <div>{t('col.type')}</div>
          <div className={cell.cver}>{t('col.version')}</div>
          <div>{t('col.status')}</div>
          <div>{t('col.uses')}</div>
          <div />
        </Row>
        {list.map((e) => (
          <EntryRow key={e.key} entry={e} name={name(e)} kindLabel={kindLabel(e.kind)} busy={busy.has(e.key)} />
        ))}
        {!list.length && (
          <Row variant="static">
            <div />
            <div style={{ color: 'var(--muted)' }}>{t('f.none')}</div>
          </Row>
        )}
      </Table>
    </>
  )
}
