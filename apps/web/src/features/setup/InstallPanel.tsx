'use client'
// "Instalar" panel of My setup: the app (or "Já tem o app?"), the weight on Claude, the warnings and the scripts.
import type { Item } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { Notice } from '@/components/Notice'
import { AdvancedSetupNotice } from '../advanced/AdvancedNotice'
import { AppCard } from '../app/AppCard'
import { useHasApp, useOnPhone } from '../app/useHasApp'
import { useScriptSystem } from '../drawer/ScriptItem'
import { useVerdict } from '../my-pc/usePC'
import { withRisk } from '../security/security'
import { contextInfo } from './resolve'
import { Scripts } from './Scripts'
import s from './MySetup.module.css'

function Notices({ todos, aInstalar }: { todos: Item[]; aInstalar: Item[] }) {
  const T = useT()
  const verdictOf = useVerdict()
  // The same system as the scripts box: on Linux, the items without a Linux version are the ones skipped.
  const os = useScriptSystem()
  const names = (l: Item[]) => l.map((m) => T.nome(m)).join(', ')
  const risk = withRisk(todos)
  const bad = aInstalar.filter((m) => verdictOf(m).k === 'no')
  const slow = aInstalar.filter((m) => verdictOf(m).k === 'slow')
  const skipped = aInstalar.filter((m) => !m.os[os])
  const large = aInstalar.filter((m) => m.models && m.os[os])
  return (
    <>
      <AdvancedSetupNotice itens={aInstalar} />
      {risk.length > 0 && <Notice tipo="no">{T.t('seg.setRisk', { x: names(risk) })}</Notice>}
      {bad.length > 0 && <Notice tipo="no">{T.t('set.wBad', { x: names(bad) })}</Notice>}
      {slow.length > 0 && <Notice>{T.t('set.wSlow', { x: names(slow) })}</Notice>}
      {skipped.length > 0 && <Notice>{T.t('set.wSkip', { os: T.osN(os), x: names(skipped) })}</Notice>}
      {large.length > 0 && <Notice>{T.t('set.wBig', { x: names(large) })}</Notice>}
    </>
  )
}

function ClaudeWeight({ lista }: { lista: Item[] }) {
  const T = useT()
  const c = contextInfo(lista, T)
  return (
    <div>
      <span className="lbl">{T.t('set.ctxL')}</span>
      <div className={s.medidor}>
        <i className={s[c.k]} style={{ width: `${c.pct}%` }} />
      </div>
      <div className={s.medidorLegenda}>
        <b>{c.rotulo}</b>
        <span className="note">{T.t('set.ctxEst')}</span>
      </div>
      <p className="note">
        <Rich texto={T.t('set.ctxNote')} />
      </p>
    </div>
  )
}

interface Props {
  todos: Item[]
  aInstalar: Item[]
  instalados: Item[]
}

/** With an empty setup, the panel shows only the app (or "Já tem o app?"). */
export function EmptyPanel() {
  const T = useT()
  return (
    <aside className={s.painel}>
      <h2>{T.t('set.appH')}</h2>
      <AppCard ids={[]} />
    </aside>
  )
}

export function InstallPanel({ todos, aInstalar, instalados }: Props) {
  const T = useT()
  const { incl } = useAppState()
  const hasApp = useHasApp()
  // on a phone the manager card only has the note, so the scripts are the way to install
  const onPhone = useOnPhone()
  const forClaude = todos.filter((m) => !m.env.includes('app'))
  return (
    <aside className={s.painel}>
      <h2>{T.t('set.appH')}</h2>
      <AppCard ids={aInstalar.map((m) => m.id)} />
      {forClaude.length > 0 && <ClaudeWeight lista={todos} />}
      <Notices todos={todos} aInstalar={aInstalar} />
      {instalados.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={incl} onChange={(e) => changeState((x) => ({ ...x, incl: e.target.checked }))} />
          <span>{T.tn('set.incl', instalados.length)}</span>
        </label>
      )}
      <Scripts lista={aInstalar} pulados={incl ? [] : instalados} principal={!hasApp || onPhone} />
    </aside>
  )
}
