'use client'
// "Fazer o meu perfil" (docs/specs/site/profile-showcase.md R20): from the items of My setup to a profile code, its
// command, its link and the submission form. Everything happens in the browser: nothing is stored and nothing is sent.
import { useId, useMemo, useState } from 'react'
import { PROFILE_TASKS, type CommunityTask } from '@specialist-agent/core/profile-showcase'
import { useConfig } from '@/lib/config-context'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { Section } from '@/components/Section'
import { Segmented } from '@/components/Segmented'
import { submitProfileUrl } from '../community/submit'
import { setupItems } from '../setup/resolve'
import { packLinkOf } from '../share/pack-link'
import { ShareRow } from '../share/ShareRow'
import { profileView } from './data'
import { ProfileCommand, ProfileCounts } from './ProfileCard'
import { ProfileCost } from './ProfilePreview'
import { makerItems, profileCodeOf, profileOf, type Place } from './profile-maker'
import s from './Profiles.module.css'

const TASKS: readonly CommunityTask[] = [...PROFILE_TASKS, 'other']

export function ProfileMaker() {
  const T = useT()
  const mounted = useMounted()
  const { setup } = useAppState()
  const { usable, left } = useMemo(() => makerItems(mounted ? setupItems(setup) : []), [mounted, setup])
  return (
    <Section id="make" title={T.t('pf.mk.h')} sub={T.t('pf.mk.sub')}>
      {!usable.length ? (
        <div className={s.maker}>
          <p>{T.t('pf.mk.empty')}</p>
          <div className="row-btns">
            <Button variant="pri" href="/explore">
              {T.t('pf.mk.pick')}
            </Button>
            <Button href="/packs">{T.t('set.emptyPacks')}</Button>
          </div>
        </div>
      ) : (
        <Maker usable={usable} left={left} />
      )}
    </Section>
  )
}

function Maker({ usable, left }: ReturnType<typeof makerItems>) {
  const T = useT()
  const id = useId()
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [words, setWords] = useState('')
  const [task, setTask] = useState<CommunityTask>('web')
  const [places, setPlaces] = useState<Record<string, Place>>({})
  const profile = useMemo(() => profileOf({ name, note, words, places }, usable), [name, note, words, places, usable])
  return (
    <div className={s.maker}>
      <ul className={s.makerItems} aria-label={T.t('pf.mk.itemsAria')}>
        {usable.map((m) => (
          <li key={m.id}>
            <span>{T.name(m)}</span>
            <Segmented<Place>
              label={T.name(m)}
              value={places[m.id] ?? 'enabled'}
              onChange={(v) => setPlaces((p) => ({ ...p, [m.id]: v }))}
              options={[
                { value: 'enabled', label: T.t('pf.mk.on') },
                { value: 'stashed', label: T.t('pf.mk.stash') },
                { value: 'out', label: T.t('pf.mk.out') },
              ]}
            />
          </li>
        ))}
      </ul>
      {left.length > 0 && <p className="note">{T.t('pf.mk.left', { x: left.map((m) => T.name(m)).join(', ') })}</p>}
      <div className={s.fields}>
        <label htmlFor={`${id}-name`}>{T.t('pf.mk.name')}</label>
        <input id={`${id}-name`} value={name} maxLength={40} autoComplete="off" placeholder={T.t('pf.mk.namePh')} onChange={(e) => setName(e.target.value)} />
        <label htmlFor={`${id}-note`}>{T.t('pf.mk.note')}</label>
        <textarea id={`${id}-note`} value={note} maxLength={280} rows={3} placeholder={T.t('pf.mk.notePh')} onChange={(e) => setNote(e.target.value)} />
        <label htmlFor={`${id}-task`}>{T.t('pf.mk.task')}</label>
        <select id={`${id}-task`} value={task} onChange={(e) => setTask(e.target.value as CommunityTask)}>
          {TASKS.map((t) => (
            <option key={t} value={t}>
              {T.t(`pf.task.${t}`)}
            </option>
          ))}
        </select>
        <label htmlFor={`${id}-words`}>{T.t('pf.mk.words')}</label>
        <input id={`${id}-words`} value={words} autoComplete="off" placeholder={T.t('pf.mk.wordsPh')} onChange={(e) => setWords(e.target.value)} />
      </div>
      <div aria-live="polite">{profile ? <Ready profile={profile} task={task} /> : <p className="note">{T.t('pf.mk.need')}</p>}</div>
    </div>
  )
}

function Ready({ profile, task }: { profile: NonNullable<ReturnType<typeof profileOf>>; task: CommunityTask }) {
  const T = useT()
  const { community } = useConfig()
  const code = profileCodeOf(profile)
  const view = useMemo(() => profileView(profile), [profile])
  const send = submitProfileUrl(community.repository, { code, name: profile.name, note: profile.note, task })
  return (
    <div className={s.ready}>
      <h3>{T.t('pf.mk.ready')}</h3>
      <ProfileCounts view={view} />
      <ProfileCost cost={view.cost} />
      <ProfileCommand code={code} name={profile.name} link />
      <ShareRow url={packLinkOf(code, location.origin)} name={profile.name} />
      <div className="row-btns">
        <Button href={send} external rel="noopener noreferrer" variant="pri" icon="github">
          {T.t('pf.mk.send')}
          <span className="sr"> {T.t('hub.newTab')}</span>
        </Button>
        <span className="note">{T.t('pf.mk.sendNote')}</span>
      </div>
    </div>
  )
}
