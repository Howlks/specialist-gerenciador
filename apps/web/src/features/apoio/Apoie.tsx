'use client'
// Página "Apoie": como o projeto se mantém. Doações por Pix (QR gerado no navegador) e GitHub Sponsors, vindas do
// data/config.json; o que ainda não está ligado aparece como "em breve", sem link quebrado. Links de afiliado sempre
// marcados, nada de anúncio. Pro e cursos só como "em breve".
import type { ReactNode } from 'react'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { linkLegal } from '@/lib/paginas'
import { Botao } from '@/components/Botao'
import { Icone } from '@/components/Icone'
import { Pix } from './DialogoApoio'
import s from './Apoie.module.css'

function Cartao({ titulo, sub, breve, children }: { titulo: string; sub: string; breve?: boolean; children?: ReactNode }) {
  const T = useT()
  return (
    <article className={s.cartao} aria-label={titulo}>
      <div className={s.cartaoCab}>
        <h3>{titulo}</h3>
        {breve && <span className={s.breve}>{T.t('apoie.breve')}</span>}
      </div>
      <p className="note">{sub}</p>
      {breve ? <p className={s.breveNota}>{T.t('apoie.breveNota')}</p> : children}
    </article>
  )
}

function Afiliados() {
  const T = useT()
  const { afiliados: a } = useConfig()
  const lista: { nome: string; url: string }[] = []
  if (a.nuvem.url) lista.push({ nome: T.t('apoie.afilNuvem') + (a.nuvem.nome ? ` (${a.nuvem.nome})` : ''), url: a.nuvem.url })
  if (!T.en && a.amazonTag) lista.push({ nome: T.t('apoie.afilAmazon'), url: `https://www.amazon.com.br/?tag=${encodeURIComponent(a.amazonTag)}` })
  if (!T.en && a.lojaPecas.url) lista.push({ nome: T.t('apoie.afilLoja') + (a.lojaPecas.nome ? ` (${a.lojaPecas.nome})` : ''), url: a.lojaPecas.url })
  return (
    <section className={s.secao} aria-labelledby="apoie-afil">
      <h2 id="apoie-afil">{T.t('apoie.afilH')}</h2>
      <p className="note">{T.t('apoie.afilSub')}</p>
      {lista.length ? (
        <ul className={s.afiliados}>
          {lista.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="sponsored noopener">
                {l.nome}
                <Icone nome="ext" />
              </a>
              <span className={s.tagAfiliado}>{T.t('apoie.afilTag')}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.breveNota}>{T.t('apoie.afilNenhum')}</p>
      )}
      <p className={s.aviso}>{(T.en && a.avisoEn) || a.aviso || T.t('afil.default')}</p>
    </section>
  )
}

export function Apoie() {
  const T = useT()
  const { apoio, comunidade } = useConfig()
  const repo = `https://github.com/${comunidade.repositorio}`
  const sponsors = apoio.githubSponsors ? `https://github.com/sponsors/${encodeURIComponent(apoio.githubSponsors)}` : ''
  const gh = (
    <Cartao key="gh" titulo={T.t('apoie.ghH')} sub={T.t('apoie.ghSub')} breve={!sponsors}>
      <Botao variante="pri" icone="heart" href={sponsors} externo>
        {T.t('apoio.gh')}
      </Botao>
    </Cartao>
  )
  const pix = (
    <Cartao key="pix" titulo={T.t('apoie.pixH')} sub={T.t('apoie.pixSub')} breve={!apoio.pix.chave}>
      <Pix />
    </Cartao>
  )
  return (
    <div className="tela">
      <div>
        <h1 className={s.titulo}>{T.t('apoie.h')}</h1>
        <p className={s.lede}>{T.t('apoie.lead')}</p>
      </div>
      <section className={s.secao} aria-labelledby="apoie-doar">
        <h2 id="apoie-doar">{T.t('apoie.doarH')}</h2>
        <p className="note">{T.t('apoie.doarSub')}</p>
        <div className={s.grade}>{T.en ? [gh, pix] : [pix, gh]}</div>
        {apoio.outros.length > 0 && (
          <div className="row-btns">
            {apoio.outros.map((o) => (
              <Botao key={o.url} icone="ext" href={o.url} externo>
                {o.nome || T.t('apoio.other')}
              </Botao>
            ))}
          </div>
        )}
      </section>
      <Afiliados />
      <section className={s.secao} aria-labelledby="apoie-ads">
        <h2 id="apoie-ads">{T.t('apoie.semAdsH')}</h2>
        <p className="note">{T.t('apoie.semAdsSub')}</p>
      </section>
      <section className={s.secao} aria-labelledby="apoie-ajudar">
        <h2 id="apoie-ajudar">{T.t('apoie.ajudarH')}</h2>
        <div className="row-btns">
          <Botao icone="github" href={repo} externo>
            {T.t('apoie.ajudarStar')}
          </Botao>
          <Botao href="/setup">{T.t('apoie.ajudarPack')}</Botao>
          <Botao icone="ext" href={`${repo}/blob/v3/CONTRIBUTING.md`} externo>
            {T.t('apoie.ajudarCodigo')}
          </Botao>
        </div>
      </section>
      <section className={s.secao} aria-labelledby="apoie-breve">
        <h2 id="apoie-breve">{T.t('apoie.breveH')}</h2>
        <p className="note">{T.t('apoie.breveSub')}</p>
      </section>
      <p className="note">
        <a className="link" href={linkLegal('transparencia', T.lang)}>
          {T.t('apoie.transp')}
        </a>
      </p>
    </div>
  )
}
