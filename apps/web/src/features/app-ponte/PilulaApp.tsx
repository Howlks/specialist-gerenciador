'use client'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useJanelas } from '../janelas/JanelasProvider'
import { usePonte } from './PonteProvider'
import s from './PilulaApp.module.css'

export function PilulaApp({ className }: { className?: string }) {
  const T = useT()
  const ponte = usePonte()
  const { abrir } = useJanelas()
  if (!ponte.on) return null
  return (
    <button type="button" className={[s.pilula, className].filter(Boolean).join(' ')} onClick={() => abrir('app')} aria-label={T.t('app.pillAria', { v: ponte.info?.versao || '' })}>
      <i className={s.ponto} aria-hidden="true" />
      <span className={s.longo}>{T.t('app.pill')}</span>
      <span className={s.curto} aria-hidden="true">App</span>
    </button>
  )
}
