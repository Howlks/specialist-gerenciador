'use client'
// The command that installs Specialist Agent, with the system choice, the copy button and the three steps.
import { useRef, useState } from 'react'
import { useConfig } from '@/lib/config-context'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { copy } from '@/lib/external-scripts'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { Segmented } from '@/components/Segmented'
import { useToast } from '@/components/Toast'
import { browserSystem } from '../my-pc/detection'
import { INSTALLER_SOURCE, installCommand } from './links'
import { commandSystem } from './useHasApp'
import s from './AppCard.module.css'

type System = 'win' | 'mac' | 'linux'

export function InstallCommand({ compacto }: { compacto?: boolean }) {
  const T = useT()
  const notify = useToast()
  const { marca } = useConfig()
  const { pc } = useAppState()
  const mounted = useMounted()
  const [chosen, setChosen] = useState<System | null>(null)
  const field = useRef<HTMLPreElement>(null)
  const browser = mounted ? browserSystem() : ''
  const os = chosen || commandSystem(pc.os, browser)
  const command = installCommand(os, marca.url)
  const copyCommand = async () => {
    const r = await copy(command, field.current)
    notify(T.t(r === 'ok' ? 'app.copied' : 'app.copyManual'))
  }
  // On a phone there is nothing to install: only the warning to open the site on the computer.
  if (pc.os === 'mobile' || browser === 'mobile') return <p className="note">{T.t('app.mobile')}</p>
  return (
    <div className={s.comando}>
      <Segmented<System>
        rotulo={T.t('app.osPick')}
        valor={os}
        aoMudar={setChosen}
        opcoes={(['win', 'mac', 'linux'] as const).map((v) => ({ valor: v, rotulo: T.osN(v) }))}
      />
      <div className={s.linhaComando}>
        <pre ref={field} className={s.cmd} tabIndex={0} aria-label={T.t('app.cmdAria', { os: T.osN(os) })}>
          {command}
        </pre>
        <Button tamanho="sm" variante="pri" icone="copy" onClick={() => void copyCommand()}>
          {T.t('app.copy')}
        </Button>
      </div>
      {!compacto && (
        <ol className={s.passos}>
          <li>
            <Rich texto={T.t(`app.step1.${os}`)} />
          </li>
          <li>{T.t('app.step2')}</li>
          <li>{T.t(`app.step3.${os}`)}</li>
        </ol>
      )}
      <p className="note">{T.t('app.safe')}</p>
      {!compacto && (
        <details className={s.ajuda}>
          <summary>{T.t('app.whatQ')}</summary>
          <p>{T.t('app.what1')}</p>
          <p>{T.t('app.what2')}</p>
          <p>
            <Rich texto={T.t('app.what3')} />{' '}
            <a href={INSTALLER_SOURCE} target="_blank" rel="noopener">
              {T.t('app.source')}
            </a>
          </p>
          <p>
            <Rich texto={T.t('app.npx')} />
          </p>
        </details>
      )}
    </div>
  )
}
