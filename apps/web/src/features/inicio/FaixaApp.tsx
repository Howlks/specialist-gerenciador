'use client'
// Manager banner on the home page. Only shows with the agent published.
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useConfig } from '@/lib/config-contexto'
import { Botao } from '@/components/Botao'
import { Icone, type NomeIcone } from '@/components/Icone'
import { enderecoGerenciador } from '../app/links'
import { useTemApp } from '../app/useTemApp'
import { useJanelas } from '../janelas/JanelasProvider'
import { MockApp } from './MockApp'
import s from './FaixaApp.module.css'

const PONTOS: [string, NomeIcone][] = [['f1', 'list'], ['f2', 'refresh'], ['f3', 'power'], ['f4', 'bars'], ['f5', 'bulb']]

export function FaixaApp() {
  const T = useT()
  const { app } = useConfig()
  const { abrir } = useJanelas()
  if (!useTemApp()) return null
  return (
    <section className={s.faixa} aria-labelledby="faixaApp">
      <div>
        <span className={s.chapeu}>
          <i />
          {T.t('ab.eyebrow')}
        </span>
        <h2 id="faixaApp">{T.t('ab.h')}</h2>
        <p className={`note ${s.sub}`}>{T.t('ab.sub')}</p>
        <ul className={s.lista}>
          {PONTOS.map(([f, icone]) => (
            <li key={f}>
              <Icone nome={icone} />
              <div>
                <b>{T.t(`ab.${f}T` as 'ab.f1T')}</b>
                <span>{T.t(`ab.${f}D` as 'ab.f1D')}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className={`row-btns ${s.cta}`}>
          <Botao variante="pri" icone="terminal" onClick={() => abrir('app')}>
            {T.t('hero.ctaApp')}
          </Botao>
          <Botao icone="app" href={enderecoGerenciador(app.porta)} externo>
            {T.t('qa.appOpen')}
          </Botao>
        </div>
      </div>
      <MockApp />
    </section>
  )
}
