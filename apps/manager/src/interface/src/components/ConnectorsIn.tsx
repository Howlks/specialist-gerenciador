// The connectors a copy brings in, from Git or from Drive, each with what it runs: the person reads it before saying yes.
// It comes from outside: always plain text.
import type { ConnectorIn } from '../../../shared/types'
import { useI18n } from '../state/context'
import s from './ConnectorsIn.module.css'

export function ConnectorsIn({ list }: { list: readonly ConnectorIn[] }) {
  const { t } = useI18n()
  if (!list.length) return null
  return (
    <section className={s.connectors}>
      <h3>{t('gb.connectors')}</h3>
      <ul>
        {list.map((c) => (
          <li key={`${c.ai}:${c.id}:${c.name ?? ''}`}>
            <code>{c.id}</code>
            {c.name !== undefined && <strong>{t('gb.inAi', c.name)}</strong>}
            <code className={s.runs}>{c.runs}</code>
            {c.fill.length > 0 && <strong>{t('bk.fill', c.fill.join(', '))}</strong>}
          </li>
        ))}
      </ul>
    </section>
  )
}
