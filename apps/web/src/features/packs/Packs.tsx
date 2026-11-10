'use client'
// Packs: os oficiais (por tema), o código de setup e a vitrine da comunidade.
import type { CSSProperties } from 'react'
import { PACKS, TEMAS, corTema } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { CabecalhoSecao, Secao } from '@/components/Secao'
import { GradeItens } from '../catalogo/CartaoItem'
import { Comunidade } from '../comunidade/Comunidade'
import { CartaoPack } from './CartaoPack'
import { ImportarCodigo } from './ImportarCodigo'
import { TemaChips, useTema } from './TemaChips'
import s from './Packs.module.css'

function PorTema() {
  const T = useT()
  const tema = useTema()
  if (tema) return <GradeItens>{PACKS.filter((p) => p.tema === tema).map((p) => <CartaoPack key={p.id} pack={p} />)}</GradeItens>
  const semTema = PACKS.filter((p) => !TEMAS.includes(p.tema))
  return (
    <div className={s.grupos}>
      {TEMAS.map((id) => {
        const lista = PACKS.filter((p) => p.tema === id)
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

export function Packs() {
  const T = useT()
  return (
    <div className="tela">
      <CabecalhoSecao titulo={T.t('pk.h')} sub={T.t('pk.sub')} principal />
      <Secao id="oficiais" titulo={T.t('pk.offH')} sub={T.t('pk.offSub')}>
        <TemaChips />
        <PorTema />
      </Secao>
      <ImportarCodigo />
      <Secao id="comunidade" titulo={T.t('pk.commH')} sub={T.t('pk.commSub')}>
        <Comunidade />
      </Secao>
    </div>
  )
}
