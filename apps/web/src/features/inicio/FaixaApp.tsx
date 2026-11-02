'use client'
// Faixa do app no início. Só aparece com instalador publicado ou com o app já conectado.
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao, classesBotao } from '@/components/Botao'
import { Icone, type NomeIcone } from '@/components/Icone'
import { usePonte } from '../app-ponte/PonteProvider'
import { useTemApp } from '../app-ponte/useTemApp'
import { useJanelas } from '../janelas/JanelasProvider'
import { MockApp } from './MockApp'
import s from './FaixaApp.module.css'

const PONTOS: [string, NomeIcone][] = [['f1', 'list'], ['f2', 'refresh'], ['f3', 'power'], ['f4', 'bars'], ['f5', 'bulb']]

export function FaixaApp() {
  const T = useT()
  const ponte = usePonte()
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
          {ponte.on && (
            <span className={classesBotao('feito')}>
              <Icone nome="check" />
              {T.t('app.pill')}
            </span>
          )}
          <Botao variante={ponte.on ? undefined : 'pri'} icone={ponte.on ? undefined : 'dl'} onClick={() => abrir('app')}>
            {T.t(ponte.on ? 'ab.details' : 'app.getShort')}
          </Botao>
          {!ponte.on && ponte.liberada && (
            <Botao icone="link" onClick={() => void ponte.conectar(true)}>
              {T.t('app.connect')}
            </Botao>
          )}
        </div>
      </div>
      <MockApp />
    </section>
  )
}
