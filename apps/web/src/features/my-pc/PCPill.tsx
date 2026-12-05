'use client'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useWindows } from '../windows/WindowsProvider'
import { pcIsKnown, shortPc } from './pc'
import { usePC } from './usePC'
import s from './PCPill.module.css'

export function PCPill({ className }: { className?: string }) {
  const T = useT()
  const pc = usePC()
  const { open } = useWindows()
  const known = pcIsKnown(pc)
  // The name is the text on the pill (the PC, or "Configurar meu PC"), so a voice command that says it reaches it; with
  // a PC, screen readers also hear what the button is for.
  return (
    <button type="button" className={[s.pill, className].filter(Boolean).join(' ')} onClick={() => open('pc')}>
      <span className={[s.dot, known && s.ok].filter(Boolean).join(' ')} />
      <span className={s.text}>{shortPc(pc, T)}</span>
      {known && <span className="sr">{T.t('pc.pillSr')}</span>}
    </button>
  )
}
