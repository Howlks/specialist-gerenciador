'use client'
// Specialist Agent card: the install command and, for those who already installed it, the link that opens the manager
// (with the install plan for these items). With no published package, shows only the terminal path (never "em breve").
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { InstallCommand } from './InstallCommand'
import { useOnPhone } from './useHasApp'
import { OneClickFailure, useOneClick } from './AppLinks'
import { managerAddress, installLink, setupLink, hasAgent } from './links'
import s from './AppCard.module.css'

/** "Já tem o Specialist Agent?": opens the manager in a new tab (it shows the install plan and asks for confirmation). */
function OpenManager({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const { app } = useConfig()
  const { tryOpen, failure, opening } = useOneClick()
  const href = ids.length ? (ids.length > 30 ? setupLink(ids, app.porta) : installLink(ids, app.porta)) : managerAddress(app.porta)
  return (
    <div className={s.have}>
      <span className="lbl">{T.t('app.haveQ')}</span>
      <div className="row-btns">
        {ids.length > 0 && (
          <Button size="sm" variant="pri" icon="app" onClick={() => void tryOpen('install', ids)} disabled={opening}>
            {T.t('oneClick.install')}
          </Button>
        )}
        <Button size="sm" icon={ids.length ? 'ext' : 'app'} href={href} external>
          {T.t(ids.length ? 'app.openWith' : 'app.open')}
        </Button>
      </div>
      <OneClickFailure failure={failure} />
      <p className="note">{T.t(ids.length ? 'oneClick.note' : 'app.openNote')}</p>
    </div>
  )
}

export function AppCard({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const { app } = useConfig()
  const onPhone = useOnPhone()
  if (!hasAgent(app)) return null
  if (onPhone) return <p className="note">{T.t('app.mobile')}</p>
  return (
    <div className={s.card}>
      <div className={s.cab}>
        <b>{T.t('app.cardH')}</b>
      </div>
      <p className="note">{T.t('app.cardSub')}</p>
      <InstallCommand />
      <OpenManager ids={ids} />
    </div>
  )
}
