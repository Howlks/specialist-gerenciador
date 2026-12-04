import { useEffect, useState } from 'react'
import { CONNECTION_EVENT } from '../../api/http'
import { useI18n } from '../../state/context'
import s from './Layout.module.css'

/** Banner at the top when the connection to the agent drops (it restarted, updated or was stopped). */
export function AgentConnection() {
  const { t } = useI18n()
  const [dropped, setDropped] = useState(false)
  useEffect(() => {
    const fn = (e: Event) => setDropped(!!(e as CustomEvent<boolean>).detail)
    window.addEventListener(CONNECTION_EVENT, fn)
    return () => window.removeEventListener(CONNECTION_EVENT, fn)
  }, [])
  if (!dropped) return null
  return (
    <div className={s.connection} role="status">
      {t('conn.lost')}
    </div>
  )
}
