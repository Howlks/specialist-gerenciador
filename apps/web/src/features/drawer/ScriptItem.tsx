'use client'
// The install script lines for this item, on Windows or on Mac. There is no Linux script: on Linux the box says so.
import type { Item } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { ascii, shortDate } from '@/lib/format'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Segmented } from '@/components/Segmented'
import { useHasApp } from '../app/useHasApp'
import { macLines } from '../installer/mac'
import { winLines } from '../installer/windows'
import s from './ItemDrawer.module.css'

export type ScriptSystem = 'win' | 'mac' | 'linux'

/**
 * System of the scripts: Windows or Mac when one is saved (picked by hand, or taken from My PC on the first visit).
 * Without one, a PC on Linux (detected or set in My PC) gives 'linux', which has no script; anything else gives Windows.
 */
export function scriptSystem(saved: string, pcOs: string): ScriptSystem {
  if (saved === 'win' || saved === 'mac') return saved
  return pcOs === 'linux' ? 'linux' : 'win'
}

export function useScriptSystem(): ScriptSystem {
  const { os: saved, pc } = useAppState()
  return scriptSystem(saved, pc.os)
}

export function SystemSelector() {
  const T = useT()
  const os = useScriptSystem()
  return (
    <Segmented<ScriptSystem>
      rotulo={T.t('set.os')}
      valor={os}
      opcoes={[
        { valor: 'win', rotulo: 'Windows' },
        { valor: 'mac', rotulo: 'Mac' },
      ]}
      aoMudar={(o) => o !== 'linux' && changeState((e) => ({ ...e, os: o }))}
    />
  )
}

export function ScriptItem({ item }: { item: Item }) {
  const T = useT()
  const { pc } = useAppState()
  const hasApp = useHasApp()
  const os = useScriptSystem()
  const ctx = { T, marca: pc.brand, data: shortDate(T.lang) }
  return (
    <div>
      <div className={s.codigoCab}>
        <h3 className="h4">{T.t('dr.script')}</h3>
        <SystemSelector />
      </div>
      {os === 'linux' ? (
        <p className="note">{T.t(hasApp ? 'set.noLinuxApp' : 'set.noLinuxOnly')}</p>
      ) : (
        <>
          <pre>{ascii((os === 'mac' ? macLines(item, ctx) : winLines(item, ctx)).join('\n'))}</pre>
          <p className="note" style={{ marginTop: 6 }}>
            {T.t('dr.scriptNote')}
          </p>
        </>
      )}
    </div>
  )
}
