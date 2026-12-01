'use client'
// One click under items and packs: "Instalar" and "Remover" open the manager through the specialist-agent:// link,
// which starts the agent if it is stopped and shows the install plan or the confirmation. If the link does not open (old agent
// or not installed), the usual path appears: the manager's local address and how to install.
import { useState } from 'react'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Icone } from '@/components/Icone'
import { useJanelas } from '../janelas/JanelasProvider'
import { linkAcao, linkInstalar } from './links'
import { abrirPeloProtocolo, linkUmClique } from './protocolo'
import s from './LinksApp.module.css'

interface Props {
  ids: readonly string[]
  pergunta?: boolean
  /** Whole pack: the link carries combo:<id>. */
  combo?: string
  /** Items the Remover button asks to take out. Without the list, there is no Remover. */
  remover?: readonly string[]
}

type Falha = { acao: 'instalar' | 'remover'; href: string } | null

/** Tries the specialist-agent:// link and, if the page does not lose focus, stores the usual path. */
export function useUmClique() {
  const { app } = useConfig()
  const [falha, setFalha] = useState<Falha>(null)
  const [abrindo, setAbrindo] = useState(false)
  async function tentar(acao: 'instalar' | 'remover', alvo: readonly string[], combo?: string) {
    if (!alvo.length || abrindo) return
    setFalha(null)
    setAbrindo(true)
    const abriu = await abrirPeloProtocolo(linkUmClique(acao, alvo, acao === 'instalar' ? combo : undefined))
    setAbrindo(false)
    if (!abriu) setFalha({ acao, href: acao === 'instalar' ? linkInstalar(alvo, app.porta) : linkAcao('remover', alvo, app.porta) })
  }
  return { tentar, falha, abrindo }
}

/** "Não abriu? Use o endereço local", after a click that did not open the manager. */
export function FalhaUmClique({ falha }: { falha: Falha }) {
  const T = useT()
  if (!falha) return null
  return (
    <p className={s.falha} role="status">
      {T.t('uc.fail')}{' '}
      <a className="link" href={falha.href} target="_blank" rel="noopener">
        {T.t(falha.acao === 'instalar' ? 'app.openWith' : 'uc.openRemove')}
      </a>
    </p>
  )
}

export function LinksApp({ ids, pergunta, combo, remover }: Props) {
  const T = useT()
  const { abrir } = useJanelas()
  const { tentar: tentarAcao, falha, abrindo } = useUmClique()
  const tentar = (acao: 'instalar' | 'remover') => tentarAcao(acao, acao === 'instalar' ? ids : remover || [], combo)
  return (
    <div className={s.links}>
      {pergunta && <span className="note">{T.t('app.haveQ')}</span>}
      {ids.length > 0 && (
        <button type="button" className="link" onClick={() => void tentar('instalar')} disabled={abrindo}>
          <Icone nome="app" />
          {T.t('uc.install')}
        </button>
      )}
      {remover && remover.length > 0 && (
        <button type="button" className="link" onClick={() => void tentar('remover')} disabled={abrindo}>
          <Icone nome="x" />
          {T.t('uc.remove')}
        </button>
      )}
      <button type="button" className="link" onClick={() => abrir('app')}>
        <Icone nome="terminal" />
        {T.t('app.howShort')}
      </button>
      <FalhaUmClique falha={falha} />
    </div>
  )
}
