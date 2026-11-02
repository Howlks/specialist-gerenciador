'use client'
// Marcas de um item: "No setup", "Instalado" (com o estado que o app informa) e "Instalado no <PC>" da conta.
import type { ReactNode } from 'react'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import type { Tradutor } from '@/lib/i18n/traduzir'
import { Icone } from '@/components/Icone'
import { useConta } from '../conta/ContaProvider'
import { useInstalados, type InfoInstalado } from './useInstalados'
import s from './MarcasItem.module.css'

const ESTADO: Record<string, 'mk.st.ok' | 'mk.st.upd' | 'mk.st.dead' | 'mk.st.stale'> = { atualizado: 'mk.st.ok', atualizar: 'mk.st.upd', descontinuado: 'mk.st.dead', parado: 'mk.st.stale' }
const CLASSE: Record<string, string> = { atualizar: s.upd, descontinuado: s.dead, parado: s.upd }

export function rotuloInstalado(i: InfoInstalado, T: Tradutor): string {
  if (i.src !== 'app') return T.t('mk.inst')
  const k = i.on === false ? 'mk.st.off' : ESTADO[i.st || '']
  return T.t('mk.inst') + (k ? ' · ' + T.t(k) : '')
}

const dica = (i: InfoInstalado, T: Tradutor) => (i.src === 'app' ? T.t('mk.fromApp') + (i.v ? ' · ' + T.t('mk.ver', { v: i.v }) : '') : T.t('mk.manual'))

export function MarcaInstalado({ info }: { info: InfoInstalado }) {
  const T = useT()
  const extra = info.src === 'app' ? (info.on === false ? s.off : CLASSE[info.st || ''] || '') : ''
  return (
    <span className={[s.mk, s.inst, extra].filter(Boolean).join(' ')} title={dica(info, T)}>
      <Icone nome="check" />
      {rotuloInstalado(info, T)}
    </span>
  )
}

export function MarcasItem({ id, depois, semSetup }: { id: string; depois?: ReactNode; semSetup?: boolean }) {
  const T = useT()
  const { setup } = useEstado()
  const info = useInstalados()(id)
  const pcs = useConta().computadoresCom(id)
  const noSetup = !semSetup && setup.includes(id)
  if (!noSetup && !info && !pcs.length && !depois) return null
  return (
    <div className={s.marcas}>
      {noSetup && (
        <span className={`${s.mk} ${s.sel}`}>
          <Icone nome="plug" />
          {T.t('mk.sel')}
        </span>
      )}
      {info && <MarcaInstalado info={info} />}
      {pcs.length > 0 && (
        <span className={`${s.mk} ${s.pc}`} title={pcs.join(', ')}>
          <Icone nome="app" />
          {pcs.length === 1 ? T.t('conta.instaladoEm', { x: pcs[0] }) : T.t('conta.instaladoEmN', { n: pcs.length })}
        </span>
      )}
      {depois}
    </div>
  )
}

export function NotaMarcas({ children }: { children: ReactNode }) {
  return <span className={s.nota}>{children}</span>
}
