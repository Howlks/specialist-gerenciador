'use client'
// A profile card (docs/specs/planned/profile-showcase.md R12): name, note, task, counts, cost, the preview and the
// command to copy. The card installs nothing, writes nothing and makes no network request.
import { useMemo, useRef } from 'react'
import { profileImportCommand } from '@specialist-agent/core/profile-showcase'
import type { SharedProfile } from '@specialist-agent/core/codes'
import { useT } from '@/lib/i18n/LanguageProvider'
import { copy } from '@/lib/external-scripts'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { profileView, type ProfileView, type ShowcaseProfile } from './data'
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

/** The command and the code, each with its copy button; the text stays in a field that can be selected by hand. */
export function ProfileCommand({ code, name }: { code: string; name: string }) {
  const T = useT()
  const notify = useToast()
  const cmdField = useRef<HTMLTextAreaElement>(null)
  const codeField = useRef<HTMLInputElement>(null)
  const command = profileImportCommand(code)
  // Each button says what was copied: only the command can go straight into the terminal.
  const copyThis = async (text: string, field: HTMLElement | null, done: 'pf.copied' | 'pf.codeCopied') => {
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
      </div>
      <input ref={codeField} className={s.code} readOnly value={code} aria-label={T.t('pf.codeAria', { x: name })} spellCheck={false} />
      <p className="note">{T.t('pf.claudeOnly')}</p>
    </div>
  )
}

/** The name and note in the page language for a curated profile (the code itself always carries the Portuguese). */
const textOf = (p: ShowcaseProfile | SharedProfile, en: boolean) => ('en' in p && en ? p.en : { name: p.nome, note: p.nota })

export function ProfileCard({ profile }: { profile: ShowcaseProfile }) {
  const T = useT()
  const view = useMemo(() => profileView(profile), [profile])
  const { name: nome, note: nota } = textOf(profile, T.lang === 'en')
  return (
    <article className={s.card} aria-labelledby={`profile-${profile.id}`}>
      <div className={s.meta}>
        <span className={s.task}>{T.t(`pf.task.${profile.task}`)}</span>
        <span>{T.t('pf.curated')}</span>
      </div>
      <h3 id={`profile-${profile.id}`}>{nome}</h3>
      <p className={s.note}>{nota}</p>
      <ProfileCounts view={view} />
      <ProfileCost cost={view.cost} />
      <details className={s.details}>
        <summary>{T.t('pf.previewQ')}</summary>
        <ProfilePreview view={view} />
      </details>
      <ProfileCommand code={profile.code} name={nome} />
    </article>
  )
}
