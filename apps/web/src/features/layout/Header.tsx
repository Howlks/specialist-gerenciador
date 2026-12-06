'use client'
// The sticky header. It writes its real height to --header-h (it changes with the width), so the bars that stick under it
// (Explore's search bar, the filter column) sit right below it. On a wide screen everything is in one row; narrower, the
// tools (support, language, PC, account, GitHub) move into the menu, and narrower still the sections go there too, so the
// header stays one slim row (docs/specs/site/site-header.md).
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useConfig } from '@/lib/config-context'
import { hasSupport } from '@/lib/config'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Logo } from '@/components/Logo'
import { Sheet } from '@/components/Sheet'
import { AccountButton } from '../account/AccountButton'
import { useAccount } from '../account/AccountProvider'
import { useWindows } from '../windows/WindowsProvider'
import { PCPill } from '../my-pc/PCPill'
import { GitHubStars } from './GitHubStars'
import { LanguageSelector } from './LanguageSelector'
import s from './Header.module.css'

export const ROUTES = [
  { href: '/', labelKey: 'nav.home' },
  { href: '/explore', labelKey: 'nav.explore' },
  { href: '/packs', labelKey: 'nav.packs' },
  { href: '/community', labelKey: 'nav.community' },
  { href: '/setup', labelKey: 'nav.setup' },
  { href: '/how-it-works', labelKey: 'nav.how' },
] as const

export const MENU_ID = 'site-menu'

export function Header() {
  const T = useT()
  const current = usePathname()
  const config = useConfig()
  const { setup } = useAppState()
  const { open } = useWindows()
  const account = useAccount()
  const ref = useRef<HTMLElement>(null)
  const menuBtn = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const write = () => document.documentElement.style.setProperty('--header-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    write()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(write)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // A new page closes the menu.
  useEffect(() => setMenu(false), [current])
  // Growing past the menu's width closes it: everything is back in the row.
  useEffect(() => {
    if (!menu) return
    const q = window.matchMedia('(min-width: 1280px)')
    const fit = () => q.matches && setMenu(false)
    q.addEventListener?.('change', fit)
    return () => q.removeEventListener?.('change', fit)
  }, [menu])
  // The row leaves out "Início": the logo next to it is the link to the home page, and the space goes to the tools (R4).
  const links = (cls: string, onPick?: () => void, row = false) =>
    ROUTES.filter((r) => !row || r.href !== '/').map((r) => (
      <Link key={r.href} href={r.href} className={cls} aria-current={current === r.href ? 'page' : undefined} onClick={onPick}>
        {T.t(r.labelKey)}
        {r.href === '/setup' && setup.length > 0 && <span className={s.count}>{setup.length}</span>}
      </Link>
    ))
  const support = hasSupport(config)
  // A window opened from the menu takes the place of the menu.
  const supportFromMenu = () => {
    setMenu(false)
    open('support')
  }
  return (
    <header ref={ref} className={`${s.top} gutter`}>
      <div className={`wrap ${s.row}`}>
        <span className={s.brand}>
          <Logo label={T.t('brand.aria')} animated current={current === '/'} />
        </span>
        <nav className={s.nav} aria-label={T.t('nav.aria')}>
          {links(s.link, undefined, true)}
        </nav>
        <div className={s.tools}>
          {support && (
            // In the row only the heart shows; the word stays the name (for screen readers and voice commands) and the tooltip.
            <Button size="sm" icon="heartFull" className={`${s.support} ${s.supportIcon}`} title={T.t('support.btn')} onClick={() => open('support')}>
              <span className="sr">{T.t('support.btn')}</span>
            </Button>
          )}
          <LanguageSelector />
          <PCPill className={s.pc} />
          <AccountButton short />
          <GitHubStars variant="compact" className={s.gh} />
        </div>
        <button
          ref={menuBtn}
          type="button"
          className={s.menuBtn}
          aria-haspopup="dialog"
          aria-expanded={menu}
          aria-controls={MENU_ID}
          onClick={() => setMenu((m) => !m)}
        >
          {/* The name is the word on the button ("Menu"), so a voice command that says it reaches it; aria-expanded tells
              whether it is open. */}
          <Icon name="menu" />
          <span className={s.menuWord}>{T.t('nav.menu')}</span>
          {setup.length > 0 && (
            <>
              <span className={`${s.count} ${s.menuCount}`} aria-hidden="true">
                {setup.length}
              </span>
              <span className="sr">{T.t('nav.menuSetup', { n: setup.length })}</span>
            </>
          )}
        </button>
      </div>
      <Sheet
        open={menu}
        onClose={() => setMenu(false)}
        title={T.t('nav.menu')}
        id={MENU_ID}
        returnTo={menuBtn}
        footer={
          <div className={s.menuFoot}>
            <GitHubStars variant="menu" />
            {support && (
              <Button size="sm" icon="heartFull" className={s.support} onClick={supportFromMenu}>
                {T.t('support.btn')}
              </Button>
            )}
          </div>
        }
      >
        <nav className={s.menuNav} aria-label={T.t('nav.aria')}>
          {links(s.menuLink, () => setMenu(false))}
        </nav>
        <div className={s.menuTools}>
          <div className={s.menuRow}>
            <span className={s.menuLabel}>{T.t('nav.language')}</span>
            <LanguageSelector />
          </div>
          <div className={s.menuRow}>
            <span className={s.menuLabel}>{T.t('nav.pc')}</span>
            <span onClickCapture={() => setMenu(false)}>
              <PCPill />
            </span>
          </div>
          {account.enabled && (
            <div className={s.menuRow}>
              <span className={s.menuLabel}>{T.t('nav.account')}</span>
              {/* Signed in: a link to /account with the photo and the words "Minha conta"; signed out: "Entrar com Google". */}
              <AccountButton label />
            </div>
          )}
        </div>
      </Sheet>
    </header>
  )
}
