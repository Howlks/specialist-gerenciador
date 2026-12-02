'use client'
// "Recebeu um código de setup?": paste the SA-... and the items go into the setup.
import { useState } from 'react'
import { codeIds } from '@/lib/codes'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { useSetupActions } from '../setup/useSetup'
import s from './Packs.module.css'

export function ImportCode() {
  const T = useT()
  const notify = useToast()
  const { adicionar } = useSetupActions()
  const [code, setCode] = useState('')
  const load = () => {
    const ids = codeIds(code)
    if (!ids.length) return notify(T.t('import.bad'))
    setCode('')
    adicionar(ids, T.t('toast.setupCode'))
  }
  return (
    <div className={s.importar}>
      <label htmlFor="codigo">{T.t('pk.codeL')}</label>
      <form onSubmit={(e) => (e.preventDefault(), load())}>
        <input id="codigo" placeholder="SA-..." autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
        <Button type="submit">{T.t('pk.codeBtn')}</Button>
      </form>
    </div>
  )
}
