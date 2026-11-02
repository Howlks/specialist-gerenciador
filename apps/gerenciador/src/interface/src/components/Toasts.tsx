import { useUi } from '../state/context'
import s from './Toasts.module.css'

/** Avisos rápidos no canto, lidos pelo leitor de tela. */
export function Toasts() {
  const toasts = useUi((st) => st.toasts)
  return (
    <div className={s.toasts} role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={s.toast}>
          {t.text}
        </div>
      ))}
    </div>
  )
}
