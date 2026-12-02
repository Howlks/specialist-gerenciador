'use client'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useWindows } from '../windows/WindowsProvider'
import { pcIsKnown, shortPc } from './pc'
import { usePC } from './usePC'
import s from './PCPill.module.css'

export function PCPill({ className }: { className?: string }) {
  const T = useT()
  const pc = usePC()
  const { abrir } = useWindows()
  return (
    <button type="button" className={[s.pilula, className].filter(Boolean).join(' ')} onClick={() => abrir('pc')} aria-label={T.t('pc.aria')}>
      <span className={[s.ponto, pcIsKnown(pc) && s.ok].filter(Boolean).join(' ')} />
      <span>{shortPc(pc, T)}</span>
    </button>
  )
}
