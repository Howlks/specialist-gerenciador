'use client'
// Top of the home page: headline, buttons (the install one only with the agent published) and the catalog numbers.
import { ITENS, totalEstrelas } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { useMontado } from '@/lib/useMontado'
import { Botao } from '@/components/Botao'
import { useTemApp } from '../app/useTemApp'
import { useJanelas } from '../janelas/JanelasProvider'
import { sistemaDoNavegador } from '../meu-pc/deteccao'
import { CenaLogo } from './CenaLogo'
import s from './Hero.module.css'

function BotoesHero() {
  const T = useT()
  const { pc } = useEstado()
  const { abrir } = useJanelas()
  const navegador = useMontado() ? sistemaDoNavegador() : ''
  const instalar = useTemApp() && pc.os !== 'mobile' && navegador !== 'mobile'
  return (
    <div className={s.cta}>
      {instalar && (
        <Botao variante="pri" tamanho="lg" icone="terminal" onClick={() => abrir('app')}>
          {T.t('hero.ctaApp')}
        </Botao>
      )}
      <Botao variante={instalar ? undefined : 'pri'} tamanho="lg" href="/packs">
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
