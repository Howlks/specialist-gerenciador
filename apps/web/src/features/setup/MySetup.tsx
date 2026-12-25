'use client'
// My setup: what the user plugged in, with the dependencies, and the panel to install.
import { useState } from 'react'
import Link from '@/components/SiteLink'
import { setupCode } from '@/lib/codes'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { Empty } from '@/components/Empty'
import { useInstalled } from '../installed/useInstalled'
import { useAccount } from '../account/AccountProvider'
import { installedCatalogIds } from '../account/account-page'
import { Share } from './Share'
import { SetupGroups } from './SetupGroups'
import { InstallPanel, EmptyPanel } from './InstallPanel'
import { setupItems, forInstall, resolveSetup } from './resolve'
import { useSetupActions } from './useSetup'
import s from './MySetup.module.css'

function EmptySetup({ undo }: { undo: (() => void) | null }) {
  const T = useT()
  // What the account's computers already have, to bring into My setup from the account page (R19).
  const onPcs = installedCatalogIds(useAccount().devices).length
  return (
    <div className={s.setup}>
      <div className={s.main}>
        <Empty title={T.t('set.emptyH')} primary>
          <p>{T.t('set.emptySub')}</p>
          <div className="row-btns">
            <Button variant="pri" href="/explore">{T.t('set.emptyExplore')}</Button>
            <Button href="/packs">{T.t('set.emptyPacks')}</Button>
          </div>
          {onPcs > 0 && (
            <p>
              <Link href="/account" className="link">
                {T.tn('account.onYourPcs', onPcs)}
              </Link>
            </p>
          )}
          {undo && (
            <p className="note">
              {T.t('set.clearedUndo')}{' '}
              <button type="button" className="link" onClick={undo} autoFocus>
                {T.t('set.undo')}
              </button>
            </p>
          )}
        </Empty>
      </div>
      <EmptyPanel />
    </div>
  )
}

export function MySetup() {
  const T = useT()
  const notify = useToast()
  const { setup, incl } = useAppState()
  const installed = useInstalled()
  const { replaceAll } = useSetupActions()
  const [before, setBefore] = useState<string[] | null>(null)
  const [sharing, setSharing] = useState(false)
  if (!setup.length) {
    const undo = before?.length ? () => (replaceAll(before), setBefore(null), notify(T.t('set.restored'))) : null
    return <EmptySetup undo={undo} />
  }
  const { reason } = resolveSetup(setup)
  const all = setupItems(setup)
  const installedItems = all.filter((m) => installed(m.id))
  const toInstall = forInstall(all, (id) => !!installed(id), incl)
  const clear = () => {
    setBefore(setup)
    setSharing(false)
    replaceAll([])
    notify(T.t('set.cleared'))
  }
  return (
    <div className={s.setup}>
      <div className={s.main}>
        <div className={s.cab}>
          <div>
            <h1>{T.t('set.h')}</h1>
            <p className="note">
              {T.tn('set.count', all.length)} {T.t('set.depsNote')}
              {installedItems.length > 0 && ' ' + T.tn('set.instCount', installedItems.length)}
            </p>
          </div>
          <div className="row-btns">
            <Button size="sm" icon="share" onClick={() => setSharing(true)}>
              {T.t('set.share')}
            </Button>
            <Button size="sm" onClick={clear}>
              {T.t('set.clear')}
            </Button>
          </div>
        </div>
        {sharing && <Share code={setupCode(setup)} />}
        <SetupGroups list={all} reason={reason} />
      </div>
      <InstallPanel todos={all} toInstall={toInstall} installed={installedItems} />
    </div>
  )
}
