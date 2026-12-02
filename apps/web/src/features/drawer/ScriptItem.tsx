'use client'
// The install script lines for this item, on Windows or on Mac.
import type { Item } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { ascii, shortDate } from '@/lib/format'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Segmented } from '@/components/Segmented'
import { macLines } from '../installer/mac'
import { winLines } from '../installer/windows'
import s from './ItemDrawer.module.css'

export function SystemSelector() {
  const T = useT()
  const { os: saved } = useAppState()
  return (
    <Segmented
      rotulo={T.t('set.os')}
      valor={saved === 'mac' ? 'mac' : 'win'}
      opcoes={[
        { valor: 'win', rotulo: 'Windows' },
        { valor: 'mac', rotulo: 'Mac' },
      ]}
      aoMudar={(os) => changeState((e) => ({ ...e, os }))}
    />
  )
}

export function ScriptItem({ item }: { item: Item }) {
  const T = useT()
  const { os: saved, pc } = useAppState()
  const ctx = { T, marca: pc.brand, data: shortDate(T.lang) }
  const lines = saved === 'mac' ? macLines(item, ctx) : winLines(item, ctx)
  return (
    <div>
      <div className={s.codigoCab}>
        <h3 className="h4">{T.t('dr.script')}</h3>
        <SystemSelector />
      </div>
      <pre>{ascii(lines.join('\n'))}</pre>
      <p className="note" style={{ marginTop: 6 }}>
        {T.t('dr.scriptNote')}
      </p>
    </div>
  )
}
