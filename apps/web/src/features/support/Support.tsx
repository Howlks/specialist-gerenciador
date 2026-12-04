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

function Card({ title, sub, brief, children }: { title: string; sub: string; brief?: boolean; children?: ReactNode }) {
  const T = useT()
  return (
    <article className={s.card} aria-label={title}>
      <div className={s.cardHead}>
        <h3>{title}</h3>
        {brief && <span className={s.soon}>{T.t('apoie.breve')}</span>}
      </div>
      <p className="note">{sub}</p>
      {brief ? <p className={s.soonNote}>{T.t('apoie.breveNota')}</p> : children}
    </article>
  )
}

function Affiliates() {
  const T = useT()
  const { afiliados: a } = useConfig()
  const list: { name: string; url: string }[] = []
  if (a.nuvem.url) list.push({ name: T.t('apoie.afilNuvem') + (a.nuvem.nome ? ` (${a.nuvem.nome})` : ''), url: a.nuvem.url })
  if (!T.en && a.amazonTag) list.push({ name: T.t('apoie.afilAmazon'), url: `https://www.amazon.com.br/?tag=${encodeURIComponent(a.amazonTag)}` })
  if (!T.en && a.lojaPecas.url) list.push({ name: T.t('apoie.afilLoja') + (a.lojaPecas.nome ? ` (${a.lojaPecas.nome})` : ''), url: a.lojaPecas.url })
  return (
    <section className={s.section} aria-labelledby="apoie-afil">
      <h2 id="apoie-afil">{T.t('apoie.afilH')}</h2>
      <p className="note">{T.t('apoie.afilSub')}</p>
      {list.length ? (
        <ul className={s.affiliates}>
          {list.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="sponsored noopener">
                {l.name}
                <Icon name="ext" />
              </a>
              <span className={s.affiliateTag}>{T.t('apoie.afilTag')}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.soonNote}>{T.t('apoie.afilNenhum')}</p>
      )}
      <p className={s.notice}>{(T.en && a.avisoEn) || a.aviso || T.t('afil.default')}</p>
    </section>
  )
}

export function Support() {
  const T = useT()
  const { apoio, comunidade } = useConfig()
  const repo = `https://github.com/${comunidade.repositorio}`
  const sponsors = apoio.githubSponsors ? `https://github.com/sponsors/${encodeURIComponent(apoio.githubSponsors)}` : ''
  const gh = (
    <Card key="gh" title={T.t('apoie.ghH')} sub={T.t('apoie.ghSub')} brief={!sponsors}>
      <Button variant="pri" icon="heart" href={sponsors} external>
        {T.t('apoio.gh')}
      </Button>
    </Card>
  )
  const pix = (
    <Card key="pix" title={T.t('apoie.pixH')} sub={T.t('apoie.pixSub')} brief={!apoio.pix.chave}>
      <Pix />
    </Card>
  )
  return (
    <div className="screen">
      <div>
        <h1 className={s.title}>{T.t('apoie.h')}</h1>
        <p className={s.lede}>{T.t('apoie.lead')}</p>
      </div>
      <section className={s.section} aria-labelledby="apoie-doar">
        <h2 id="apoie-doar">{T.t('apoie.doarH')}</h2>
        <p className="note">{T.t('apoie.doarSub')}</p>
        <div className={s.grid}>{T.en ? [gh, pix] : [pix, gh]}</div>
        {apoio.outros.length > 0 && (
          <div className="row-btns">
            {apoio.outros.map((o) => (
              <Button key={o.url} icon="ext" href={o.url} external>
                {o.nome || T.t('apoio.other')}
              </Button>
            ))}
          </div>
        )}
      </section>
      <Affiliates />
      <section className={s.section} aria-labelledby="apoie-ads">
        <h2 id="apoie-ads">{T.t('apoie.semAdsH')}</h2>
        <p className="note">{T.t('apoie.semAdsSub')}</p>
      </section>
      <section className={s.section} aria-labelledby="apoie-ajudar">
        <h2 id="apoie-ajudar">{T.t('apoie.ajudarH')}</h2>
        <div className="row-btns">
          <Button icon="github" href={repo} external>
            {T.t('apoie.ajudarStar')}
          </Button>
          <Button href="/setup">{T.t('apoie.ajudarPack')}</Button>
          <Button icon="ext" href={`${repo}/blob/v3/CONTRIBUTING.md`} external>
            {T.t('apoie.ajudarCodigo')}
          </Button>
        </div>
      </section>
      <p className="note">
        <a className="link" href={legalLink('transparency', T.lang)}>
          {T.t('apoie.transp')}
        </a>
      </p>
    </div>
  )
}
