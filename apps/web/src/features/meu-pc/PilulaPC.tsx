'use client'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useJanelas } from '../janelas/JanelasProvider'
import { pcConhecido, pcCurto } from './pc'
import { usePC } from './usePC'
import s from './PilulaPC.module.css'

export function PilulaPC({ className }: { className?: string }) {
  const T = useT()
  const pc = usePC()
  const { abrir } = useJanelas()
  return (
    <button type="button" className={[s.pilula, className].filter(Boolean).join(' ')} onClick={() => abrir('pc')} aria-label={T.t('pc.aria')}>
      <span className={[s.ponto, pcConhecido(pc) && s.ok].filter(Boolean).join(' ')} />
      <span>{pcCurto(pc, T)}</span>
    </button>
  )
}
