'use client'
// "Prefere scripts?": a .zip with installers for Windows and Mac that show each command before running it.
// Closed when there is the app; open when the scripts are the main path. On Linux (no script) it says so.
import { useRef, useState } from 'react'
import type { Item } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { shortDate } from '@/lib/format'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { downloadFile, copy, newZip } from '@/lib/external-scripts'
import { Button } from '@/components/Button'
import { Chip, Chips } from '@/components/Chip'
import { useToast } from '@/components/Toast'
import { useHasApp } from '../app/useHasApp'
import { SystemSelector, useScriptSystem } from '../drawer/ScriptItem'
import { fileNames, prerequisites } from '../installer/common'
import { genMac } from '../installer/mac'
import { packageFiles } from '../installer/package'
import { genWin } from '../installer/windows'
import { useWindows } from '../windows/WindowsProvider'
import s from './Scripts.module.css'

function Steps({ os }: { os: 'win' | 'mac' }) {
  const T = useT()
  const fn = fileNames(T)
  const keys = os === 'win' ? (['steps.w1', 'steps.w2', 'steps.w3'] as const) : (['steps.m1', 'steps.m2', 'steps.m3'] as const)
  return (
    <ol className={s.passos}>
      {keys.map((k) => (
        <li key={k}>
          <Rich texto={T.t(k)} pecas={{ f: <b>{os === 'win' ? fn.bat : fn.cmd}</b> }} />
        </li>
      ))}
    </ol>
  )
}

export function Scripts({ lista, pulados, principal }: { lista: Item[]; pulados: Item[]; principal: boolean }) {
  const T = useT()
  const notify = useToast()
  const { abrir } = useWindows()
  const { pc, disclaimerAccepted } = useAppState()
  const hasApp = useHasApp()
  const [open, setOpen] = useState<boolean | null>(null)
  const [downloading, setDownloading] = useState(false)
  const pre = useRef<HTMLPreElement>(null)
  const system = useScriptSystem()
  // Linux has no script: the box says so and points to the manager instead of offering the Windows one.
  const linux = system === 'linux'
  const os = system === 'mac' ? 'mac' : 'win'
  const ctx = { T, marca: pc.brand, data: shortDate(T.lang) }
  const script = lista.length && !linux ? (os === 'win' ? genWin(lista, ctx) : genMac(lista, ctx)) : ''
  const download = async () => {
    if (!disclaimerAccepted) return notify(T.t('dl.termoFirst'))
    if (!lista.length) return notify(T.t('dl.nothing'))
    setDownloading(true)
    try {
      const fn = fileNames(T)
      const zip = await newZip()
      const folder = zip.folder(fn.dir)
      for (const a of packageFiles(lista, pulados, ctx)) folder.file(a.nome, a.conteudo, a.executavel ? { unixPermissions: '755' } : undefined)
      downloadFile(await zip.generateAsync({ type: 'blob', platform: 'UNIX' }), fn.zip)
      notify(T.t('dl.done', { r: fn.readme }))
    } catch {
      notify(T.t('dl.fail'))
    } finally {
      setDownloading(false)
    }
  }
  const copyScript = async () => {
    if (!disclaimerAccepted) return notify(T.t('copy.termoFirst'))
    const r = await copy(script, pre.current)
    notify(T.t(r === 'ok' ? 'copy.ok' : r === 'selecionado' ? 'copy.sel' : 'copy.fail'))
  }
  const needed = prerequisites(lista, os)
  return (
    <details className={s.caixa} open={open ?? principal} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <b>{T.t(principal ? 'set.scriptsH' : 'set.scriptsQ')}</b>
        <span className="note">{T.t('set.scriptsSub')}</span>
      </summary>
      <div className={s.corpo}>
        <div>
          <span className="lbl">{T.t('set.os')}</span>
          <SystemSelector />
        </div>
        {linux && <p className="note">{T.t(hasApp ? 'set.noLinux' : 'set.noLinuxOnly')}</p>}
        {!linux && needed.length > 0 && (
          <div>
            <span className="lbl">{T.t('set.needs')}</span>
            <Chips>
              {needed.map((n) => <Chip key={n} title={T.preInfo(n)}>{T.preL(n)}</Chip>)}
            </Chips>
          </div>
        )}
        {!linux && (
          <label className="check">
            <input type="checkbox" checked={disclaimerAccepted} onChange={(e) => changeState((x) => ({ ...x, disclaimerAccepted: e.target.checked }))} />
            <span>
              <Rich texto={T.t('set.termo')} pecas={{ link: <button type="button" className="link" onClick={() => abrir('termo')}>{T.t('set.termoLink')}</button> }} />
            </span>
          </label>
        )}
        {linux ? null : lista.length ? (
          <>
            <div className="row-btns">
              <Button variante="pri" icone="dl" disabled={!disclaimerAccepted || downloading} onClick={() => void download()}>
                {T.t('set.dl')}
              </Button>
              <Button icone="copy" disabled={!disclaimerAccepted} onClick={() => void copyScript()}>
                {T.t('set.copy')}
              </Button>
            </div>
            <Steps os={os} />
            <details className={s.previa}>
              <summary>{T.tn('set.preview', script.split('\n').length)}</summary>
              <pre ref={pre}>{script}</pre>
            </details>
          </>
        ) : (
          <p className="note">{T.t('set.allInst')}</p>
        )}
      </div>
    </details>
  )
}
