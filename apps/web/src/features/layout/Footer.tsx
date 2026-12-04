'use client'
import Link from 'next/link'
import { CATALOG } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { Logo } from '@/components/Logo'
import { useHasApp } from '../app/useHasApp'
import { useWindows } from '../windows/WindowsProvider'
import s from './Footer.module.css'

export function Footer() {
  const T = useT()
  const config = useConfig()
  const { abrir } = useWindows()
  const hasApp = useHasApp()
  const slogan = (T.en && config.marca.sloganEn) || config.marca.slogan
  return (
    <footer className={`${s.rodape} gutter`}>
      <div className="wrap">
        <div className={s.colunas}>
          <div>
            <Logo rotulo={T.t('brand.aria')} />
            <p className={`note ${s.slogan}`}>{slogan}</p>
          </div>
          <div>
            <b>{T.t('foot.product')}</b>
            <Link href="/explore">{T.t('nav.explorar')}</Link>
            <Link href="/packs">{T.t('nav.packs')}</Link>
            <Link href="/setup">{T.t('nav.setup')}</Link>
            {hasApp && (
              <button type="button" onClick={() => abrir('app')}>
                {T.t('foot.app')}
              </button>
            )}
            <Link href="/how-it-works">{T.t('nav.como')}</Link>
            <Link href="/badge">{T.t('foot.badge')}</Link>
          </div>
          <div>
            <b>{T.t('foot.project')}</b>
            <Link href="/support">{T.t('foot.support')}</Link>
            <a href={legalLink('transparencia', T.lang)}>{T.t('foot.transp')}</a>
            <a href={legalLink('termos', T.lang)}>{T.t('foot.terms')}</a>
            <a href={legalLink('privacidade', T.lang)}>{T.t('foot.privacy')}</a>
            <a href={legalLink('seguranca', T.lang)}>{T.t('foot.security')}</a>
          </div>
        </div>
        <div className={s.legal}>
          <span>{T.t('foot.legal', { date: T.data(CATALOG.atualizadoEm) })}</span>
          <span>{T.t('foot.owners')}</span>
        </div>
      </div>
    </footer>
  )
}
