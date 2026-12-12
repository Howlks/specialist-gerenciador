'use client'
// One click under items and packs: "Instalar" and "Remover" open the manager through the specialist-agent:// link,
// which starts the agent if it is stopped and shows the install plan or the confirmation. If the link does not open (old agent
// or not installed), the usual path appears: the manager's local address and how to install.
import { useId, useState } from 'react'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { useWindows } from '../windows/WindowsProvider'
import { actionLink, installLink } from './links'
import { useOnPhone } from './useHasApp'
import { openThroughProtocol, oneClickLink } from './protocol'
import s from './AppLinks.module.css'

interface Props {
  ids: readonly string[]
  ask?: boolean
  /** Whole pack: the link carries combo:<id>. */
  combo?: string
  /** Items the Remover button asks to take out. Without the list, there is no Remover. */
  remove?: readonly string[]
  /** Curation blocked the item (security-phase-2 R13): the Instalar button is disabled, with this reason next to it. */
  blocked?: string
}

type Failure = { action: 'install' | 'remove'; href: string } | null

/** Tries the specialist-agent:// link and, if the page does not lose focus, stores the usual path. */
export function useOneClick() {
  const { app } = useConfig()
  const [failure, setFailure] = useState<Failure>(null)
  const [opening, setOpening] = useState(false)
  async function tryOpen(action: 'install' | 'remove', target: readonly string[], combo?: string) {
    if (!target.length || opening) return
    setFailure(null)
    setOpening(true)
    const opened = await openThroughProtocol(oneClickLink(action, target, action === 'install' ? combo : undefined))
    setOpening(false)
    if (!opened) setFailure({ action, href: action === 'install' ? installLink(target, app.porta) : actionLink('remove', target, app.porta) })
  }
  return { tryOpen, failure, opening }
}

/** "Não abriu? Use o endereço local", after a click that did not open the manager. */
export function OneClickFailure({ failure }: { failure: Failure }) {
  const T = useT()
  if (!failure) return null
  return (
    <p className={s.failure} role="status">
      {T.t('oneClick.fail')}{' '}
      <a className="link" href={failure.href} target="_blank" rel="noopener">
        {T.t(failure.action === 'install' ? 'app.openWith' : 'oneClick.openRemove')}
      </a>
    </p>
  )
}

export function AppLinks({ ids, ask, combo, remove, blocked }: Props) {
  const T = useT()
  const { open } = useWindows()
  const onPhone = useOnPhone()
  const reasonId = useId()
  const { tryOpen: tryAction, failure, opening } = useOneClick()
  const attempt = (action: 'install' | 'remove') => tryAction(action, action === 'install' ? ids : remove || [], combo)
  const howTo = (
    <button type="button" className="link" onClick={() => open('app')}>
      <Icon name="terminal" />
      {T.t('app.howShort')}
    </button>
  )
  // On a phone the manager's local address does not exist: no Install or Remove, only the notice and "Como instalar".
  if (onPhone)
    return (
      <div className={s.links}>
        <span className="note">{T.t('app.mobile')}</span>
        {howTo}
      </div>
    )
  return (
    <div className={s.links}>
      {ask && <span className="note">{T.t('app.haveQ')}</span>}
      {ids.length > 0 && (
        <button type="button" className="link" onClick={() => void attempt('install')} disabled={opening || !!blocked} aria-describedby={blocked ? reasonId : undefined}>
          <Icon name="app" />
          {T.t('oneClick.install')}
        </button>
      )}
      {ids.length > 0 && blocked && (
        <span className="note" id={reasonId} data-blocked="">
          {blocked}
        </span>
      )}
      {remove && remove.length > 0 && (
        <button type="button" className="link" onClick={() => void attempt('remove')} disabled={opening}>
          <Icon name="x" />
          {T.t('oneClick.remove')}
        </button>
      )}
      {howTo}
      <OneClickFailure failure={failure} />
    </div>
  )
}
