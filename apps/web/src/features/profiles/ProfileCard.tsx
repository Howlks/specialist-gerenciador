'use client'
// A profile card (docs/specs/site/profile-showcase.md R12): name, note, task, counts, cost, the preview and the
// command to copy; a community one also has its author and "Funcionou?" (R15). The card installs nothing, writes
// nothing and makes no network request.
import { useMemo, useRef, type ReactNode } from 'react'
import { MIN_VOTES, profileImportCommand, type CommunityTask } from '@specialist-agent/core/profile-showcase'
import type { SharedProfile } from '@specialist-agent/core/codes'
import Link from '@/components/SiteLink'
import { useT } from '@/lib/i18n/LanguageProvider'
import { copy } from '@/lib/external-scripts'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { avatarSrc } from '../community/data'
import { packLinkOf, packPath } from '../share/pack-link'
import { profileView, type ProfileView, type SharedCommunityProfile, type ShowcaseProfile } from './data'
import { ProfileCost, ProfilePreview } from './ProfilePreview'
import s from './Profiles.module.css'

/** The counts line: how many stay enabled (with what they need) and how many stay stashed. */
export function ProfileCounts({ view }: { view: ProfileView }) {
  const T = useT()
  return (
    <p className={s.counts}>
      <span>{T.tn('pf.enables', view.enabled.length + view.dependencies.length)}</span>
      <span>{T.tn('pf.stashes', view.stashed.length)}</span>
    </p>
  )
}

/**
 * The command and the code, each with its copy button; the text stays in a field that can be selected by hand. `link`
 * adds the button that copies the profile's own page address.
 */
export function ProfileCommand({ code, name, link }: { code: string; name: string; link?: boolean }) {
  const T = useT()
  const notify = useToast()
  const cmdField = useRef<HTMLTextAreaElement>(null)
  const codeField = useRef<HTMLInputElement>(null)
  const command = profileImportCommand(code)
  // Each button says what was copied: only the command can go straight into the terminal.
  const copyThis = async (text: string, field: HTMLElement | null, done: 'pf.copied' | 'pf.codeCopied' | 'share.copied') => {
    const r = await copy(text, field)
    notify(T.t(r === 'ok' ? done : r === 'selecionado' ? 'copy.sel' : 'copy.fail'))
  }
  return (
    <div className={s.command}>
      {/* A read-only field, like the code's: it has a name for screen readers and can be selected by hand. */}
      <textarea ref={cmdField} className={s.cmd} readOnly rows={3} value={command} aria-label={T.t('pf.cmdAria', { x: name })} spellCheck={false} />
      <div className={s.actions}>
        <Button size="sm" variant="pri" icon="copy" onClick={() => void copyThis(command, cmdField.current, 'pf.copied')}>
          {T.t('pf.copyCmd')}
        </Button>
        <Button size="sm" icon="copy" onClick={() => void copyThis(code, codeField.current, 'pf.codeCopied')}>
          {T.t('pf.copyCode')}
        </Button>
        {link && (
          <Button size="sm" icon="share" onClick={() => void copyThis(packLinkOf(code, location.origin), null, 'share.copied')}>
            {T.t('share.copyLink')}
          </Button>
        )}
      </div>
      <input ref={codeField} className={s.code} readOnly value={code} aria-label={T.t('pf.codeAria', { x: name })} spellCheck={false} />
      <p className="note">{T.t('pf.claudeOnly')}</p>
    </div>
  )
}

/** The name and note in the page language for a curated profile (the code itself always carries the Portuguese). */
const textOf = (p: ShowcaseProfile | SharedProfile, en: boolean) => ('en' in p && en ? p.en : { name: p.name, note: p.note })

interface CardProps {
  id: string
  task: CommunityTask
  /** "Curado", or the author and the date. */
  by: ReactNode
  name: string
  note: string
  profile: SharedProfile
  code: string
  /** The heading level of the name: 2 on /profiles, 3 inside a section of the pack page. */
  level?: 2 | 3
  children?: ReactNode
}

function Card({ id, task, by, name, note, profile, code, level = 2, children }: CardProps) {
  const T = useT()
  const H = `h${level}` as const
  const view = useMemo(() => profileView(profile), [profile])
  return (
    <article className={s.card} aria-labelledby={`profile-${id}`}>
      <div className={s.meta}>
        <span className={s.task}>{T.t(`pf.task.${task}`)}</span>
        {by}
      </div>
      <H id={`profile-${id}`}>{name}</H>
      <p className={s.note}>{note}</p>
      <ProfileCounts view={view} />
      <ProfileCost cost={view.cost} />
      <details className={s.details}>
        <summary>{T.t('pf.previewQ')}</summary>
        <ProfilePreview view={view} level={level === 2 ? 3 : 4} />
      </details>
      {children}
      <ProfileCommand code={code} name={name} />
      {/* The profile's own page: the same preview, with the link and the networks (R21). */}
      <Link className="link" href={packPath(code)} aria-label={`${T.t('pf.open')}: ${name}`}>
        {T.t('pf.open')}
      </Link>
    </article>
  )
}

export function ProfileCard({ profile, level }: { profile: ShowcaseProfile; level?: 2 | 3 }) {
  const T = useT()
  const { name, note } = textOf(profile, T.lang === 'en')
  return <Card id={profile.id} task={profile.task} by={<span>{T.t('pf.curated')}</span>} name={name} note={note} profile={profile} code={profile.code} level={level} />
}

/** "4 de 5 dizem que funcionou", or both numbers while there are fewer than three votes (R15). */
export function Worked({ yes, no, url }: { yes: number; no: number; url: string }) {
  const T = useT()
  const all = yes + no
  return (
    <div className={s.worked}>
      <span>
        <b>{T.t('pf.workedH')}</b> {all >= MIN_VOTES ? T.t('pf.worked', { n: yes, x: all }) : all ? T.t('pf.fewVotes', { y: yes, z: no }) : T.t('pf.noVotes')}
        {' · '}
        <a className="link" href={url} target="_blank" rel="noopener noreferrer">
          {T.t('pf.tell')}
          <span className="sr"> {T.t('hub.newTab')}</span>
        </a>
      </span>
      <span className="note">{T.t('pf.tellNote')}</span>
    </div>
  )
}

/** A profile sent by someone: the name and note as the person wrote them, in any page language (R12). */
export function CommunityProfileCard({ entry }: { entry: SharedCommunityProfile }) {
  const T = useT()
  const { author, createdAt, profile } = entry
  const by = (
    <span className={s.author}>
      {author.avatar && <img src={avatarSrc(author.avatar, 44)} alt="" width={22} height={22} loading="lazy" referrerPolicy="no-referrer" />}
      {[author.login && T.t('pf.by', { x: author.login }), createdAt && T.data(createdAt)].filter(Boolean).join(' · ') || T.t('pf.community')}
    </span>
  )
  return (
    <Card id={`community-${entry.number}`} task={entry.task} by={by} name={profile.name} note={profile.note} profile={profile} code={entry.code}>
      <Worked {...entry.worked} url={entry.url} />
    </Card>
  )
}
