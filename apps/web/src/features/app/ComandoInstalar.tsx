'use client'
// The command that installs Specialist Agent, with the system choice, the copy button and the three steps.
import { useRef, useState } from 'react'
import { useConfig } from '@/lib/config-contexto'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { copiar } from '@/lib/scripts-externos'
import { useMontado } from '@/lib/useMontado'
import { Botao } from '@/components/Botao'
import { Segmentado } from '@/components/Segmentado'
import { useToast } from '@/components/Toast'
import { sistemaDoNavegador } from '../meu-pc/deteccao'
import { CODIGO_DO_INSTALADOR, comandoInstalar } from './links'
import { sistemaDoComando } from './useTemApp'
import s from './CartaoApp.module.css'

type Sistema = 'win' | 'mac' | 'linux'

export function ComandoInstalar({ compacto }: { compacto?: boolean }) {
  const T = useT()
  const avisar = useToast()
  const { marca } = useConfig()
  const { pc } = useEstado()
  const montado = useMontado()
  const [escolhido, setEscolhido] = useState<Sistema | null>(null)
  const campo = useRef<HTMLPreElement>(null)
  const navegador = montado ? sistemaDoNavegador() : ''
  const os = escolhido || sistemaDoComando(pc.os, navegador)
  const comando = comandoInstalar(os, marca.url)
  const copiarComando = async () => {
    const r = await copiar(comando, campo.current)
    avisar(T.t(r === 'ok' ? 'app.copied' : 'app.copyManual'))
  }
  // On a phone there is nothing to install: only the warning to open the site on the computer.
  if (pc.os === 'mobile' || navegador === 'mobile') return <p className="note">{T.t('app.mobile')}</p>
  return (
    <div className={s.comando}>
      <Segmentado<Sistema>
        rotulo={T.t('app.osPick')}
        valor={os}
        aoMudar={setEscolhido}
        opcoes={(['win', 'mac', 'linux'] as const).map((v) => ({ valor: v, rotulo: T.osN(v) }))}
      />
      <div className={s.linhaComando}>
        <pre ref={campo} className={s.cmd} tabIndex={0} aria-label={T.t('app.cmdAria', { os: T.osN(os) })}>
          {comando}
        </pre>
        <Botao tamanho="sm" variante="pri" icone="copy" onClick={() => void copiarComando()}>
          {T.t('app.copy')}
        </Botao>
      </div>
      {!compacto && (
        <ol className={s.passos}>
          <li>
            <Rico texto={T.t(`app.step1.${os}`)} />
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
            <Rico texto={T.t('app.what3')} />{' '}
            <a href={CODIGO_DO_INSTALADOR} target="_blank" rel="noopener">
              {T.t('app.source')}
            </a>
          </p>
          <p>
            <Rico texto={T.t('app.npx')} />
          </p>
        </details>
      )}
    </div>
  )
}
