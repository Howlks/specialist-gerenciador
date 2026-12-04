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
  { href: '/', labelKey: 'nav.inicio' },
  { href: '/explore', labelKey: 'nav.explorar' },
  { href: '/packs', labelKey: 'nav.packs' },
  { href: '/setup', labelKey: 'nav.setup' },
  { href: '/how-it-works', labelKey: 'nav.como' },
] as const

export function Header() {
  const T = useT()
  const current = usePathname()
  const config = useConfig()
  const { setup } = useAppState()
  const { open } = useWindows()
  return (
    <header className={`${s.top} gutter`}>
      <div className={`wrap ${s.row}`}>
        <span className={s.brand}>
          <Logo label={T.t('brand.aria')} animated />
        </span>
        <nav className={s.nav} aria-label={T.t('nav.aria')}>
          {ROUTES.map((r) => (
            <Link key={r.href} href={r.href} aria-current={current === r.href ? 'page' : undefined}>
              {T.t(r.labelKey)}
              {r.href === '/setup' && setup.length > 0 && <span className={s.count}>{setup.length}</span>}
            </Link>
          ))}
        </nav>
        <div className={s.tools}>
          {hasSupport(config) && (
            <Button size="sm" icon="heartFull" className={s.support} onClick={() => open('support')}>
              {T.t('apoio.btn')}
            </Button>
          )}
          <LanguageSelector className={s.language} />
          <PCPill className={s.pc} />
          <AccountButton className={s.account} />
        </div>
      </div>
    </header>
  )
}
