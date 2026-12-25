'use client'
// The sticky header. It writes its real height to --header-h (it changes with the width), so the bars that stick under it
// (Explore's search bar, the filter column) sit right below it. One slim row: the logo, the sections in the middle, and
// at the right only the sign-in and the menu, which holds the tools (language, PC, account, GitHub, support) at every
// width and, on a phone, the sections too (docs/specs/site/site-header.md).
import { useEffect, useRef, useState } from 'react'
import Link from '@/components/SiteLink'
import { useSiteRoute } from '@/lib/i18n/site-path'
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
  { href: '/news', labelKey: 'nav.news' },
  { href: '/community', labelKey: 'nav.community' },
  { href: '/setup', labelKey: 'nav.setup' },
  { href: '/how-it-works', labelKey: 'nav.how' },
  { href: '/help', labelKey: 'help.title' },
] as const

export const MENU_ID = 'site-menu'

export function Header() {
  const T = useT()
  const current = useSiteRoute()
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
  // The row leaves out "Ajuda", which the menu and the footer have (site/help-page.md R1). It also leaves out "Início": the logo next to it is the link to the home page (R3). The packs are a tab of Explore, so
  // Explore stays marked on /packs and on a pack page (R4).
  const here = (href: string) => current === href || (href === '/explore' && /^\/packs(\/|$)/.test(current || ''))
  const links = (cls: string, onPick?: () => void, row = false) =>
    ROUTES.filter((r) => !row || (r.href !== '/' && r.href !== '/help')).map((r) => (
      <Link key={r.href} href={r.href} className={cls} aria-current={here(r.href) ? 'page' : undefined} onClick={onPick}>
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
        {/* At the right only the sign-in and the menu: the other tools live in the menu at every width (R4). */}
        <div className={s.tools}>
          <span className={s.account}>
            <AccountButton short />
          </span>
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
