'use client'
// At the top: "Entrar com Google", or the account photo as a link to the account page (/account). With expired access, a
// discreet "Sincronizar" next to it. Hidden when sign-in is not configured (docs/specs/site/account-page.md R3).
import { Avatar } from '@/components/Avatar'
import Link from '@/components/SiteLink'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useAccount } from './AccountProvider'
import s from './AccountButton.module.css'

/** `short`: always the short label ("Entrar"), for the header row, where the space is counted; the name stays the full one. `label`: the words "Minha conta" next to the photo, for the menu row. */
export function AccountButton({ className, short = false, label = false }: { className?: string; short?: boolean; label?: boolean }) {
  const T = useT()
  const account = useAccount()
  if (!account.enabled) return null
  const u = account.user
  if (!u) {
    return (
      <Button size="sm" icon="enter" className={className} onClick={account.signIn} aria-label={T.t('account.signIn')} title={short ? T.t('account.signIn') : undefined}>
        {!short && <span className={s.long}>{T.t('account.signIn')}</span>}
        <span className={short ? undefined : s.short}>{T.t('account.signInShort')}</span>
      </Button>
    )
  }
  return (
    <div className={[s.account, className].filter(Boolean).join(' ')}>
      {!account.active && (
        <Button size="sm" icon="refresh" onClick={account.signIn} aria-label={T.t('account.expiredAria')}>
          {T.t('account.expired')}
        </Button>
      )}
      <Link href="/account" className={[s.link, label && s.labeled].filter(Boolean).join(' ')} aria-label={T.t('account.pageAria', { x: u.email })} title={label ? undefined : T.t('account.page')}>
        <span className={[s.avatar, !account.active && s.expired].filter(Boolean).join(' ')} aria-hidden="true">
          <Avatar src={u.picture} fallback={(u.name || u.email).charAt(0).toUpperCase()} />
        </span>
        {label && <span className={s.word}>{T.t('account.page')}</span>}
      </Link>
    </div>
  )
}
