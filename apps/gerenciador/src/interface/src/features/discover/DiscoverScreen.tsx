import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ORDENS, PASSOS_CONTRIB, PASSOS_DIAS, PASSOS_ESTRELAS, alternar, entradasDeItens, faltaDisco, filtrar, filtroVazio, filtrosAtivos, paraParams,
  valoresDaFaceta, type ContextoFiltro, type Faceta, type Filtro, type Ordem,
} from '@specialist-agent/core/filtros'
import { rotuloDias, rotuloGrupo, rotuloOrdem, rotuloValor, textoFiltro } from '@specialist-agent/core/filtros-textos'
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
import { HASH_DESCOBRIR } from '../../state/store'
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
const LONGOS: readonly Faceta[] = ['cat', 'licenca', 'linguagem']
const GRUPOS: readonly Faceta[] = ['estado', 'tipo', 'alvo', 'uso', 'so', 'gpu', 'env', 'seg', 'midia', 'tamanho', 'rede', 'acesso', 'cat', 'licenca', 'linguagem']

function Grupo({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={s.group} role="group" aria-label={title}>
      <span className={s.groupTitle}>{title}</span>
      {children}
    </div>
  )
}

/** The filter lives in the # of the window: reloading or saving the link opens Discover with it. */
function useFiltroNoEndereco(f: Filtro) {
  useEffect(() => {
    const p = paraParams(f).toString()
    history.replaceState(history.state, '', location.pathname + location.search + HASH_DESCOBRIR + (p ? `?${p}` : ''))
  }, [f])
  useEffect(() => () => history.replaceState(history.state, '', location.pathname + location.search), [])
}

export function DiscoverBody() {
  const { t, lang, lab, envShort, fmtNum } = useI18n()
  const a = useActions()
  const catalog = useUi((st) => st.catalog)
  const scan = useUi((st) => st.scan)
  const disco = useUi((st) => st.hw?.discoLivre ?? null)
  const f = useUi((st) => st.filters.discover)
  const judge = useJudge()
  // The panel opens on its own when a filter is already checked (for example, coming from a link); otherwise, the list comes first.
  const [aberto, setAberto] = useState(() => filtrosAtivos(f) > 0)
  const mudar = (novo: Filtro) => a.setFilter('discover', novo)
  useFiltroNoEndereco(f)
  const entradas = useMemo(() => entradasDeItens(catalog as unknown as CoreCatalog), [catalog])
  const byId = useUi((st) => st.byId)
  const ctx = useMemo<ContextoFiltro>(() => {
    const atr = new Map(entradas.map((e) => [e.id, e.atr]))
    const have = installedIds(scan.entries)
    const update = new Set(scan.entries.filter((e) => e.itemId && statusOf(scan, e) === 'atualizar').map((e) => e.itemId!))
    return {
      agora: Date.parse(catalog.atualizadoEm) || Date.now(),
      lang,
      naoCabe: (id) => {
        const m = byId[id]
        return !!m && (judge(m).k === 'no' || faltaDisco(atr.get(id)!, disco))
      },
      estado: (id) => (update.has(id) ? 'atualizar' : have.has(id) ? 'instalado' : null),
    }
  }, [entradas, scan, catalog.atualizadoEm, lang, byId, judge, disco])
  const r = useMemo(() => filtrar(entradas, f, ctx), [entradas, f, ctx])
  const have = useMemo(() => installedIds(scan.entries), [scan.entries])
  const n = filtrosAtivos(f)
  const rotulo = (k: Faceta, v: string) => (k === 'tipo' ? lab('tipos', v) : k === 'cat' ? lab('categorias', v) : k === 'env' ? envShort(v) : rotuloValor(k, v, lang))
  const grupo = (k: Faceta) => {
    const cont = r.contagens.f[k]
    const marcados = f.f[k] || []
    const valores = valoresDaFaceta(k, entradas, catalog).filter((v) => marcados.includes(v) || cont[v] || !LONGOS.includes(k))
    if (!valores.length) return null
    return (
      <Grupo key={k} title={rotuloGrupo(k, lang)}>
        <Chips>
          {valores.map((v) => (
            <Chip key={v} pressed={marcados.includes(v)} count={cont[v] || 0} disabled={!cont[v]} onClick={() => mudar(alternar(f, k, v))}>
              {rotulo(k, v)}
            </Chip>
          ))}
        </Chips>
      </Grupo>
    )
  }
  const numero = (v: number) => (v ? fmtNum(v) : textoFiltro('qualquer', lang))
  return (
    <>
      <Toolbar>
        <SearchField grow label={t('search')} placeholder={t('search.discover')} value={f.q} onChange={(q) => mudar({ ...f, q })} />
        <Select label={textoFiltro('ordem', lang)} value={f.ordem} onChange={(ordem) => mudar({ ...f, ordem: ordem as Ordem })} options={ORDENS.map((o) => ({ value: o, label: rotuloOrdem(o, lang) }))} />
        <Chip pressed={f.cabe} count={r.contagens.cabe} onClick={() => mudar({ ...f, cabe: !f.cabe })}>
          <Icon name="cpu" />
          {t('disc.fits')}
        </Chip>
        {/* The new ones always appear here; "novos" only arrives by link and counts in "Filtros (n)": the chip lets it be turned off. */}
        {f.novos && (
          <Chip pressed onClick={() => mudar({ ...f, novos: false })}>
            {textoFiltro('novos', lang)}
            <Icon name="x" />
          </Chip>
        )}
        <Button small aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
          {textoFiltro('filtros', lang)}
          {n ? ` (${n})` : ''}
        </Button>
        {(n > 0 || f.q) && (
          <Button small variant="ghost" onClick={() => mudar({ ...filtroVazio(), ordem: f.ordem })}>
            {textoFiltro('limpar', lang)}
          </Button>
        )}
      </Toolbar>
      {aberto && (
        <div className={s.panel}>
          {GRUPOS.map(grupo)}
          <Grupo title={textoFiltro('estrelas', lang)}>
            <div className={s.ranges}>
              <Select label={`${textoFiltro('estrelas', lang)}: ${textoFiltro('de', lang)}`} value={String(f.estrelasMin)} onChange={(v) => mudar({ ...f, estrelasMin: Number(v) })} options={PASSOS_ESTRELAS.map((v) => ({ value: String(v), label: `${textoFiltro('de', lang)} ${numero(v)} (${r.contagens.estrelas[v] ?? 0})` }))} />
              <Select label={`${textoFiltro('estrelas', lang)}: ${textoFiltro('ate', lang)}`} value={String(f.estrelasMax)} onChange={(v) => mudar({ ...f, estrelasMax: Number(v) })} options={[0, ...PASSOS_ESTRELAS.slice(1)].map((v) => ({ value: String(v), label: `${textoFiltro('ate', lang)} ${numero(v)}` }))} />
            </div>
          </Grupo>
          <Grupo title={`${textoFiltro('contrib', lang)} · ${textoFiltro('dias', lang)}`}>
            <div className={s.ranges}>
              <Select label={textoFiltro('contrib', lang)} value={String(f.contrib)} onChange={(v) => mudar({ ...f, contrib: Number(v) })} options={PASSOS_CONTRIB.map((v) => ({ value: String(v), label: v ? `${v}+` : textoFiltro('qualquer', lang) }))} />
              <Select label={textoFiltro('dias', lang)} value={String(f.dias)} onChange={(v) => mudar({ ...f, dias: Number(v) })} options={PASSOS_DIAS.map((d) => ({ value: String(d), label: `${rotuloDias(d, lang)} (${r.contagens.dias[d] ?? 0})` }))} />
            </div>
          </Grupo>
          <Grupo title={textoFiltro('mais', lang)}>
            <Chips>
              <Chip pressed={f.apoio} count={r.contagens.apoio} onClick={() => mudar({ ...f, apoio: !f.apoio })}>
                {textoFiltro('apoio', lang)}
              </Chip>
            </Chips>
          </Grupo>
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
