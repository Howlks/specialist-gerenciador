'use client'
// Third card on the home page: the command that installs Specialist Agent or, with no published agent,
// the scripts and terminal path.
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { InstallCommand } from '../app/InstallCommand'
import { managerAddress, hasAgent } from '../app/links'
import { useOnPhone } from '../app/useHasApp'
import { useWindows } from '../windows/WindowsProvider'
import { QuickCard, quickClasses as q } from './QuickCard'

function InstallAgent() {
  const T = useT()
  const { app } = useConfig()
  const { open } = useWindows()
  const phone = useOnPhone()
  return (
    <QuickCard icon="app" title={T.t('app.cardH')}>
      <p className="note">{T.t('qa.appSub')}</p>
      <InstallCommand compact />
      <div className={`row-btns ${q.pe}`}>
        <Button size="sm" onClick={() => open('app')}>
          {T.t('qa.appSee')}
        </Button>
        {!phone && (
          <Button size="sm" icon="app" href={managerAddress(app.porta)} external>
            {T.t('qa.appOpen')}
          </Button>
        )}
      </div>
    </QuickCard>
  )
}
function NoApp() {
  const T = useT()
  const { npm } = useConfig()
  return (
    <QuickCard icon="dl" title={T.t('qa.instH')}>
      <p className="note">{T.t('qa.instSub')}</p>
      {npm.versao && (
        <>
          <span className="note">{T.t('qa.instCli')}</span>
          <pre className={q.cmd}>npx specialist-agent</pre>
        </>
      )}
      <div className={`row-btns ${q.pe}`}>
        <Button size="sm" variant="pri" href="/setup">
          {T.t('qa.instBtn')}
        </Button>
      </div>
    </QuickCard>
  )
}

export function InstallCard() {
  const { app } = useConfig()
  return hasAgent(app) ? <InstallAgent /> : <NoApp />
}
