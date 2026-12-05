'use client'
// "Recebeu um código de setup?": paste the SA-... and the items go into the setup. On the shared pack page (`onCode`),
// a valid code opens its preview instead (docs/specs/site/shared-pack.md R2).
import { useState } from 'react'
import { codeIds } from '@/lib/codes'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { useSetupActions } from '../setup/useSetup'
import s from './Packs.module.css'

interface Props {
  /** Receives a code with at least one catalog id, instead of adding its items. */
  onCode?: (code: string) => void
  /** The button text (default "Carregar"). */
  button?: string
}

export function ImportCode({ onCode, button }: Props) {
  const T = useT()
  const notify = useToast()
  const { add } = useSetupActions()
  const [code, setCode] = useState('')
  const load = () => {
    const ids = codeIds(code)
    if (!ids.length) return notify(T.t('import.bad'))
    setCode('')
    if (onCode) onCode(code.trim())
    else add(ids, T.t('toast.setupCode'))
  }
  return (
    <div className={s.import}>
      <label htmlFor="codigo">{T.t('pk.codeL')}</label>
      <form onSubmit={(e) => (e.preventDefault(), load())}>
        <input id="codigo" placeholder="SA-..." autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
        <Button type="submit">{button ?? T.t('pk.codeBtn')}</Button>
      </form>
    </div>
  )
}
