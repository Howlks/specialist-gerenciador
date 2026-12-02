'use client'
// Specialist Agent card: the install command and, for those who already installed it, the link that opens the manager
// (with the install plan for these items). With no published package, shows only the terminal path (never "em breve").
import { useConfig } from '@/lib/config-context'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { browserSystem } from '../my-pc/detection'
import { InstallCommand } from './InstallCommand'
import { OneClickFailure, useOneClick } from './AppLinks'
import { managerAddress, installLink, setupLink, hasAgent } from './links'
import s from './AppCard.module.css'

/** "Já tem o Specialist Agent?": opens the manager in a new tab (it shows the install plan and asks for confirmation). */
function OpenManager({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const { app, marca } = useConfig()
  const { tentar, falha, abrindo } = useOneClick()
  const href = ids.length ? (ids.length > 30 ? setupLink(ids, marca.prefixoCodigo, app.porta) : installLink(ids, app.porta)) : managerAddress(app.porta)
  return (
    <div className={s.tem}>
      <span className="lbl">{T.t('app.haveQ')}</span>
      <div className="row-btns">
        {ids.length > 0 && (
          <Button tamanho="sm" variante="pri" icone="app" onClick={() => void tentar('instalar', ids)} disabled={abrindo}>
            {T.t('uc.install')}
          </Button>
        )}
        <Button tamanho="sm" icone={ids.length ? 'ext' : 'app'} href={href} externo>
          {T.t(ids.length ? 'app.openWith' : 'app.open')}
        </Button>
      </div>
      <OneClickFailure falha={falha} />
      <p className="note">{T.t(ids.length ? 'uc.note' : 'app.openNote')}</p>
    </div>
  )
}

export function AppCard({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const { app } = useConfig()
  const { pc } = useAppState()
  const browser = useMounted() ? browserSystem() : ''
  if (!hasAgent(app)) return null
  if (pc.os === 'mobile' || browser === 'mobile') return <p className="note">{T.t('app.mobile')}</p>
  return (
    <div className={s.cartao}>
      <div className={s.cab}>
        <b>{T.t('app.cardH')}</b>
      </div>
      <p className="note">{T.t('app.cardSub')}</p>
      <InstallCommand />
      <OpenManager ids={ids} />
    </div>
  )
}
