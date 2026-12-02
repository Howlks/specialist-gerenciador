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
  const { abrir } = useWindows()
  const phone = useOnPhone()
  return (
    <QuickCard icone="app" titulo={T.t('app.cardH')}>
      <p className="note">{T.t('qa.appSub')}</p>
      <InstallCommand compacto />
      <div className={`row-btns ${q.pe}`}>
        <Button tamanho="sm" onClick={() => abrir('app')}>
          {T.t('qa.appSee')}
        </Button>
        {!phone && (
          <Button tamanho="sm" icone="app" href={managerAddress(app.porta)} externo>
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
    <QuickCard icone="dl" titulo={T.t('qa.instH')}>
      <p className="note">{T.t('qa.instSub')}</p>
      {npm.versao && (
        <>
          <span className="note">{T.t('qa.instCli')}</span>
          <pre className={q.cmd}>npx specialist-agent</pre>
        </>
      )}
      <div className={`row-btns ${q.pe}`}>
        <Button tamanho="sm" variante="pri" href="/setup">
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
