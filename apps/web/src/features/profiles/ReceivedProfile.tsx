'use client'
// A `SAP-` code open on the shared pack page (docs/specs/site/profile-showcase.md R17): the profile's name and note, the
// preview, the cost and the command. Nothing goes into My setup: a profile is imported in the terminal, which asks.
import { useEffect, useMemo, useRef } from 'react'
import { encodeProfile, type SharedProfile } from '@specialist-agent/core/codes'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { profileView } from './data'
import { ProfileCommand, ProfileCounts } from './ProfileCard'
import { ProfileCost, ProfilePreview } from './ProfilePreview'
import s from './Profiles.module.css'

export function ReceivedProfile({ profile, onClose }: { profile: SharedProfile; onClose: () => void }) {
  const T = useT()
  const view = useMemo(() => profileView(profile), [profile])
  const code = useMemo(() => encodeProfile(profile), [profile])
  const heading = useRef<HTMLHeadingElement>(null)
  // The result takes the focus, so a screen reader reads it right after the paste.
  useEffect(() => heading.current?.focus(), [profile])
  return (
    <section className={s.received} aria-labelledby="received-profile">
      <span className="lbl">{T.t('pf.pasted')}</span>
      <h2 id="received-profile" ref={heading} tabIndex={-1}>
        {profile.name}
      </h2>
      <p className={s.note}>{profile.note}</p>
      <ProfileCounts view={view} />
      <ProfileCost cost={view.cost} />
      <ProfilePreview view={view} />
      <p className="note">{T.t('pf.pastedNote')}</p>
      <ProfileCommand code={code} name={profile.name} />
      <div className="row-btns">
        <Button size="sm" onClick={onClose}>
          {T.t('pf.close')}
        </Button>
      </div>
    </section>
  )
}
