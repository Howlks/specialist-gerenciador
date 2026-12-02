'use client'
// "Apoie" page: how the project sustains itself. Donations by Pix (QR generated in the browser) and GitHub Sponsors, from
// data/config.json; what is not turned on yet shows as "em breve", with no broken link. Affiliate links always
// marked, no ads. Pro and courses only as "em breve".
import type { ReactNode } from 'react'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Pix } from './SupportDialog'
import s from './Support.module.css'

function Card({ titulo, sub, breve, children }: { titulo: string; sub: string; breve?: boolean; children?: ReactNode }) {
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

function Affiliates() {
  const T = useT()
  const { afiliados: a } = useConfig()
  const list: { nome: string; url: string }[] = []
  if (a.nuvem.url) list.push({ nome: T.t('apoie.afilNuvem') + (a.nuvem.nome ? ` (${a.nuvem.nome})` : ''), url: a.nuvem.url })
  if (!T.en && a.amazonTag) list.push({ nome: T.t('apoie.afilAmazon'), url: `https://www.amazon.com.br/?tag=${encodeURIComponent(a.amazonTag)}` })
  if (!T.en && a.lojaPecas.url) list.push({ nome: T.t('apoie.afilLoja') + (a.lojaPecas.nome ? ` (${a.lojaPecas.nome})` : ''), url: a.lojaPecas.url })
  return (
    <section className={s.secao} aria-labelledby="apoie-afil">
      <h2 id="apoie-afil">{T.t('apoie.afilH')}</h2>
      <p className="note">{T.t('apoie.afilSub')}</p>
      {list.length ? (
        <ul className={s.afiliados}>
          {list.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="sponsored noopener">
                {l.nome}
                <Icon nome="ext" />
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

export function Support() {
  const T = useT()
  const { apoio, comunidade } = useConfig()
  const repo = `https://github.com/${comunidade.repositorio}`
  const sponsors = apoio.githubSponsors ? `https://github.com/sponsors/${encodeURIComponent(apoio.githubSponsors)}` : ''
  const gh = (
    <Card key="gh" titulo={T.t('apoie.ghH')} sub={T.t('apoie.ghSub')} breve={!sponsors}>
      <Button variante="pri" icone="heart" href={sponsors} externo>
        {T.t('apoio.gh')}
      </Button>
    </Card>
  )
  const pix = (
    <Card key="pix" titulo={T.t('apoie.pixH')} sub={T.t('apoie.pixSub')} breve={!apoio.pix.chave}>
      <Pix />
    </Card>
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
              <Button key={o.url} icone="ext" href={o.url} externo>
                {o.nome || T.t('apoio.other')}
              </Button>
            ))}
          </div>
        )}
      </section>
      <Affiliates />
      <section className={s.secao} aria-labelledby="apoie-ads">
        <h2 id="apoie-ads">{T.t('apoie.semAdsH')}</h2>
        <p className="note">{T.t('apoie.semAdsSub')}</p>
      </section>
      <section className={s.secao} aria-labelledby="apoie-ajudar">
        <h2 id="apoie-ajudar">{T.t('apoie.ajudarH')}</h2>
        <div className="row-btns">
          <Button icone="github" href={repo} externo>
            {T.t('apoie.ajudarStar')}
          </Button>
          <Button href="/setup">{T.t('apoie.ajudarPack')}</Button>
          <Button icone="ext" href={`${repo}/blob/v3/CONTRIBUTING.md`} externo>
            {T.t('apoie.ajudarCodigo')}
          </Button>
        </div>
      </section>
      <section className={s.secao} aria-labelledby="apoie-breve">
        <h2 id="apoie-breve">{T.t('apoie.breveH')}</h2>
        <p className="note">{T.t('apoie.breveSub')}</p>
      </section>
      <p className="note">
        <a className="link" href={legalLink('transparencia', T.lang)}>
          {T.t('apoie.transp')}
        </a>
      </p>
    </div>
  )
}
