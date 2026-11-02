import type { Job } from '../../../../shared/types'
import { Button, linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Activity.module.css'

/** "Sua vez": comandos para rodar no terminal, páginas para abrir e avisos. */
export function ManualSteps({ job: j }: { job: Job }) {
  const { t, tx } = useI18n()
  const a = useActions()
  const byId = useUi((st) => st.byId)
  const manuals = j.steps.filter((st) => (st.k === 'copy' || st.k === 'open' || st.k === 'note') && st.state === 'manual')
  if (!manuals.length) return null
  const toMark = j.kind === 'install' ? Object.entries(j.results || {}).filter(([id, r]) => r === 'manual' && byId[id]) : []
  return (
    <div className={s.body}>
      <div className={s.manual}>
        <b>{t('j.yourTurn')}</b>
        {manuals.map((st, i) =>
          st.k === 'copy' ? (
            <div key={i}>
              <div>{t('j.terminal')}</div>
              <div className={s.cmd}>
                <code>{st.cmd}</code>
                <Button small icon="copy" onClick={() => void a.copy(st.cmd || '')}>
                  {t('a.copy')}
                </Button>
              </div>
            </div>
          ) : st.k === 'open' ? (
            <div key={i} className={s.cmd}>
              <code>{st.url}</code>
              <ExternalLink href={st.url || ''} className={linkButtonClass()}>
                <Icon name="ext" />
                {t('a.openPage')}
              </ExternalLink>
            </div>
          ) : (
            <div key={i}>{st.text}</div>
          ),
        )}
        {toMark.map(([id]) => (
          <div key={id}>
            <Button small icon="check" onClick={() => void a.mark(id)}>
              {t('j.markDone', tx(byId[id], 'name'))}
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}
