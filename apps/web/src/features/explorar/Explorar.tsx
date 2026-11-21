'use client'
// Explorar: busca, filtros e ordem sobre todo o catálogo.
import { useEffect, useMemo, useState } from 'react'
import { CATALOGO, ITENS } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { classesBotao } from '@/components/Botao'
import { Icone } from '@/components/Icone'
import { CabecalhoSecao } from '@/components/Secao'
import { Vazio } from '@/components/Vazio'
import { CartaoItem, GradeItens } from '../catalogo/CartaoItem'
import { useVeredito } from '../meu-pc/usePC'
import { ORDENS, filtrosAtivos, novosEscondidos, ordenar, passa, type Ordem } from './filtros'
import { PainelFiltros } from './PainelFiltros'
import { useFiltros } from './useFiltros'
import s from './Explorar.module.css'

function useTelaPequena(): boolean {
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

const ROTULO_ORDEM: Record<Ordem, 'ex.s.stars' | 'ex.s.contrib' | 'ex.s.updated' | 'ex.s.newest' | 'ex.s.name'> = {
  stars: 'ex.s.stars', contrib: 'ex.s.contrib', updated: 'ex.s.updated', newest: 'ex.s.newest', name: 'ex.s.name',
}

export function Explorar() {
  const T = useT()
  const [f, mudar, limpar] = useFiltros()
  const [q, setQ] = useState('')
  const vered = useVeredito()
  const pequena = useTelaPequena()
  const [aberto, setAberto] = useState(true)
  useEffect(() => setAberto(!pequena), [pequena])
  const { lista, escondidos } = useMemo(() => {
    const ctx = { T, naoRoda: (x: (typeof ITENS)[number]) => vered(x).k === 'no', agora: T.agora }
    return { lista: ordenar(ITENS.filter((m) => passa(m, { ...f, q }, ctx)), f.sort, T), escondidos: novosEscondidos(ITENS, { ...f, q }, ctx) }
  }, [f, q, T, vered])
  const n = filtrosAtivos(f)
  return (
    <div className="tela">
      <CabecalhoSecao titulo={T.t('ex.h')} sub={T.t('ex.sub', { date: T.data(CATALOGO.atualizadoEm) })} principal />
      <div className={s.ex}>
        <details className={s.caixa} open={aberto} onToggle={(e) => setAberto(e.currentTarget.open)}>
          <summary className={classesBotao()}>
            {T.t('ex.filters')} {n ? `(${n})` : ''}
          </summary>
          <PainelFiltros f={f} mudar={mudar} limpar={limpar} />
        </details>
        <div>
          <div className={s.barra}>
            <label className={s.busca}>
              <Icone nome="search" />
              <input type="search" placeholder={T.t('ex.qph')} aria-label={T.t('ex.qaria')} autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <select aria-label={T.t('ex.sortAria')} value={f.sort} onChange={(e) => mudar({ sort: e.target.value as Ordem })}>
              {ORDENS.map((o) => <option key={o} value={o}>{T.t(ROTULO_ORDEM[o])}</option>)}
            </select>
          </div>
          <p className={s.contagem} aria-live="polite">
            {T.tn('ex.count', lista.length)}
            {escondidos > 0 && (
              <>
                {' · '}
                {T.tn('ex.hidden', escondidos)}{' '}
                <button type="button" className="link" onClick={() => mudar({ novos: true })}>
                  {T.t('ex.show')}
                </button>
              </>
            )}
          </p>
          {lista.length ? (
            <GradeItens>{lista.map((m) => <CartaoItem key={m.id} item={m} />)}</GradeItens>
          ) : (
            <Vazio>
              <span>
                {T.t('ex.none')}{' '}
                <button type="button" className="link" onClick={limpar}>
                  {T.t('ex.reset')}
                </button>
              </span>
            </Vazio>
          )}
        </div>
      </div>
    </div>
  )
}
