'use client'
// Painel de filtros do Explorar e dos Packs: grupos de valores com a contagem de cada um, faixas e marcas.
// Os grupos mais usados ficam abertos; os outros abrem num clique (ou sozinhos, quando têm valor marcado).
import { useState, type ReactNode } from 'react'
import {
  PASSOS_CONTRIB, PASSOS_DIAS, PASSOS_ESTRELAS, alternar, filtrosAtivos, valoresDaFaceta,
  type Entrada, type Faceta, type Filtro, type Resultado,
} from '@specialist-agent/core/filtros'
import { rotuloDias, rotuloGrupo, rotuloValor, textoFiltro } from '@specialist-agent/core/filtros-textos'
import { CATALOGO, COR_AMBIENTE, type Ambiente } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { Chip, Chips } from '@/components/Chip'
import { useJanelas } from '../janelas/JanelasProvider'
import { pcConhecido } from '../meu-pc/pc'
import s from './Explorar.module.css'

/** Grupos com muitos valores: só aparecem os que têm resultado (ou estão marcados). */
const LONGOS: readonly Faceta[] = ['cat', 'licenca', 'linguagem']
const ABERTOS: readonly Faceta[] = ['tipo', 'alvo', 'uso', 'so']

function Grupo({ titulo, ativos, aberto, children }: { titulo: string; ativos: number; aberto?: boolean; children: ReactNode }) {
  const [abrir, setAbrir] = useState(!!aberto || ativos > 0)
  return (
    <details className={s.grupo} open={abrir} onToggle={(e) => setAbrir(e.currentTarget.open)}>
      <summary>
        <span>{titulo}</span>
        {ativos > 0 && <span className={s.valor}>{ativos}</span>}
      </summary>
      <div className={s.grupoCorpo}>{children}</div>
    </details>
  )
}

interface Props {
  f: Filtro
  mudar: (novo: Filtro | ((f: Filtro) => Filtro)) => void
  limpar: () => void
  r: Resultado
  entradas: readonly Entrada[]
  /** Packs: sem "projetos novos" (vale só para itens). */
  packs?: boolean
}

export function PainelFiltros({ f, mudar, limpar, r, entradas, packs }: Props) {
  const T = useT()
  const { pc } = useEstado()
  const { abrir } = useJanelas()
  const lang = T.lang
  const n = filtrosAtivos(f)
  const rotulo = (k: Faceta, v: string) =>
    k === 'tipo' ? T.kindL(v) : k === 'cat' ? T.catL(v) : k === 'env' ? T.envL(v, 'curto') : rotuloValor(k, v, lang)
  const facetas = (k: Faceta) => {
    const cont = r.contagens.f[k]
    const marcados = f.f[k] || []
    const valores = valoresDaFaceta(k, entradas, CATALOGO).filter((v) => marcados.includes(v) || cont[v] || !LONGOS.includes(k))
    if (!valores.length) return null
    return (
      <Grupo key={k} titulo={rotuloGrupo(k, lang)} ativos={marcados.length} aberto={ABERTOS.includes(k)}>
        <Chips rotulo={rotuloGrupo(k, lang)}>
          {valores.map((v) => (
            <Chip
              key={v}
              ativo={marcados.includes(v)}
              contagem={cont[v] || 0}
              desligado={!cont[v]}
              cor={k === 'env' ? COR_AMBIENTE[v as Ambiente] : undefined}
              title={k === 'env' ? `${T.envL(v, 'nome')}. ${T.envL(v, 'desc')}` : undefined}
              aoClicar={() => mudar((x) => alternar(x, k, v))}
            >
              {rotulo(k, v)}
            </Chip>
          ))}
        </Chips>
      </Grupo>
    )
  }
  const num = (v: number) => T.num(v)
  return (
    <div className={s.filtros}>
      <div className={s.topoFiltros}>
        <b>{textoFiltro('filtros', lang)}{n ? ` (${n})` : ''}</b>
        {(n > 0 || f.q) && (
          <Botao tamanho="sm" onClick={limpar}>
            {textoFiltro('limpar', lang)}
          </Botao>
        )}
      </div>
      <div className={s.marcas}>
        <label className="check" title={textoFiltro('cabeDica', lang)}>
          <input type="checkbox" checked={f.cabe} onChange={(e) => mudar((x) => ({ ...x, cabe: e.target.checked }))} />
          <span>
            {textoFiltro('cabe', lang)} <span className={s.n}>{r.contagens.cabe}</span>
          </span>
        </label>
        {!pcConhecido(pc) && (
          <button type="button" className="link" onClick={() => abrir('pc')}>
            {T.t('pcs.adjust')}
          </button>
        )}
      </div>
      {facetas('estado')}
      {facetas('tipo')}
      {facetas('alvo')}
      {facetas('uso')}
      {facetas('so')}
      {facetas('gpu')}
      {facetas('env')}
      {facetas('cat')}
      <Grupo titulo={textoFiltro('estrelas', lang)} ativos={(f.estrelasMin ? 1 : 0) + (f.estrelasMax ? 1 : 0) + (f.contrib ? 1 : 0)}>
        <div className={s.faixa}>
          <label>
            <span>{textoFiltro('de', lang)}</span>
            <select value={f.estrelasMin} onChange={(e) => mudar((x) => ({ ...x, estrelasMin: Number(e.target.value) }))}>
              {PASSOS_ESTRELAS.map((v) => (
                <option key={v} value={v}>
                  {v ? num(v) : textoFiltro('qualquer', lang)} ({r.contagens.estrelas[v] ?? 0})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{textoFiltro('ate', lang)}</span>
            <select value={f.estrelasMax} onChange={(e) => mudar((x) => ({ ...x, estrelasMax: Number(e.target.value) }))}>
              {[0, ...PASSOS_ESTRELAS.slice(1)].map((v) => (
                <option key={v} value={v}>
                  {v ? num(v) : textoFiltro('qualquer', lang)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={s.faixaUma}>
          <span>{textoFiltro('contrib', lang)}</span>
          <select value={f.contrib} onChange={(e) => mudar((x) => ({ ...x, contrib: Number(e.target.value) }))}>
            {PASSOS_CONTRIB.map((v) => (
              <option key={v} value={v}>
                {v ? T.t('ex.orMore', { n: num(v) }) : textoFiltro('qualquer', lang)}
              </option>
            ))}
          </select>
        </label>
      </Grupo>
      <Grupo titulo={textoFiltro('dias', lang)} ativos={f.dias ? 1 : 0}>
        <select aria-label={textoFiltro('dias', lang)} value={f.dias} onChange={(e) => mudar((x) => ({ ...x, dias: Number(e.target.value) }))}>
          {PASSOS_DIAS.map((d) => (
            <option key={d} value={d}>
              {rotuloDias(d, lang)} ({r.contagens.dias[d] ?? 0})
            </option>
          ))}
        </select>
      </Grupo>
      {facetas('seg')}
      {facetas('midia')}
      {facetas('tamanho')}
      {facetas('rede')}
      {facetas('acesso')}
      {facetas('licenca')}
      {facetas('linguagem')}
      <Grupo titulo={textoFiltro('mais', lang)} ativos={(f.apoio ? 1 : 0) + (f.novos ? 1 : 0)}>
        <label className="check">
          <input type="checkbox" checked={f.apoio} onChange={(e) => mudar((x) => ({ ...x, apoio: e.target.checked }))} />
          <span>
            {textoFiltro('apoio', lang)} <span className={s.n}>{r.contagens.apoio}</span>
          </span>
        </label>
        {!packs && (
          <label className="check">
            <input type="checkbox" checked={f.novos} onChange={(e) => mudar((x) => ({ ...x, novos: e.target.checked }))} />
            <span>{T.t('ex.f.novos')}</span>
          </label>
        )}
      </Grupo>
    </div>
  )
}
