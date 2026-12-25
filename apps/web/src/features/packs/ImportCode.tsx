'use client'
// "Recebeu um código de setup?": a valid SA- or SAP- code opens on the shared pack page, with its preview, and never
// goes straight into the setup (docs/specs/site/shared-pack.md R2; docs/specs/site/profile-showcase.md R17). On that
// page itself, `onCode` opens it in place.
import { useState } from 'react'
import { useSiteRouter } from '@/lib/i18n/site-path'
import { decodeProfile } from '@specialist-agent/core/codes'
import { refusedProfileItems } from '@specialist-agent/core/profile-showcase'
import { CATALOG } from '@/lib/catalog'
import { codeIds, findCode } from '@/lib/codes'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { packPath } from '../share/pack-link'
import s from './Packs.module.css'

interface Props {
  /** Receives a code that reads, instead of going to the shared pack page. */
  onCode?: (code: string) => void
  /** The button text (default "Carregar"). */
  button?: string
}

/** A profile code: `SAP-` in any case, glued to nothing before it. */
export const isProfileCode = (text: string) => /^SAP-/i.test(text)

/** The code inside a pasted link: a profile's, otherwise the first setup code this catalog knows. */
const codeInText = (text: string) => /(?<![A-Za-z0-9])SAP-[A-Za-z0-9_-]+/i.exec(text)?.[0] ?? findCode(text)

/**
 * A profile code read against this catalog: the profile, or the text that says why not. An id outside the catalog or a
 * program: `profile import` would refuse the code, so the site does too.
 */
export function readProfileCode(text: string) {
  const p = decodeProfile(text)
  if ('error' in p) return { error: p.error === 'version' ? ('pf.update' as const) : ('import.bad' as const) }
  return refusedProfileItems(p, CATALOG).length ? { error: 'import.bad' as const } : { profile: p }
}

export function ImportCode({ onCode, button }: Props) {
  const T = useT()
  const notify = useToast()
  const router = useSiteRouter()
  const [code, setCode] = useState('')
  const load = () => {
    // A whole /pack?c= link pasted here counts as its code.
    const text = /^https?:\/\//i.test(code.trim()) ? codeInText(code) : code.trim()
    if (isProfileCode(text)) {
      const read = readProfileCode(text)
      if ('error' in read && read.error) return notify(T.t(read.error))
    } else if (!codeIds(text).length) return notify(T.t('import.bad'))
    setCode('')
    if (onCode) onCode(text)
    else router.push(packPath(text))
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
