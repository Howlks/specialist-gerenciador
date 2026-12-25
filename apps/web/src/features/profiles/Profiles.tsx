'use client'
// /profiles (docs/specs/site/profile-showcase.md R10, R12, R18, R20): the curated profiles and then the community ones,
// by task, with chips and `?task=`, and the maker. It reads only build data: no server, no account and no count of who
// used a profile.
import { useEffect, useRef, useState } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Chip, Chips } from '@/components/Chip'
import { Empty } from '@/components/Empty'
import { SectionHeader } from '@/components/Section'
import { Button } from '@/components/Button'
import { COMMUNITY_PROFILES, CURATED_PROFILES, PROFILE_TASKS, taskFromParam, type ProfileTask, type SharedCommunityProfile, type ShowcaseProfile } from './data'
import { CommunityProfileCard, ProfileCard } from './ProfileCard'
import { ProfileMaker } from './ProfileMaker'
import s from './Profiles.module.css'

/** Writes the chosen task to `?task=` with replaceState, keeping the other parameters (R10). */
function writeTaskUrl(task: ProfileTask | '') {
  try {
    const u = new URL(location.href)
    if ((u.searchParams.get('task') || '') === task) return
    if (task) u.searchParams.set('task', task)
    else u.searchParams.delete('task')
    history.replaceState(history.state, '', u.pathname + u.search + u.hash)
  } catch {
    // no history: the chip only applies on this screen
  }
}

/** The chosen task: read once from `?task=` on open, then written back on every change. */
function useTask(): [ProfileTask | '', (t: ProfileTask | '') => void] {
  const [task, setTask] = useState<ProfileTask | ''>('')
  const read = useRef(false)
  useEffect(() => {
    if (!read.current) {
      read.current = true
      const fromUrl = taskFromParam(new URLSearchParams(location.search).get('task'))
      if (fromUrl !== task) return setTask(fromUrl)
    }
    writeTaskUrl(task)
  }, [task])
  return [task, setTask]
}

/** `profiles` and `community` default to the build data; the tests pass their own lists. */
export function Profiles({ profiles = CURATED_PROFILES, community = COMMUNITY_PROFILES }: { profiles?: readonly ShowcaseProfile[]; community?: readonly SharedCommunityProfile[] }) {
  const T = useT()
  const [task, setTask] = useTask()
  const countOf = (id: ProfileTask) => [...profiles, ...community].filter((p) => p.task === id).length
  const shown = task ? profiles.filter((p) => p.task === task) : profiles
  const sent = task ? community.filter((p) => p.task === task) : community
  return (
    <div className="screen">
      <SectionHeader title={T.t('pf.h')} sub={T.t('pf.sub')} primary />
      <p className={`note ${s.how}`}>{T.t('pf.how')}</p>
      <Chips label={T.t('pf.tasksAria')}>
        <Chip active={task === ''} onClick={() => setTask('')} count={profiles.length + community.length}>
          {T.t('pf.all')}
        </Chip>
        {PROFILE_TASKS.map((id) => (
          <Chip key={id} active={task === id} onClick={() => setTask(id)} count={countOf(id)}>
            {T.t(`pf.task.${id}`)}
          </Chip>
        ))}
      </Chips>
      {shown.length + sent.length ? (
        <div className={s.grid}>
          {shown.map((p) => <ProfileCard key={p.id} profile={p} />)}
          {sent.map((p) => <CommunityProfileCard key={p.number || p.url} entry={p} />)}
        </div>
      ) : (
        <Empty>
          <span>{T.t('pf.empty')}</span>
          <Button size="sm" href="#make">
            {T.t('pf.mk.h')}
          </Button>
        </Empty>
      )}
      {/* Nobody sent one yet: the page says so and invites, never fills the space with something made up. */}
      {!community.length && (
        <div className={s.first}>
          <b>{T.t('pf.firstH')}</b>
          <p>{T.t('pf.firstSub')}</p>
        </div>
      )}
      <ProfileMaker />
    </div>
  )
}
