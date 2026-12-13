'use client'
// "Instalar" panel of My setup: the app (or "Já tem o app?"), the weight on Claude, the warnings and the scripts.
import type { Item } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { Notice } from '@/components/Notice'
import { AdvancedSetupNotice } from '../advanced/AdvancedNotice'
import { AppCard } from '../app/AppCard'
import { InstallWithAI } from '../app/InstallWithAI'
import { useHasApp, useOnPhone } from '../app/useHasApp'
import { useScriptSystem } from '../drawer/ScriptItem'
import { useVerdict } from '../my-pc/usePC'
import { withRisk } from '../security/security'
import { contextInfo } from './resolve'
import { Scripts } from './Scripts'
import s from './MySetup.module.css'

function Notices({ todos, toInstall }: { todos: Item[]; toInstall: Item[] }) {
  const T = useT()
  const verdictOf = useVerdict()
  // The same system as the scripts box: on Linux, the items without a Linux version are the ones skipped.
  const os = useScriptSystem()
  const names = (l: Item[]) => l.map((m) => T.name(m)).join(', ')
  const risk = withRisk(todos)
  const bad = toInstall.filter((m) => verdictOf(m).k === 'no')
  const slow = toInstall.filter((m) => verdictOf(m).k === 'slow')
  const skipped = toInstall.filter((m) => !m.os[os])
  const large = toInstall.filter((m) => m.models && m.os[os])
  return (
    <>
      <AdvancedSetupNotice items={toInstall} />
      {risk.length > 0 && <Notice kind="no">{T.t('security.setRisk', { x: names(risk) })}</Notice>}
      {bad.length > 0 && <Notice kind="no">{T.t('set.wBad', { x: names(bad) })}</Notice>}
      {slow.length > 0 && <Notice>{T.t('set.wSlow', { x: names(slow) })}</Notice>}
      {skipped.length > 0 && <Notice>{T.t('set.wSkip', { os: T.osN(os), x: names(skipped) })}</Notice>}
      {large.length > 0 && <Notice>{T.t('set.wBig', { x: names(large) })}</Notice>}
    </>
  )
}

function ClaudeWeight({ list }: { list: Item[] }) {
  const T = useT()
  const c = contextInfo(list, T)
  return (
    <div>
      <span className="lbl">{T.t('set.ctxL')}</span>
      <div className={s.meter}>
        <i className={s[c.k]} style={{ width: `${c.pct}%` }} />
      </div>
      <div className={s.meterLegend}>
        <b>{c.label}</b>
        <span className="note">{T.t('set.ctxEst')}</span>
      </div>
      <p className="note">
        <Rich text={T.t('set.ctxNote')} />
      </p>
    </div>
  )
}

interface Props {
  todos: Item[]
  toInstall: Item[]
  installed: Item[]
}

/** With an empty setup, the panel shows only the app (or "Já tem o app?"). */
export function EmptyPanel() {
  const T = useT()
  return (
    <aside className={s.panel}>
      <h2>{T.t('set.appH')}</h2>
      <AppCard ids={[]} />
    </aside>
  )
}

export function InstallPanel({ todos, toInstall, installed }: Props) {
  const T = useT()
  const { incl } = useAppState()
  const hasApp = useHasApp()
  // on a phone the manager card only has the note, so the scripts are the way to install
  const onPhone = useOnPhone()
  const forClaude = todos.filter((m) => !m.env.includes('app'))
  return (
    <aside className={s.panel}>
      <h2>{T.t('set.appH')}</h2>
      {/* The path per AI, item by item; the manager card is the manager row (site/install-with-ai.md R3, R5). */}
      {toInstall.length > 0 ? <InstallWithAI items={toInstall} manager={<AppCard ids={toInstall.map((m) => m.id)} />} /> : <AppCard ids={[]} />}
      {forClaude.length > 0 && <ClaudeWeight list={todos} />}
      <Notices todos={todos} toInstall={toInstall} />
      {installed.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={incl} onChange={(e) => changeState((x) => ({ ...x, incl: e.target.checked }))} />
          <span>{T.tn('set.incl', installed.length)}</span>
        </label>
      )}
      <Scripts list={toInstall} skipped={incl ? [] : installed} primary={!hasApp || onPhone} />
    </aside>
  )
}
