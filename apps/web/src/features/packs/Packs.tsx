'use client'
// Packs: the official ones (by theme, with the same search and the same filters as Explore), the setup code and the community showcase.
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { SORT_ORDERS, filterEntries, activeFilterCount, type SortOrder } from '@specialist-agent/core/filters'
import { orderLabel, filterText } from '@specialist-agent/core/filter-texts'
import { TEMAS, corTema, packPorId, type Pack } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { classesBotao } from '@/components/Botao'
import { Icone } from '@/components/Icone'
import { CabecalhoSecao, Secao } from '@/components/Secao'
import { Vazio } from '@/components/Vazio'
import { GradeItens } from '../catalogo/CartaoItem'
import { Comunidade } from '../comunidade/Comunidade'
import { BotaoCopiarFiltro, useContextoFiltro, useTelaPequena } from '../explorar/Explorar'
import { ENTRADAS_PACKS } from '../explorar/filtros'
import { PainelFiltros } from '../explorar/PainelFiltros'
import { useFiltros } from '../explorar/useFiltros'
import { CartaoPack } from './CartaoPack'
import { ImportarCodigo } from './ImportarCodigo'
import { TemaChips, useTema } from './TemaChips'
import e from '../explorar/Explorar.module.css'
import s from './Packs.module.css'

/** No filter: packs grouped by theme. With a filter or a chosen theme: only the ones that pass, in the requested order. */
function Lista({ packs, agrupar }: { packs: readonly Pack[]; agrupar: boolean }) {
  const T = useT()
  if (!agrupar) return <GradeItens>{packs.map((p) => <CartaoPack key={p.id} pack={p} />)}</GradeItens>
  const semTema = packs.filter((p) => !TEMAS.includes(p.tema))
  return (
    <div className={s.grupos}>
      {TEMAS.map((id) => {
        const lista = packs.filter((p) => p.tema === id)
        if (!lista.length) return null
        return (
          <div key={id}>
            <h3 className={s.grupoTitulo} style={{ '--c': corTema(id) } as CSSProperties}>
              <i />
              {T.temaL(id)}
              <span>{lista.length}</span>
            </h3>
            <GradeItens>{lista.map((p) => <CartaoPack key={p.id} pack={p} nivel={4} />)}</GradeItens>
          </div>
        )
      })}
      {semTema.length > 0 && <GradeItens>{semTema.map((p) => <CartaoPack key={p.id} pack={p} />)}</GradeItens>}
    </div>
  )
}

function Oficiais() {
  const T = useT()
  const { f, mudar, limpar } = useFiltros({ salvar: false })
  const ctx = useContextoFiltro()
  const tema = useTema()
  const r = useMemo(() => filterEntries(ENTRADAS_PACKS, f, { ...ctx, limiteEstrelas: 0 }), [f, ctx])
  const passam = r.lista.flatMap((x) => packPorId(x.id) ?? [])
  const comFiltro = activeFilterCount(f) > 0 || !!f.q.trim() || f.ordem !== 'relevancia'
  const doTema = passam.filter((p) => !tema || p.tema === tema)
  const pequena = useTelaPequena()
  const [aberto, setAberto] = useState(true)
  useEffect(() => setAberto(!pequena), [pequena])
  return (
    <div className={e.ex}>
      <details className={e.caixa} open={aberto} onToggle={(ev) => setAberto(ev.currentTarget.open)}>
        <summary className={classesBotao()}>
          {T.t('ex.filters')} {activeFilterCount(f) ? `(${activeFilterCount(f)})` : ''}
        </summary>
        <PainelFiltros f={f} mudar={mudar} limpar={limpar} r={r} entradas={ENTRADAS_PACKS} packs />
      </details>
      <div className={s.coluna}>
        <div className={e.barra}>
          <label className={e.busca}>
            <Icone nome="search" />
            <input type="search" placeholder={T.t('pk.qph')} aria-label={T.t('pk.qaria')} autoComplete="off" value={f.q} onChange={(ev) => mudar((x) => ({ ...x, q: ev.target.value }))} />
          </label>
          <select aria-label={filterText('ordem', T.lang)} value={f.ordem} onChange={(ev) => mudar((x) => ({ ...x, ordem: ev.target.value as SortOrder }))}>
            {SORT_ORDERS.filter((o) => o !== 'novos').map((o) => <option key={o} value={o}>{orderLabel(o, T.lang)}</option>)}
          </select>
        </div>
        <TemaChips packs={passam} />
        <div className={e.resumo}>
          <p className={e.contagem} aria-live="polite">{T.tn('pk.count', doTema.length)}</p>
          {comFiltro && (
            <span className="row-btns">
              {activeFilterCount(f) + (f.q ? 1 : 0) > 0 && (
                <button type="button" className="link" onClick={limpar}>
                  {filterText('limpar', T.lang)}
                </button>
              )}
              <BotaoCopiarFiltro />
            </span>
          )}
        </div>
        {doTema.length ? (
          <Lista packs={doTema} agrupar={!comFiltro && !tema} />
        ) : (
          <Vazio>
            <span>
              {filterText('nenhum', T.lang)}{' '}
              <button type="button" className="link" onClick={limpar}>
                {filterText('limpar', T.lang)}
              </button>
            </span>
          </Vazio>
        )}
      </div>
    </div>
  )
}

export function Packs() {
  const T = useT()
  return (
    <div className="tela">
      <CabecalhoSecao titulo={T.t('pk.h')} sub={T.t('pk.sub')} principal />
      <Secao id="oficiais" titulo={T.t('pk.offH')} sub={T.t('pk.offSub')}>
        <Oficiais />
      </Secao>
      <ImportarCodigo />
      <Secao id="comunidade" titulo={T.t('pk.commH')} sub={T.t('pk.commSub')}>
        <Comunidade />
      </Secao>
    </div>
  )
}
