'use client'
// O início: hero, os três cartões rápidos e as vitrines (app, packs, confiança, mods, populares, novos…).
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ITENS, LIMITE_ESTRELAS, PACKS } from '@/lib/catalogo'
import { mudarEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Secao } from '@/components/Secao'
import { CartaoAchar } from '../achar-pack/CartaoAchar'
import { FaixaApoio } from '../apoio/FaixaApoio'
import { CartaoItem, GradeItens } from '../catalogo/CartaoItem'
import { Comunidade } from '../comunidade/Comunidade'
import { FILTROS_PADRAO } from '../explorar/filtros'
import { CartaoPack } from '../packs/CartaoPack'
import { TemaChips, useTema } from '../packs/TemaChips'
import { PorQueConfiar } from '../seguranca/PorQueConfiar'
import { PorQueGerenciador } from '../umclique/PorQueGerenciador'
import { CartaoInstalar } from './CartaoInstalar'
import { classesRapido as q } from './CartaoRapido'
import { CartaoPC } from './CartaoPC'
import { FaixaApp } from './FaixaApp'
import { Hero } from './Hero'
import { Terminal } from './Terminal'

const porEstrelas = [...ITENS].sort((a, b) => b.gh.estrelas - a.gh.estrelas)
const MODS = porEstrelas.filter((m) => m.kind === 'mod').slice(0, 6)
const TOPO = porEstrelas.filter((m, i, l) => l.findIndex((x) => x.repo === m.repo) === i).slice(0, 6)
const NOVOS = ITENS.filter((m) => m.gh.estrelas >= LIMITE_ESTRELAS)
  .sort((a, b) => (Date.parse(String(b.gh.criado)) || 0) - (Date.parse(String(a.gh.criado)) || 0))
  .slice(0, 6)

function PacksDoInicio() {
  const T = useT()
  const tema = useTema()
  const lista = (tema ? PACKS.filter((p) => p.tema === tema) : PACKS).slice(0, 4)
  return (
    <Secao id="inicioPacks" titulo={T.t('home.packsH')} sub={T.t('home.packsSub')} acao={<Link className="link" href="/packs">{T.t('home.packsAll')}</Link>}>
      <TemaChips />
      <GradeItens>
        {lista.map((p) => <CartaoPack key={p.id} pack={p} />)}
      </GradeItens>
    </Secao>
  )
}

export function Inicio() {
  const T = useT()
  const router = useRouter()
  const verMods = () => {
    mudarEstado((e) => ({ ...e, f: { ...FILTROS_PADRAO, kind: ['mod'], novos: true } }))
    router.push('/explorar')
  }
  return (
    <div className="tela">
      <Hero />
      <div className={q.linha}>
        <CartaoAchar />
        <CartaoPC />
        <CartaoInstalar />
      </div>
      <FaixaApp />
      <PorQueGerenciador id="inicioUmClique" />
      <PacksDoInicio />
      <PorQueConfiar />
      <Secao id="inicioMods" titulo={T.t('home.modsH')} sub={T.t('home.modsSub')} acao={<button type="button" className="link" onClick={verMods}>{T.t('home.modsAll')}</button>}>
        <GradeItens>{MODS.map((m) => <CartaoItem key={m.id} item={m} />)}</GradeItens>
      </Secao>
      <Secao id="inicioTopo" titulo={T.t('home.topH')} sub={T.t('home.topSub')} acao={<Link className="link" href="/explorar">{T.t('home.topAll')}</Link>}>
        <GradeItens>{TOPO.map((m) => <CartaoItem key={m.id} item={m} />)}</GradeItens>
      </Secao>
      <Secao id="inicioNovos" titulo={T.t('home.newH')} sub={T.t('home.newSub')}>
        <GradeItens>{NOVOS.map((m) => <CartaoItem key={m.id} item={m} />)}</GradeItens>
      </Secao>
      <Terminal />
      <Secao id="inicioComunidade" titulo={T.t('home.commH')} sub={T.t('home.commSub')} acao={<Link className="link" href="/packs">{T.t('home.commAll')}</Link>}>
        <Comunidade limite={4} />
      </Secao>
      <FaixaApoio />
    </div>
  )
}
