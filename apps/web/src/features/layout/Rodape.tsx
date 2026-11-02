'use client'
import Link from 'next/link'
import { CATALOGO } from '@/lib/catalogo'
import { temApoio } from '@/lib/config'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { linkLegal } from '@/lib/paginas'
import { Marca } from '@/components/Marca'
import { useTemApp } from '../app-ponte/useTemApp'
import { useJanelas } from '../janelas/JanelasProvider'
import s from './Rodape.module.css'

export function Rodape() {
  const T = useT()
  const config = useConfig()
  const { abrir } = useJanelas()
  const temApp = useTemApp()
  const slogan = (T.en && config.marca.sloganEn) || config.marca.slogan
  return (
    <footer className={`${s.rodape} gutter`}>
      <div className="wrap">
        <div className={s.colunas}>
          <div>
            <Marca rotulo={T.t('brand.aria')} />
            <p className={`note ${s.slogan}`}>{slogan}</p>
          </div>
          <div>
            <b>{T.t('foot.product')}</b>
            <Link href="/explorar">{T.t('nav.explorar')}</Link>
            <Link href="/packs">{T.t('nav.packs')}</Link>
            <Link href="/setup">{T.t('nav.setup')}</Link>
            {temApp && (
              <button type="button" onClick={() => abrir('app')}>
                {T.t('foot.app')}
              </button>
            )}
            <Link href="/como-funciona">{T.t('nav.como')}</Link>
          </div>
          <div>
            <b>{T.t('foot.project')}</b>
            {temApoio(config) && (
              <button type="button" onClick={() => abrir('apoio')}>
                {T.t('apoio.btn')}
              </button>
            )}
            <a href={linkLegal('transparencia', T.lang)}>{T.t('foot.transp')}</a>
            <a href={linkLegal('termos', T.lang)}>{T.t('foot.terms')}</a>
            <a href={linkLegal('privacidade', T.lang)}>{T.t('foot.privacy')}</a>
            <a href={linkLegal('seguranca', T.lang)}>{T.t('foot.security')}</a>
            {config.anuncieEmail && <a href={`mailto:${config.anuncieEmail}?subject=${encodeURIComponent(T.t('foot.adSubject'))}`}>{T.t('foot.advertise')}</a>}
          </div>
        </div>
        <div className={s.legal}>
          <span>{T.t('foot.legal', { date: T.data(CATALOGO.atualizadoEm) })}</span>
          <span>{T.t('foot.owners')}</span>
        </div>
      </div>
    </footer>
  )
}
