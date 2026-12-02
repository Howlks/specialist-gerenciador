'use client'
// My setup: what the user plugged in, with the dependencies, and the panel to install.
import { useState } from 'react'
import { setupCode } from '@/lib/codes'
import { useConfig } from '@/lib/config-context'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { Empty } from '@/components/Empty'
import { useInstalled } from '../installed/useInstalled'
import { Share } from './Share'
import { SetupGroups } from './SetupGroups'
import { InstallPanel, EmptyPanel } from './InstallPanel'
import { setupItems, forInstall, resolveSetup } from './resolve'
import { useSetupActions } from './useSetup'
import s from './MySetup.module.css'

function EmptySetup({ desfazer }: { desfazer: (() => void) | null }) {
  const T = useT()
  return (
    <div className={s.setup}>
      <div className={s.principal}>
        <Empty titulo={T.t('set.emptyH')} principal>
          <p>{T.t('set.emptySub')}</p>
          <div className="row-btns">
            <Button variante="pri" href="/explorar">{T.t('set.emptyExplore')}</Button>
            <Button href="/packs">{T.t('set.emptyPacks')}</Button>
          </div>
          {desfazer && (
            <p className="note">
              {T.t('set.clearedUndo')}{' '}
              <button type="button" className="link" onClick={desfazer} autoFocus>
                {T.t('set.undo')}
              </button>
            </p>
          )}
        </Empty>
      </div>
      <EmptyPanel />
    </div>
  )
}

export function MySetup() {
  const T = useT()
  const notify = useToast()
  const { setup, incl } = useAppState()
  const { marca } = useConfig()
  const installed = useInstalled()
  const { trocarTudo } = useSetupActions()
  const [before, setBefore] = useState<string[] | null>(null)
  const [sharing, setSharing] = useState(false)
  if (!setup.length) {
    const undo = before?.length ? () => (trocarTudo(before), setBefore(null), notify(T.t('set.restored'))) : null
    return <EmptySetup desfazer={undo} />
  }
  const { porque } = resolveSetup(setup)
  const all = setupItems(setup)
  const installedItems = all.filter((m) => installed(m.id))
  const toInstall = forInstall(all, (id) => !!installed(id), incl)
  const clear = () => {
    setBefore(setup)
    setSharing(false)
    trocarTudo([])
    notify(T.t('set.cleared'))
  }
  return (
    <div className={s.setup}>
      <div className={s.principal}>
        <div className={s.cab}>
          <div>
            <h1>{T.t('set.h')}</h1>
            <p className="note">
              {T.tn('set.count', all.length)} {T.t('set.depsNote')}
              {installedItems.length > 0 && ' ' + T.tn('set.instCount', installedItems.length)}
            </p>
          </div>
          <div className="row-btns">
            <Button tamanho="sm" icone="share" onClick={() => setSharing(true)}>
              {T.t('set.share')}
            </Button>
            <Button tamanho="sm" onClick={clear}>
              {T.t('set.clear')}
            </Button>
          </div>
        </div>
        {sharing && <Share codigo={setupCode(setup, marca.prefixoCodigo)} />}
        <SetupGroups lista={all} porque={porque} />
      </div>
      <InstallPanel todos={all} aInstalar={toInstall} instalados={installedItems} />
    </div>
  )
}
