'use client'
// "Peça para a sua IA": the command that turns on the specialist (the MCP connector) in Claude Code and requests
// ready to copy, each one answered by a connector tool. Only with version 3 of the CLI on npm, like the terminal section.
import { useRef, type ReactNode } from 'react'
import { useConfig } from '@/lib/config-context'
import { copy } from '@/lib/external-scripts'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { Section } from '@/components/Section'
import { useToast } from '@/components/Toast'
import { commandSystem } from '../app/useHasApp'
import { winMcp } from '../installer/common'
import { browserSystem } from '../my-pc/detection'
import s from './AskYourAi.module.css'

/** The same command the CLI help prints (`specialist-agent help mcp`). */
export const CONNECT_COMMAND = 'claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp'

/** Request and what the specialist does with it (search_catalog, check_pc, install_plan, get_item, find_skills, activate_profile). */
const REQUESTS: readonly (readonly [Key, Key])[] = [
  ['ask.r1', 'ask.r1D'],
  ['ask.r2', 'ask.r2D'],
  ['ask.r3', 'ask.r3D'],
  ['ask.r4', 'ask.r4D'],
  ['ask.r5', 'ask.r5D'],
  ['ask.r6', 'ask.r6D'],
]

function CopyLine({ text, okKey, label, className, children }: { text: string; okKey: Key; label: string; className: string; children?: ReactNode }) {
  const T = useT()
  const notify = useToast()
  const field = useRef<HTMLParagraphElement>(null)
  const run = async () => {
    const r = await copy(text, field.current)
    notify(T.t(r === 'ok' ? okKey : 'ask.copyManual'))
  }
  return (
    <>
      <p ref={field} className={className}>
        {text}
      </p>
      {children}
      <Button tamanho="sm" icone="copy" aria-label={label} onClick={() => void run()}>
        {T.t('app.copy')}
      </Button>
    </>
  )
}

export function AskYourAi() {
  const T = useT()
  const { npm } = useConfig()
  const { pc } = useAppState()
  const browser = useMounted() ? browserSystem() : ''
  if (!npm.versao) return null
  const command = commandSystem(pc.os, browser) === 'win' ? winMcp(CONNECT_COMMAND) : CONNECT_COMMAND
  return (
    <Section id="askYourAi" titulo={T.t('ask.h')} sub={T.t('ask.sub')}>
      <div className={s.connect}>
        <span className="lbl">{T.t('ask.connect')}</span>
        <div className={s.commandRow}>
          <CopyLine text={command} okKey="app.copied" label={T.t('ask.copyCmd')} className={s.command} />
        </div>
        <p className="note">{T.t('ask.connectNote')}</p>
      </div>
      <ul className={s.requests}>
        {REQUESTS.map(([request, what]) => (
          <li key={request}>
            <CopyLine text={T.t(request)} okKey="ask.copied" label={T.t('ask.copyReq', { x: T.t(request) })} className={s.request}>
              <span className="note">{T.t(what)}</span>
            </CopyLine>
          </li>
        ))}
      </ul>
    </Section>
  )
}
