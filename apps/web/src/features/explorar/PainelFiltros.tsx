'use client'
// Filtros do Explorar: onde funciona, tipo, categoria, estrelas, contribuidores e as marcas extras.
import type { ReactNode } from 'react'
import { CATALOGO, COR_AMBIENTE, ORDEM_AMBIENTES } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { Chip, Chips } from '@/components/Chip'
import { PASSOS_CONTRIB, PASSOS_ESTRELAS, type Filtros } from './filtros'
import s from './Explorar.module.css'

type Lista = 'env' | 'kind' | 'cats'
type Marca = 'fits' | 'funding' | 'recent' | 'perm' | 'novos'
const MARCAS: [Marca, 'ex.f.fits' | 'ex.f.funding' | 'ex.f.recent' | 'ex.f.perm' | 'ex.f.novos'][] = [
  ['fits', 'ex.f.fits'], ['funding', 'ex.f.funding'], ['recent', 'ex.f.recent'], ['perm', 'ex.f.perm'], ['novos', 'ex.f.novos'],
]

function Grupo({ titulo, valor, children }: { titulo: string; valor?: string; children: ReactNode }) {
  return (
    <div className={s.grupo}>
      <b>
        {titulo} {valor !== undefined && <span className={s.valor}>{valor}</span>}
      </b>
      {children}
    </div>
  )
}

interface Props {
  f: Filtros
  mudar: (m: Partial<Filtros>) => void
  limpar: () => void
}

export function PainelFiltros({ f, mudar, limpar }: Props) {
  const T = useT()
  const alternar = (g: Lista, v: string) => mudar({ [g]: f[g].includes(v) ? f[g].filter((x) => x !== v) : [...f[g], v] })
  const ouMais = (n: number, texto: string) => (n ? T.t('ex.orMore', { n: texto }) : T.t('ex.any'))
  return (
    <div className={s.filtros}>
      <Grupo titulo={T.t('ex.f.env')}>
        <Chips>
          {ORDEM_AMBIENTES.map((e) => (
            <Chip key={e} ativo={f.env.includes(e)} aoClicar={() => alternar('env', e)} cor={COR_AMBIENTE[e]} title={`${T.envL(e, 'nome')}. ${T.envL(e, 'desc')}`}>
              {T.envL(e, 'curto')}
            </Chip>
          ))}
        </Chips>
      </Grupo>
      <Grupo titulo={T.t('ex.f.kind')}>
        <Chips>
          {Object.keys(CATALOGO.tipos).map((k) => (
            <Chip key={k} ativo={f.kind.includes(k)} aoClicar={() => alternar('kind', k)}>
              {T.kindL(k)}
            </Chip>
          ))}
        </Chips>
      </Grupo>
      <Grupo titulo={T.t('ex.f.cats')}>
        <Chips>
          {Object.keys(CATALOGO.categorias).map((k) => (
            <Chip key={k} ativo={f.cats.includes(k)} aoClicar={() => alternar('cats', k)}>
              {T.catL(k)}
            </Chip>
          ))}
        </Chips>
      </Grupo>
      <Grupo titulo={T.t('ex.f.stars')} valor={ouMais(f.stars, T.num(PASSOS_ESTRELAS[f.stars]))}>
        <input type="range" min={0} max={PASSOS_ESTRELAS.length - 1} step={1} value={f.stars} aria-label={T.t('ex.f.starsAria')} onChange={(e) => mudar({ stars: Number(e.target.value) })} />
      </Grupo>
      <Grupo titulo={T.t('ex.f.contrib')} valor={ouMais(f.contrib, String(PASSOS_CONTRIB[f.contrib]))}>
        <input type="range" min={0} max={PASSOS_CONTRIB.length - 1} step={1} value={f.contrib} aria-label={T.t('ex.f.contribAria')} onChange={(e) => mudar({ contrib: Number(e.target.value) })} />
      </Grupo>
      <Grupo titulo={T.t('ex.f.more')}>
        {MARCAS.map(([k, chave]) => (
          <label key={k} className="check">
            <input type="checkbox" checked={f[k]} onChange={(e) => mudar({ [k]: e.target.checked })} />
            <span>{T.t(chave)}</span>
          </label>
        ))}
      </Grupo>
      <Botao tamanho="sm" onClick={limpar}>
        {T.t('ex.reset')}
      </Botao>
    </div>
  )
}
