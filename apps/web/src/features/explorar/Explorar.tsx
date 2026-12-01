'use client'
// Explore: typo-tolerant search, combinable filters (saved in the URL), counts and order.
import { useEffect, useMemo, useState } from 'react'
import { SORT_ORDERS, notEnoughDisk, filterEntries, activeFilterCount, type FilterContext, type SortOrder } from '@specialist-agent/core/filters'
import { orderLabel, filterText } from '@specialist-agent/core/filter-texts'
import { CATALOGO, LIMITE_ESTRELAS, itemPorId } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao, classesBotao } from '@/components/Botao'
import { Icone } from '@/components/Icone'
import { CabecalhoSecao } from '@/components/Secao'
import { useToast } from '@/components/Toast'
import { Vazio } from '@/components/Vazio'
import { CartaoItem, GradeItens } from '../catalogo/CartaoItem'
import { useConta } from '../conta/ContaProvider'
import { useVeredito } from '../meu-pc/usePC'
import { ENTRADAS_ITENS } from './filtros'
import { PainelFiltros } from './PainelFiltros'
import { useFiltros } from './useFiltros'
import s from './Explorar.module.css'

export function useTelaPequena(): boolean {
  const [pequena, setPequena] = useState(false)
  useEffect(() => {
    const mq = matchMedia('(max-width:880px)')
    setPequena(mq.matches)
    const mudou = (e: MediaQueryListEvent) => setPequena(e.matches)
    mq.addEventListener('change', mudou)
    return () => mq.removeEventListener('change', mudou)
  }, [])
  return pequena
}

const ATR = new Map(ENTRADAS_ITENS.map((e) => [e.id, e.atr]))

/** What the filter needs to know about the user: whether each item runs on their PC and what they already have installed. */
export function useContextoFiltro(): FilterContext {
  const T = useT()
  const vered = useVeredito()
  const { have, pc } = useEstado()
  const conta = useConta()
  return useMemo(() => {
    const livre = pc.disco ? Number(pc.disco) : null
    return {
      agora: T.agora,
      limiteEstrelas: LIMITE_ESTRELAS,
      lang: T.lang,
      naoCabe: (id: string) => {
        const m = itemPorId(id)
        return !!m && (vered(m).k === 'no' || notEnoughDisk(ATR.get(id)!, livre))
      },
      estado: (id: string) => (have.includes(id) || conta.computadoresCom(id).length ? 'instalado' : null),
    }
  }, [T, vered, have, pc.disco, conta])
}

/** Copies the address with the filter (the URL already has everything). */
export function BotaoCopiarFiltro() {
  const T = useT()
  const avisar = useToast()
  const copiar = () => {
    void navigator.clipboard?.writeText(location.href).then(
      () => avisar(filterText('copiado', T.lang)),
      () => undefined,
    )
  }
  return (
    <Botao tamanho="sm" icone="copy" onClick={copiar}>
      {filterText('copiar', T.lang)}
    </Botao>
  )
}

export function Explorar() {
  const T = useT()
  const { f, mudar, limpar } = useFiltros()
  const ctx = useContextoFiltro()
  const pequena = useTelaPequena()
  const [aberto, setAberto] = useState(true)
  useEffect(() => setAberto(!pequena), [pequena])
  const r = useMemo(() => filterEntries(ENTRADAS_ITENS, f, ctx), [f, ctx])
  const n = activeFilterCount(f)
  return (
    <div className="tela">
      <CabecalhoSecao titulo={T.t('ex.h')} sub={T.t('ex.sub', { date: T.data(CATALOGO.atualizadoEm) })} principal />
      <div className={s.ex}>
        <details className={s.caixa} open={aberto} onToggle={(e) => setAberto(e.currentTarget.open)}>
          <summary className={classesBotao()}>
            {T.t('ex.filters')} {n ? `(${n})` : ''}
          </summary>
          <PainelFiltros f={f} mudar={mudar} limpar={limpar} r={r} entradas={ENTRADAS_ITENS} />
        </details>
        <div>
          <div className={s.barra}>
            <label className={s.busca}>
              <Icone nome="search" />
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
                <Botao tamanho="sm" onClick={limpar}>
                  {filterText('limpar', T.lang)}
                </Botao>
                <BotaoCopiarFiltro />
              </span>
            )}
          </div>
          {r.lista.length ? (
            <GradeItens>{r.lista.flatMap((e) => itemPorId(e.id) ?? []).map((m) => <CartaoItem key={m.id} item={m} />)}</GradeItens>
          ) : (
            <Vazio>
              <span>
                {T.t('ex.none')}{' '}
                <button type="button" className="link" onClick={limpar}>
                  {filterText('limpar', T.lang)}
                </button>
              </span>
            </Vazio>
          )}
        </div>
      </div>
    </div>
  )
}
