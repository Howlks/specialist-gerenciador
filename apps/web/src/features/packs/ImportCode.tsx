'use client'
// "Recebeu um código de setup?": paste the SA-... and the items go into the setup. On the shared pack page (`onCode`),
// a valid code opens its preview instead (docs/specs/site/shared-pack.md R2). A profile code (SAP-...) shows the
// profile's preview and its command, and adds nothing to the setup (docs/specs/planned/profile-showcase.md R17).
import { useState } from 'react'
import { decodeProfile, type SharedProfile } from '@specialist-agent/core/codes'
import { refusedProfileItems } from '@specialist-agent/core/profile-showcase'
import { CATALOG } from '@/lib/catalog'
import { codeIds } from '@/lib/codes'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { ReceivedProfile } from '../profiles/ReceivedProfile'
import { useSetupActions } from '../setup/useSetup'
import s from './Packs.module.css'

interface Props {
  /** Receives a code with at least one catalog id, instead of adding its items. */
  onCode?: (code: string) => void
  /** The button text (default "Carregar"). */
  button?: string
}

/** A profile code: `SAP-` in any case, glued to nothing before it. */
const isProfileCode = (text: string) => /^SAP-/i.test(text)

export function ImportCode({ onCode, button }: Props) {
  const T = useT()
  const notify = useToast()
  const { add } = useSetupActions()
  const [code, setCode] = useState('')
  const [profile, setProfile] = useState<SharedProfile | null>(null)
  const loadProfile = (text: string) => {
    const p = decodeProfile(text)
    // A code that fails takes the profile shown before off the screen, so the warning is not read as about it.
    const fail = (key: 'pf.update' | 'import.bad') => (setProfile(null), notify(T.t(key)))
    if ('error' in p) return fail(p.error === 'version' ? 'pf.update' : 'import.bad')
    // An id outside this catalog or a program: `profile import` would refuse the code, so the site does too.
    if (refusedProfileItems(p, CATALOG).length) return fail('import.bad')
    setCode('')
    setProfile(p)
  }
  const load = () => {
    const text = code.trim()
    if (isProfileCode(text)) return loadProfile(text)
    const ids = codeIds(code)
    if (!ids.length) return notify(T.t('import.bad'))
    setCode('')
    setProfile(null)
    if (onCode) onCode(text)
    else add(ids, T.t('toast.setupCode'))
  }
  return (
    <div className={s.import}>
      <label htmlFor="codigo">{T.t('pk.codeL')}</label>
      <form onSubmit={(e) => (e.preventDefault(), load())}>
        <input id="codigo" placeholder="SA-..." autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
        <Button type="submit">{button ?? T.t('pk.codeBtn')}</Button>
      </form>
      {profile && <ReceivedProfile profile={profile} onClose={() => setProfile(null)} />}
    </div>
  )
}
