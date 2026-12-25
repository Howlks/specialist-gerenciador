'use client'
// "Seus projetos e packs", the account page's section for authors (docs/specs/site/account-page.md R15 to R21): the
// catalog items claimed by a GitHub username or in its repositories, its approved community packs, the public numbers
// of each project and where GitHub shows the visits that came from the site. Only the public catalog is read: this
// section sends no request, and every github.com link sends GitHub only the site's address (rel="noopener", R21).
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from '@/components/SiteLink'
import { authorProjects, projectNumbers, type AuthorProjects } from '@specialist-agent/core/author-projects'
import { reviewedClaim } from '@specialist-agent/core/claim'
import { CATALOG, ITEMS, itemById, type Item } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { itemRoute } from '@/lib/seo'
import { Button } from '@/components/Button'
import { Tag } from '@/components/Tag'
import { COMMUNITY_PACKS, type CommunityPack } from '../community/data'
import { SubmitButton } from '../community/SubmitButton'
import { claimFormUrl, claimItemUrl, siteBase } from '../community/submit'
import { forgetGitHubLogin, loadGitHubLogin, saveGitHubLogin } from './github-login'
import s from './AccountPage.module.css'

/** A link to github.com: a new tab, no opener, and the browser's default referrer (only the site's address, R21). */
const GITHUB = { target: '_blank', rel: 'noopener' } as const

/** The host the Traffic page lists for this site (R20). */
function hostOf(site: string): string {
  try {
    return new URL(siteBase(site)).hostname
  } catch {
    return 'specialistagent.com.br'
  }
}

export function AuthorSection({ items = ITEMS, packs = COMMUNITY_PACKS }: { items?: readonly Item[]; packs?: readonly CommunityPack[] }) {
  const T = useT()
  const [login, setLogin] = useState('')
  const [typed, setTyped] = useState('')
  const [invalid, setInvalid] = useState(false)
  // The username lives only in this browser: it is read after the page hydrates (R15).
  useEffect(() => {
    const stored = loadGitHubLogin()
    setLogin(stored)
    setTyped(stored)
  }, [])
  const forget = () => {
    forgetGitHubLogin()
    setLogin('')
    setTyped('')
    setInvalid(false)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!typed.trim()) return forget()
    const saved = saveGitHubLogin(typed)
    setInvalid(!saved)
    if (saved) {
      setLogin(saved)
      setTyped(saved)
    }
  }
  const view = useMemo(() => authorProjects(login, items, packs), [login, items, packs])
  return (
    <section className={`${s.card} ${s.author}`} aria-labelledby="account-author">
      <h2 id="account-author">{T.t('account.au.h')}</h2>
      <p className="note">{T.t('account.au.sub')}</p>
      <form className={s.loginForm} onSubmit={submit} noValidate>
        <label htmlFor="account-gh-login">{T.t('account.au.field')}</label>
        <div className={s.loginRow}>
          <input
            id="account-gh-login"
            type="text"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={60}
            value={typed}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? 'account-gh-login-error account-gh-login-note' : 'account-gh-login-note'}
            onChange={(e) => setTyped(e.target.value)}
          />
          <Button type="submit" size="sm" icon="github">
            {T.t('account.au.show')}
          </Button>
          {login && (
            <Button size="sm" icon="x" onClick={forget}>
              {T.t('account.au.forget')}
            </Button>
          )}
        </div>
        {invalid && (
          <p id="account-gh-login-error" className={s.error} role="alert">
            {T.t('account.au.invalid')}
          </p>
        )}
        <p id="account-gh-login-note" className="note">
          {T.t('account.au.note')}
        </p>
      </form>
      {login && <AuthorLists login={login} view={view} />}
    </section>
  )
}

function AuthorLists({ login, view }: { login: string; view: AuthorProjects<Item, CommunityPack> }) {
  const T = useT()
  const { community, brand } = useConfig()
  return (
    <div className={s.stack}>
      <p className="note" role="status">
        {T.t('account.au.showing', { x: login })} {T.t('account.au.date', { date: T.data(CATALOG.updatedAt) })}
      </p>
      <div>
        <h3>{T.t('account.au.projectsH')}</h3>
        {view.claimed.length === 0 ? (
          // Empty: it points to the claim, the items below when there are some, else the empty form (R16).
          <p className="note">
            {T.t('account.au.projectsEmpty', { x: login })}{' '}
            {view.unclaimed.length > 0 ? (
              T.t('account.au.projectsEmptyBelow')
            ) : (
              <a className="link" href={claimFormUrl(community.repository)} {...GITHUB}>
                {T.t('account.au.claimForm')}
              </a>
            )}
          </p>
        ) : (
          <ul className={s.projects}>
            {view.claimed.map((m) => (
              <Project key={m.id} item={m} />
            ))}
          </ul>
        )}
      </div>
      {view.unclaimed.length > 0 && (
        <div>
          <h3>{T.t('account.au.unclaimedH')}</h3>
          <p className="note">{T.t('account.au.unclaimedSub', { x: login })}</p>
          <ul className={s.projects}>
            {view.unclaimed.map((m) => (
              <Project key={m.id} item={m} claimable />
            ))}
          </ul>
        </div>
      )}
      <div>
        <h3>{T.t('account.au.packsH')}</h3>
        {view.packs.length === 0 ? (
          <p className="note">{T.t('account.au.packsEmpty', { x: login })}</p>
        ) : (
          <ul className={s.projects}>
            {view.packs.map((p) => (
              <AuthorPack key={p.number || p.url} pack={p} />
            ))}
          </ul>
        )}
        <div className="row-btns">
          <SubmitButton />
        </div>
      </div>
      <div>
        <h3>{T.t('account.au.trafficH')}</h3>
        <ul className={s.drive}>
          <li>{T.t('account.au.traffic1', { host: hostOf(brand.url) })}</li>
          <li>{T.t('account.au.traffic2')}</li>
          <li>{T.t('account.au.traffic3')}</li>
          <li>{T.t('account.au.traffic4')}</li>
        </ul>
      </div>
    </div>
  )
}

/** The public numbers of a project, each shown only when the catalog has it (R19). */
function numbersOf(m: Item, T: ReturnType<typeof useT>): string[] {
  const n = projectNumbers(m)
  const locale = T.lang === 'en' ? 'en' : 'pt-BR'
  const whole = (x: number) => x.toLocaleString(locale)
  return [
    n.stars !== undefined ? T.tn('account.au.stars', n.stars, { n: whole(n.stars) }) : '',
    n.trending !== undefined ? T.t('account.au.trending', { n: `${n.trending > 0 ? '+' : ''}${whole(n.trending)}` }) : '',
    n.contributors !== undefined ? T.tn('account.au.contrib', n.contributors, { n: whole(n.contributors) }) : '',
    n.push ? T.t('account.au.push', { x: T.data(n.push) }) : '',
    n.license ? T.t('account.au.license', { x: n.license }) : '',
    n.archived ? T.t('account.au.archived') : '',
  ].filter(Boolean)
}

function Project({ item: m, claimable }: { item: Item; claimable?: boolean }) {
  const T = useT()
  const { community, brand } = useConfig()
  const reviewed = reviewedClaim(m)
  const numbers = numbersOf(m, T)
  return (
    <li className={s.project}>
      <div className={s.projectHead}>
        <Link href={itemRoute(m.id)}>{T.name(m)}</Link>
        {reviewed && <Tag kind="official">{T.t('dr.claim')}</Tag>}
      </div>
      {numbers.length > 0 && <p className="note">{numbers.join(' · ')}</p>}
      <div className={s.projectLinks}>
        <a className="link" href={`https://github.com/${m.repo}`} {...GITHUB}>
          github.com/{m.repo}
        </a>
        <a className="link" href={`https://github.com/${m.repo}/graphs/traffic`} {...GITHUB} aria-label={T.t('account.au.trafficAria', { x: m.repo })}>
          {T.t('account.au.traffic')}
        </a>
        {claimable && (
          <Button size="sm" icon="github" href={claimItemUrl(community.repository, brand.url, m.id, m.name)} external rel={GITHUB.rel} aria-label={T.t('account.au.claimAria', { x: T.name(m) })}>
            {T.t('account.au.claim')}
          </Button>
        )}
      </div>
    </li>
  )
}

function AuthorPack({ pack }: { pack: CommunityPack }) {
  const T = useT()
  const items = pack.items.flatMap((id) => itemById(id) ?? [])
  return (
    <li className={s.project}>
      <div className={s.projectHead}>
        <b>{pack.title}</b>
        {pack.createdAt && <span className="note">{T.data(pack.createdAt)}</span>}
      </div>
      <ul className={s.chips}>
        {items.map((m) => (
          <li key={m.id}>
            <Link href={itemRoute(m.id)}>{T.name(m)}</Link>
          </li>
        ))}
      </ul>
      <div className={s.projectLinks}>
        <a className="link" href={pack.url} {...GITHUB}>
          {T.t('comm.seeIssue')}
        </a>
      </div>
    </li>
  )
}
