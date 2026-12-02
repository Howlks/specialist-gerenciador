'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useConfig } from '@/lib/config-context'
import { hasSupport } from '@/lib/config'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Logo } from '@/components/Logo'
import { AccountButton } from '../account/AccountButton'
import { useWindows } from '../windows/WindowsProvider'
import { PCPill } from '../my-pc/PCPill'
import { LanguageSelector } from './LanguageSelector'
import s from './Header.module.css'

const ROUTES = [
  { href: '/', chave: 'nav.inicio' },
  { href: '/explorar', chave: 'nav.explorar' },
  { href: '/packs', chave: 'nav.packs' },
  { href: '/setup', chave: 'nav.setup' },
  { href: '/como-funciona', chave: 'nav.como' },
] as const

export function Header() {
  const T = useT()
  const current = usePathname()
  const config = useConfig()
  const { setup } = useAppState()
  const { abrir } = useWindows()
  return (
    <header className={`${s.topo} gutter`}>
      <div className={`wrap ${s.linha}`}>
        <span className={s.marca}>
          <Logo rotulo={T.t('brand.aria')} animada />
        </span>
        <nav className={s.nav} aria-label={T.t('nav.aria')}>
          {ROUTES.map((r) => (
            <Link key={r.href} href={r.href} aria-current={current === r.href ? 'page' : undefined}>
              {T.t(r.chave)}
              {r.href === '/setup' && setup.length > 0 && <span className={s.contagem}>{setup.length}</span>}
            </Link>
          ))}
        </nav>
        <div className={s.ferramentas}>
          {hasSupport(config) && (
            <Button tamanho="sm" icone="heartFull" className={s.apoio} onClick={() => abrir('apoio')}>
              {T.t('apoio.btn')}
            </Button>
          )}
          <LanguageSelector className={s.idioma} />
          <PCPill className={s.pc} />
          <AccountButton className={s.conta} />
        </div>
      </div>
    </header>
  )
}
