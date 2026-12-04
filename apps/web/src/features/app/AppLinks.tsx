'use client'
// One click under items and packs: "Instalar" and "Remover" open the manager through the specialist-agent:// link,
// which starts the agent if it is stopped and shows the install plan or the confirmation. If the link does not open (old agent
// or not installed), the usual path appears: the manager's local address and how to install.
import { useState } from 'react'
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
  pergunta?: boolean
  /** Whole pack: the link carries combo:<id>. */
  combo?: string
  /** Items the Remover button asks to take out. Without the list, there is no Remover. */
  remover?: readonly string[]
}

type Failure = { action: 'install' | 'remove'; href: string } | null

/** Tries the specialist-agent:// link and, if the page does not lose focus, stores the usual path. */
export function useOneClick() {
  const { app } = useConfig()
  const [falha, setFailure] = useState<Failure>(null)
  const [abrindo, setOpening] = useState(false)
  async function tentar(action: 'install' | 'remove', target: readonly string[], combo?: string) {
    if (!target.length || abrindo) return
    setFailure(null)
    setOpening(true)
    const opened = await openThroughProtocol(oneClickLink(action, target, action === 'install' ? combo : undefined))
    setOpening(false)
    if (!opened) setFailure({ action, href: action === 'install' ? installLink(target, app.porta) : actionLink('remover', target, app.porta) })
  }
  return { tentar, falha, abrindo }
}

/** "Não abriu? Use o endereço local", after a click that did not open the manager. */
export function OneClickFailure({ falha }: { falha: Failure }) {
  const T = useT()
  if (!falha) return null
  return (
    <p className={s.falha} role="status">
      {T.t('uc.fail')}{' '}
      <a className="link" href={falha.href} target="_blank" rel="noopener">
        {T.t(falha.action === 'install' ? 'app.openWith' : 'uc.openRemove')}
      </a>
    </p>
  )
}

export function AppLinks({ ids, pergunta, combo, remover }: Props) {
  const T = useT()
  const { abrir } = useWindows()
  const onPhone = useOnPhone()
  const { tentar: tryAction, falha, abrindo } = useOneClick()
  const attempt = (action: 'install' | 'remove') => tryAction(action, action === 'install' ? ids : remover || [], combo)
  const howTo = (
    <button type="button" className="link" onClick={() => abrir('app')}>
      <Icon nome="terminal" />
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
      {pergunta && <span className="note">{T.t('app.haveQ')}</span>}
      {ids.length > 0 && (
        <button type="button" className="link" onClick={() => void attempt('install')} disabled={abrindo}>
          <Icon nome="app" />
          {T.t('uc.install')}
        </button>
      )}
      {remover && remover.length > 0 && (
        <button type="button" className="link" onClick={() => void attempt('remove')} disabled={abrindo}>
          <Icon nome="x" />
          {T.t('uc.remove')}
        </button>
      )}
      {howTo}
      <OneClickFailure falha={falha} />
    </div>
  )
}
