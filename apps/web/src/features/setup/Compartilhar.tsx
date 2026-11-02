'use client'
// Link do setup (?setup=SA-...) para mandar para alguém; copiado na hora.
import { useEffect, useRef } from 'react'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { copiar } from '@/lib/scripts-externos'
import { Botao } from '@/components/Botao'
import { useToast } from '@/components/Toast'
import s from './MeuSetup.module.css'

export const linkDoSetup = (codigo: string, origem: string) => `${origem}/?setup=${encodeURIComponent(codigo)}`

export function Compartilhar({ codigo }: { codigo: string }) {
  const T = useT()
  const avisar = useToast()
  const campo = useRef<HTMLInputElement>(null)
  const link = linkDoSetup(codigo, location.origin)
  const copiarLink = () => void copiar(link, campo.current).then((r) => avisar(T.t(r === 'ok' ? 'copy.ok' : r === 'selecionado' ? 'copy.sel' : 'copy.fail')))
  // copia assim que a caixa aparece
  useEffect(copiarLink, [link])
  return (
    <div className={s.compartilhar}>
      <input ref={campo} readOnly value={link} aria-label={T.t('share.link')} />
      <Botao tamanho="sm" icone="copy" onClick={copiarLink}>
        {T.t('share.copyLink')}
      </Botao>
      <span className="note">{T.t('share.linkNote')}</span>
    </div>
  )
}
