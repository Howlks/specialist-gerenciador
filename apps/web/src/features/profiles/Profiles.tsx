'use client'
// /profiles (docs/specs/planned/profile-showcase.md R10, R12, R18): the curated profiles by task, with chips and
// `?task=`. It reads only build data: no server, no account and no count of who used a profile.
import { useEffect, useRef, useState } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Chip, Chips } from '@/components/Chip'
import { Empty } from '@/components/Empty'
import { SectionHeader } from '@/components/Section'
import { CURATED_PROFILES, PROFILE_TASKS, taskFromParam, type ProfileTask, type ShowcaseProfile } from './data'
import { ProfileCard } from './ProfileCard'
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

export function Profiles({ profiles = CURATED_PROFILES }: { profiles?: readonly ShowcaseProfile[] }) {
  const T = useT()
  const [task, setTask] = useTask()
  const shown = task ? profiles.filter((p) => p.task === task) : profiles
  return (
    <div className="screen">
      <SectionHeader title={T.t('pf.h')} sub={T.t('pf.sub')} primary />
      <p className={`note ${s.how}`}>{T.t('pf.how')}</p>
      <Chips label={T.t('pf.tasksAria')}>
        <Chip active={task === ''} onClick={() => setTask('')} count={profiles.length}>
          {T.t('pf.all')}
        </Chip>
        {PROFILE_TASKS.map((id) => (
          <Chip key={id} active={task === id} onClick={() => setTask(id)} count={profiles.filter((p) => p.task === id).length}>
            {T.t(`pf.task.${id}`)}
          </Chip>
        ))}
      </Chips>
      {shown.length ? (
        <div className={s.grid}>
          {shown.map((p) => <ProfileCard key={p.id} profile={p} />)}
        </div>
      ) : (
        <Empty>
          <span>{T.t('pf.empty')}</span>
        </Empty>
      )}
    </div>
  )
}
