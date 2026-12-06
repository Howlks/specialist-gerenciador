'use client'
// Account menu: who signed in, last sync, computers, sign out and delete the Drive data
// (with confirmation on the page itself).
import { useState } from 'react'
import { time } from '@/lib/format'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { accountErrorKey, useAccount } from './AccountProvider'
import s from './AccountButton.module.css'

export function AccountMenu({ id, close, showComputers }: { id: string; close: () => void; showComputers: () => void }) {
  const T = useT()
  const account = useAccount()
  const [confirming, setConfirming] = useState(false)
  const u = account.user
  return (
    <div id={id} className={s.menu} role="group" aria-label={T.t('account.menuAria', { x: u?.email || '' })}>
      <div className={s.who}>
        <b>{u?.nome}</b>
        <span className="note">{u?.email}</span>
        <span className="note">{account.lastSync ? T.t('account.synced', { h: time(account.lastSync, T.lang) }) : T.t('account.neverSynced')}</span>
        {account.lastError && (
          <span className="note" role="status">
            {T.t('account.lastError', { h: time(account.lastError.at, T.lang), x: T.t(accountErrorKey(account.lastError.code)) })}
          </span>
        )}
      </div>
      <div className={s.actions}>
        <Button size="sm" icon="refresh" disabled={account.syncing} onClick={() => (account.active ? void account.sync() : account.signIn())}>
          {T.t(account.syncing ? 'account.syncing' : 'account.sync')}
        </Button>
        <Button size="sm" icon="app" onClick={showComputers}>
          {T.t('account.computers')}
        </Button>
        <Button size="sm" icon="enter" onClick={() => void account.signOut().then(close)}>
          {T.t('account.signOut')}
        </Button>
        {!confirming ? (
          <Button size="sm" icon="x" className={s.danger} onClick={() => setConfirming(true)}>
            {T.t('account.erase')}
          </Button>
        ) : (
          <div className={s.confirm} role="alert">
            <span>{T.t('account.eraseQuestion')}</span>
            <div className="row-btns">
              <Button size="sm" variant="pri" onClick={() => void account.erase().then((ok) => ok && (setConfirming(false), close()))}>
                {T.t('account.eraseConfirm')}
              </Button>
              <Button size="sm" onClick={() => setConfirming(false)} autoFocus>
                {T.t('ui.cancel')}
              </Button>
            </div>
          </div>
        )}
      </div>
      <p className="note">{T.t('account.note')}</p>
    </div>
  )
}
