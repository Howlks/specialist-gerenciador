'use client'
// Setup link (?setup=SA-...) to send to someone; copied right away.
import { useEffect, useRef } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { copy } from '@/lib/external-scripts'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import s from './MySetup.module.css'

const setupLinkOf = (code: string, source: string) => `${source}/?setup=${encodeURIComponent(code)}`

export function Share({ codigo }: { codigo: string }) {
  const T = useT()
  const notify = useToast()
  const field = useRef<HTMLInputElement>(null)
  const link = setupLinkOf(codigo, location.origin)
  const copyLink = () => void copy(link, field.current).then((r) => notify(T.t(r === 'ok' ? 'copy.ok' : r === 'selecionado' ? 'copy.sel' : 'copy.fail')))
  // copies as soon as the box appears
  useEffect(copyLink, [link])
  return (
    <div className={s.compartilhar}>
      <input ref={field} readOnly value={link} aria-label={T.t('share.link')} />
      <Button tamanho="sm" icone="copy" onClick={copyLink}>
        {T.t('share.copyLink')}
      </Button>
      <span className="note">{T.t('share.linkNote')}</span>
    </div>
  )
}
