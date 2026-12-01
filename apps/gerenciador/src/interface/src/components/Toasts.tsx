import { useUi } from '../state/context'
import s from './Toasts.module.css'

/** Quick toasts in the corner, read by the screen reader. */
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
