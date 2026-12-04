'use client'
// Marks of an item: "No setup", "Instalado" (with the state the app reports) and "Instalado no <PC>" from the account.
import type { ReactNode } from 'react'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Translator } from '@/lib/i18n/translate'
import { Icon } from '@/components/Icon'
import { useAccount } from '../account/AccountProvider'
import { useInstalled, type InstalledInfo } from './useInstalled'
import s from './ItemMarks.module.css'

const STATUS_LABEL: Record<string, 'mk.st.ok' | 'mk.st.upd' | 'mk.st.dead' | 'mk.st.stale'> = { atualizado: 'mk.st.ok', atualizar: 'mk.st.upd', descontinuado: 'mk.st.dead', parado: 'mk.st.stale' }
const CLASS_BY_STATUS: Record<string, string> = { atualizar: s.upd, descontinuado: s.dead, parado: s.upd }

function installedLabel(i: InstalledInfo, T: Translator): string {
  if (i.src !== 'app') return T.t('mk.inst')
  const k = i.on === false ? 'mk.st.off' : STATUS_LABEL[i.st || '']
  return T.t('mk.inst') + (k ? ' · ' + T.t(k) : '')
}

const tip = (i: InstalledInfo, T: Translator) => (i.src === 'app' ? T.t('mk.fromApp') + (i.v ? ' · ' + T.t('mk.ver', { v: i.v }) : '') : T.t('mk.manual'))

function InstalledMark({ info }: { info: InstalledInfo }) {
  const T = useT()
  const extra = info.src === 'app' ? (info.on === false ? s.off : CLASS_BY_STATUS[info.st || ''] || '') : ''
  return (
    <span className={[s.mk, s.inst, extra].filter(Boolean).join(' ')} title={tip(info, T)}>
      <Icon nome="check" />
      {installedLabel(info, T)}
    </span>
  )
}

export function ItemMarks({ id, depois, semSetup }: { id: string; depois?: ReactNode; semSetup?: boolean }) {
  const T = useT()
  const { setup } = useAppState()
  const info = useInstalled()(id)
  const pcs = useAccount().computersWith(id)
  const inSetup = !semSetup && setup.includes(id)
  if (!inSetup && !info && !pcs.length && !depois) return null
  return (
    <div className={s.marcas}>
      {inSetup && (
        <span className={`${s.mk} ${s.sel}`}>
          <Icon nome="plug" />
          {T.t('mk.sel')}
        </span>
      )}
      {info && <InstalledMark info={info} />}
      {pcs.length > 0 && (
        <span className={`${s.mk} ${s.pc}`} title={pcs.join(', ')}>
          <Icon nome="app" />
          {pcs.length === 1 ? T.t('account.installedOn', { x: pcs[0] }) : T.t('account.installedOnCount', { n: pcs.length })}
        </span>
      )}
      {depois}
    </div>
  )
}

export function MarksNote({ children }: { children: ReactNode }) {
  return <span className={s.nota}>{children}</span>
}
