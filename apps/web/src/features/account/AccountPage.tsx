'use client'
// The account page, /account (docs/specs/site/account-page.md): the account, every computer with what it has installed,
// My setup, the complete packs and the settings. Filled in the browser from the account state; nothing of it is in the
// generated HTML.
import { useState, type ReactNode } from 'react'
import { Avatar } from '@/components/Avatar'
import Link from '@/components/SiteLink'
import type { Device } from '@specialist-agent/sync/profile'
import { itemById, itemExists } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { time } from '@/lib/format'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { itemRoute, packRoute } from '@/lib/seo'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { Notice } from '@/components/Notice'
import { Tag } from '@/components/Tag'
import { LanguageSelector } from '../layout/LanguageSelector'
import { useWindows } from '../windows/WindowsProvider'
import { accountErrorKey, useAccount, type AccountValue } from './AccountProvider'
import { deviceCode, firstSyncPending, groupInstalled, packsComplete } from './account-page'
import { AuthorSection } from './AuthorSection'
import s from './AccountPage.module.css'

/** How many My setup items the page lists before "e mais N" (R10). */
const SETUP_SHOWN = 6

export function AccountPage() {
  const T = useT()
  const config = useConfig()
  const mounted = useMounted()
  const account = useAccount()
  let body: ReactNode
  // The subtitle lists what the signed-in account brings together: only with the sections (R4).
  let signedIn = false
  // Without the client ID, the account does not exist on this site (R2).
  if (!config.account.googleClientIdWeb) body = <Off />
  // The generated HTML and the hydration: the account is read only in the browser.
  else if (!mounted || !account.enabled) body = <p className="note" role="status">{T.t('account.loading')}</p>
  else if (!account.user) body = <SignedOut signIn={account.signIn} />
  else {
    signedIn = true
    body = <Sections account={account} />
  }
  return (
    <div className={s.page} data-filling={mounted ? undefined : ''}>
      <div className={s.head}>
        <h1>{T.t('account.page')}</h1>
        {signedIn && <p className="note">{T.t('account.pageSub')}</p>}
      </div>
      {body}
      {/* For authors, in every state above: it needs no Google account, only a username kept in this browser (R15). */}
      {mounted && <AuthorSection />}
    </div>
  )
}

function Off() {
  const T = useT()
  return (
    <div className={s.solo}>
      <Notice>{T.t('account.off')}</Notice>
      <p className="note">{T.t('account.offSub')}</p>
      <div className="row-btns">
        <Button href="/explore">{T.t('set.emptyExplore')}</Button>
      </div>
    </div>
  )
}

function SignedOut({ signIn }: { signIn: () => void }) {
  const T = useT()
  return (
    <section className={`${s.card} ${s.solo}`} aria-labelledby="account-signed-out">
      <h2 id="account-signed-out">{T.t('account.signedOutH')}</h2>
      <p>{T.t('account.signedOutSub')}</p>
      <div className="row-btns">
        <Button variant="pri" icon="enter" onClick={signIn}>
          {T.t('account.signIn')}
        </Button>
      </div>
      <p className="note">{T.t('account.note')}</p>
    </section>
  )
}

function Card({ id, title, area, children }: { id: string; title: string; area: string; children: ReactNode }) {
  return (
    <section className={`${s.card} ${s[area]}`} aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}

/**
 * The state of a section that depends on the sync (R5): with no data, loading while the first sync runs, the error after
 * a failed one, or the section's own empty state; with data, a note when the last sync failed.
 */
function SyncState({ account, hasData, empty, stale, children }: { account: AccountValue; hasData: boolean; empty: ReactNode; stale?: string; children?: ReactNode }) {
  const T = useT()
  if (!hasData && firstSyncPending(account))
    return (
      <p className={`note ${s.loading}`} role="status">
        {T.t('account.fetching')}
      </p>
    )
  if (!hasData && account.lastError)
    return (
      <div className={s.stack}>
        <Notice kind="no">{T.t('account.failed', { x: T.t(accountErrorKey(account.lastError.code)) })}</Notice>
        <div className="row-btns">
          <Button size="sm" icon="refresh" disabled={account.syncing} onClick={() => (account.active ? void account.sync() : account.signIn())}>
            {T.t('account.retry')}
          </Button>
        </div>
      </div>
    )
  if (!hasData) return <>{empty}</>
  return (
    <>
      {account.lastError && <p className="note">{stale ?? T.t('account.stale')}</p>}
      {children}
    </>
  )
}

function Sections({ account }: { account: AccountValue }) {
  const T = useT()
  return (
    <div className={s.grid}>
      <Card id="account-account" title={T.t('account.sec.account')} area="aAccount">
        <AccountCard account={account} />
      </Card>
      <Card id="account-computers" title={T.t('account.sec.computers')} area="aComputers">
        <SyncState account={account} hasData={account.devices.length > 0} empty={<NoComputers email={account.user?.email ?? ''} />}>
          <ul className={s.pcs}>
            {account.devices.map((d) => (
              <Computer key={d.id} device={d} />
            ))}
          </ul>
        </SyncState>
      </Card>
      <Card id="account-setup" title={T.t('nav.setup')} area="aSetup">
        <SetupCard account={account} />
      </Card>
      <Card id="account-packs" title={T.t('nav.packs')} area="aPacks">
        <PacksCard account={account} />
      </Card>
      <Card id="account-settings" title={T.t('account.sec.settings')} area="aSettings">
        <Settings />
      </Card>
    </div>
  )
}

function AccountCard({ account }: { account: AccountValue }) {
  const T = useT()
  const [confirming, setConfirming] = useState(false)
  const u = account.user!
  const status = account.syncing
    ? T.t('account.syncing')
    : account.lastError
      ? T.t('account.lastError', { h: time(account.lastError.at, T.lang), x: T.t(accountErrorKey(account.lastError.code)) })
      : account.lastSync
        ? T.t('account.synced', { h: time(account.lastSync, T.lang) })
        : T.t('account.neverSynced')
  return (
    <div className={s.stack}>
      <div className={s.who}>
        <span className={s.photo} aria-hidden="true">
          <Avatar src={u.picture} fallback={(u.name || u.email).charAt(0).toUpperCase()} />
        </span>
        <div className={s.whoText}>
          {u.name && <b>{u.name}</b>}
          <span>{u.email}</span>
          <span className="note" role="status">
            {status}
          </span>
        </div>
      </div>
      {!account.active && <Notice>{T.t('account.expiredNote')}</Notice>}
      <div className="row-btns">
        <Button size="sm" icon="refresh" disabled={account.syncing} onClick={() => (account.active ? void account.sync() : account.signIn())}>
          {T.t(account.syncing ? 'account.syncing' : 'account.sync')}
        </Button>
        <Button size="sm" icon="enter" onClick={() => void account.signOut()}>
          {T.t('account.signOut')}
        </Button>
        {!confirming && (
          <Button size="sm" icon="x" className={s.danger} onClick={() => setConfirming(true)}>
            {T.t('account.erase')}
          </Button>
        )}
      </div>
      {confirming && (
        <div className={s.confirm} role="alert">
          <span>{T.t('account.eraseQuestion')}</span>
          <div className="row-btns">
            <Button size="sm" variant="pri" onClick={() => void account.erase().then((ok) => ok && setConfirming(false))}>
              {T.t('account.eraseConfirm')}
            </Button>
            <Button size="sm" onClick={() => setConfirming(false)} autoFocus>
              {T.t('ui.cancel')}
            </Button>
          </div>
        </div>
      )}
      <p className="note">{T.t('account.note')}</p>
    </div>
  )
}

function NoComputers({ email }: { email: string }) {
  const T = useT()
  const { open } = useWindows()
  return (
    <div className={s.stack}>
      <p>{T.t('account.emptyPcs')}</p>
      <ol className={s.steps}>
        <li>
          {T.t('account.emptyPcs1')}{' '}
          <button type="button" className="link" onClick={() => open('app')}>
            {T.t('app.howShort')}
          </button>
        </li>
        <li>{T.t('account.emptyPcs2')}</li>
        <li>{T.t('account.emptyPcs3', { x: email })}</li>
      </ol>
    </div>
  )
}

function Computer({ device: d }: { device: Device }) {
  const T = useT()
  const groups = groupInstalled(d)
  const code = deviceCode(d)
  const facts = [T.t(`account.os.${d.os}`), T.t('account.seen', { x: T.rel(d.seenAt) }), d.app ? T.t('account.appVersion', { v: d.app }) : ''].filter(Boolean)
  const pc = [d.pc?.gpu, d.pc?.vram ? T.t('account.vram', { n: d.pc.vram }) : '', d.pc?.ram ? T.t('account.ram', { n: d.pc.ram }) : ''].filter(Boolean)
  return (
    <li className={s.pc}>
      <div>
        <h3>{d.name}</h3>
        <p className="note">{facts.join(' · ')}</p>
        {pc.length > 0 && <p className="note">{pc.join(' · ')}</p>}
      </div>
      {groups.length === 0 ? (
        <p className="note">{T.t('account.noItems')}</p>
      ) : (
        <div className={s.groups} role="group" aria-label={T.t('account.installedList', { x: d.name })}>
          {groups.map(([kind, items]) => (
            <div key={kind} className={s.group}>
              <h4>
                {T.kindL(kind)} <span className={s.count}>{items.length}</span>
              </h4>
              <ul className={s.items}>
                {items.map((x) => {
                  const m = x.itemId && itemExists(x.itemId) ? itemById(x.itemId) : undefined
                  return (
                    <li key={x.key} className={x.enabled ? undefined : s.off}>
                      {m ? <Link href={itemRoute(m.id)}>{T.name(m)}</Link> : <span>{x.name}</span>}
                      {x.version && <span className={s.version}>{x.version}</span>}
                      {!x.enabled && <Tag>{T.t('mk.st.off')}</Tag>}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      {code && (
        <div className={s.pcFoot}>
          <Button size="sm" icon="plug" href={`/pack?c=${encodeURIComponent(code)}&from=pc`} aria-label={T.t('account.toSetupAria', { x: d.name })}>
            {T.t('account.toSetup')}
          </Button>
          <span className="note">{T.t('account.toSetupNote')}</span>
        </div>
      )}
    </li>
  )
}

function SetupCard({ account }: { account: AccountValue }) {
  const T = useT()
  const { setup } = useAppState()
  const shown = setup.slice(0, SETUP_SHOWN).flatMap((id) => {
    const m = itemById(id)
    return m ? [m] : []
  })
  const empty = (
    <div className={s.stack}>
      <p className="note">{T.t('account.setupEmpty')}</p>
      <div className="row-btns">
        <Button size="sm" href="/explore">
          {T.t('set.emptyExplore')}
        </Button>
      </div>
    </div>
  )
  return (
    <SyncState account={account} hasData={setup.length > 0} empty={empty} stale={T.t('account.setupStale')}>
      <div className={s.stack}>
        <p>{T.tn('account.setupCount', setup.length)}</p>
        <ul className={s.chips}>
          {shown.map((m) => (
            <li key={m.id}>
              <Link href={itemRoute(m.id)}>{T.name(m)}</Link>
            </li>
          ))}
          {setup.length > shown.length && <li className="note">{T.t('account.setupMore', { n: setup.length - shown.length })}</li>}
        </ul>
        <div className="row-btns">
          <Button size="sm" variant="pri" href="/setup">
            {T.t('account.openSetup')}
          </Button>
        </div>
      </div>
    </SyncState>
  )
}

function PacksCard({ account }: { account: AccountValue }) {
  const T = useT()
  const { setup } = useAppState()
  const list = packsComplete(setup, account.devices)
  const empty = <p className="note">{T.t('account.packsEmpty')}</p>
  // What the packs are worked out from is My setup and the computers: with either, the list (or its empty text) shows.
  return (
    <SyncState account={account} hasData={setup.length > 0 || account.devices.length > 0} empty={empty}>
      {list.length === 0 ? empty : <ul className={s.packs}>
        {list.map(({ pack, inSetup, on }) => (
          <li key={pack.id}>
            <Link href={packRoute(pack.id)}>{T.tx(pack, 'name') || pack.name}</Link>
            <span className={s.marks}>
              {inSetup && <Tag kind="official">{T.t('account.packInSetup')}</Tag>}
              {on.map((pc) => (
                <Tag key={pc.id}>{T.t('account.packOn', { x: pc.name })}</Tag>
              ))}
            </span>
          </li>
        ))}
      </ul>}
    </SyncState>
  )
}

function Settings() {
  const T = useT()
  const { open } = useWindows()
  return (
    <div className={s.stack}>
      <div className={s.setting}>
        <span>{T.t('nav.language')}</span>
        <LanguageSelector />
      </div>
      <div className={s.setting}>
        <span>{T.t('nav.pc')}</span>
        <Button size="sm" icon="chip" onClick={() => open('pc')}>
          {T.t('pc.setup')}
        </Button>
      </div>
      <div>
        <h3>{T.t('account.driveH')}</h3>
        <ul className={s.drive}>
          <li>{T.t('account.drive1')}</li>
          <li>{T.t('account.drive2')}</li>
          <li>{T.t('account.drive3')}</li>
        </ul>
      </div>
    </div>
  )
}
