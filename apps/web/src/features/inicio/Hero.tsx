'use client'
// Topo do início: chamada, botões (o do app só com instalador publicado) e os números do catálogo.
import { ITENS, totalEstrelas } from '@/lib/catalogo'
import { useConfig } from '@/lib/config-contexto'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { useMontado } from '@/lib/useMontado'
import { Botao } from '@/components/Botao'
import { pelaLoja, urlDownload } from '../app-ponte/links'
import { sistemaDownload } from '../app-ponte/useTemApp'
import { sistemaDoNavegador } from '../meu-pc/deteccao'
import { CenaLogo } from './CenaLogo'
import s from './Hero.module.css'

function BotoesHero() {
  const T = useT()
  const { app } = useConfig()
  const { pc } = useEstado()
  const navegador = useMontado() ? sistemaDoNavegador() : ''
  const os = sistemaDownload(pc.os, navegador)
  const intel = pc.brand === 'intel' || pc.brand === 'amd'
  const url = pc.os === 'mobile' || navegador === 'mobile' ? '' : urlDownload(app.downloads, os, intel)
  return (
    <div className={s.cta}>
      {url && (
        <Botao variante="pri" tamanho="lg" icone="dl" href={url}>
          {pelaLoja(app.downloads, os) ? T.t('hero.ctaLoja') : T.t('hero.ctaApp', { os: T.osN(os) })}
        </Botao>
      )}
      <Botao variante={url ? undefined : 'pri'} tamanho="lg" href="/packs">
        {T.t('hero.ctaPacks')}
      </Botao>
      <Botao tamanho="lg" href="/explorar">
        {T.t('hero.ctaExplore')}
      </Botao>
    </div>
  )
}

export function Hero() {
  const T = useT()
  return (
    <div className={s.hero}>
      <div>
        <span className={s.chapeu}>
          <i />
          <span>{T.t('hero.eyebrow')}</span>
        </span>
        <h1>
          <Rico texto={T.t('hero.h1')} />
        </h1>
        <p className={s.lede}>{T.t('hero.lede')}</p>
        <BotoesHero />
        <div className={s.fatos}>
          <span>
            <b>{ITENS.length}</b> {T.t('facts.projects')}
          </span>
          <span>
            <b>{T.num(totalEstrelas())}</b> {T.t('facts.stars')}
          </span>
          <span>
            <b>4</b> {T.t('facts.places')}
          </span>
        </div>
      </div>
      <CenaLogo />
    </div>
  )
}
