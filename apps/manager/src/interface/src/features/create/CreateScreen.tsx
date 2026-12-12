// "Criar" (manager/create-skill-screen.md R1 to R4): the questions of `skill create` as a form, the agent's preview with the
// format check and the security read, the AIs' folders and "Criar skill". Every check and every write is the agent's,
// through the same core functions as the terminal: this screen only asks and shows what the agent answers.
import { useEffect, useId, useRef, useState } from 'react'
import type { Ai, SkillAnswers, SkillCreateResult, SkillPreview, SkillProject, SkillTo } from '../../../../shared/types'
import { Spinner, Tag } from '../../components/Badges'
import { Banner, Note, PathText } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { useApi, useI18n } from '../../state/context'
import { TopBar } from '../shell/TopBar'
import s from './Create.module.css'

const AI_NAME: Record<Ai, string> = { claude: 'Claude Code', cursor: 'Cursor', codex: 'Codex' }
type Field = 'name' | 'description' | 'steps' | 'examples'

/** One item per line; blank lines are dropped (R1). */
const lines = (v: string) => v.split('\n').filter((l) => l.trim())
/** Control and text direction characters show as `?` (R2): what is shown never flips the line. */
const shown = (v: string) => v.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '?')

export function CreateTop() {
  const { t } = useI18n()
  return <TopBar title={t('criar.title')} sub={t('criar.sub')} />
}

function TextField({ field, value, onChange, error, multi }: { field: Field; value: string; onChange: (v: string) => void; error?: string; multi?: boolean }) {
  const { tl } = useI18n()
  const id = useId()
  const props = {
    id,
    value,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': `${id}-hint${error ? ` ${id}-err` : ''}`,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  }
  return (
    <div className={s.field}>
      <label htmlFor={id}>{tl(`criar.${field}`)}</label>
      {multi ? <textarea rows={field === 'description' ? 3 : 4} {...props} /> : <input type="text" autoComplete="off" spellCheck={false} {...props} />}
      <small id={`${id}-hint`}>{tl(`criar.${field}Hint`)}</small>
      {error && (
        <small id={`${id}-err`} className={s.err}>
          {error}
        </small>
      )}
    </div>
  )
}

/** The R4 result and the security read, with each finding (R2). */
function Checks({ p }: { p: SkillPreview }) {
  const { t, tl } = useI18n()
  const fmt = (id: string) => (tl(`criar.fmt.${id}`) === `criar.fmt.${id}` ? tl(`criar.ans.${id}`) : tl(`criar.fmt.${id}`))
  const { level, findings } = p.security
  const sentence = (id: string) => (tl(`sega.${id}`) === `sega.${id}` ? t('criar.finding') : tl(`sega.${id}`))
  return (
    <div className={s.checks}>
      <p>
        <b>{t('criar.format')}:</b> {p.format.errors.length ? p.format.errors.map((e) => fmt(e.id)).join(' ') : t('criar.formatOk')}
      </p>
      {p.format.warnings.map((w) => (
        <Note key={w.id} icon="alert">
          {fmt(w.id)}
        </Note>
      ))}
      <p>
        <b>{t('criar.security')}:</b> {level === 'ok' ? (findings.length ? t('criar.level.infoOnly') : t('criar.level.ok')) : tl(`criar.level.${level}`)}
      </p>
      {findings.length > 0 && (
        <ul className={s.findings}>
          {findings.map((f, i) => (
            <li key={i}>
              <Tag tone={f.level === 'info' ? 'plain' : 'risk'}>{tl(`criar.level.${f.level}`)}</Tag>
              <span>
                {sentence(f.id)}
                {f.line ? ` (${t('criar.line', f.line)})` : ''}
              </span>
              {f.excerpt && <code>{shown(f.excerpt.slice(0, 160))}</code>}
            </li>
          ))}
        </ul>
      )}
      <Note>{t('criar.notVerdict')}</Note>
    </div>
  )
}

export function CreateBody() {
  const { t, tl } = useI18n()
  const api = useApi()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [steps, setSteps] = useState('')
  const [examples, setExamples] = useState('')
  const [manual, setManual] = useState(false)
  const [touched, setTouched] = useState<ReadonlySet<Field>>(new Set())
  const [ais, setAis] = useState<Ai[] | null>(null)
  // "Num projeto" (R6): the folder is picked in the agent's own dialog; the window keeps only the id and how it shows.
  const [inProject, setInProject] = useState(false)
  const [project, setProject] = useState<SkillProject | null>(null)
  const [picking, setPicking] = useState(false)
  const [preview, setPreview] = useState<SkillPreview | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  // `call`: the agent did not answer the save; nothing is known about the disk, so the screen does not say "nothing written".
  const [result, setResult] = useState<SkillCreateResult | { ok: false; error: 'call'; paths: string[] } | null>(null)
  /** The answers the shown preview is of: the save waits until the preview shows what would be saved. */
  const [previewOf, setPreviewOf] = useState('')
  const resultRef = useRef<HTMLDivElement>(null)
  const seq = useRef(0)
  const why = useId()
  const answers: SkillAnswers = { name, description, steps: lines(steps), examples: lines(examples), manual }
  const to: SkillTo = inProject && project ? { ais: ais ?? [], project: project.id } : { ais: ais ?? [] }
  const key = JSON.stringify([answers, to])
  // The preview is of the user folders while "Num projeto" has no folder yet: its files are not shown then.
  const noProject = inProject && !project
  const projectGone = !!project && inProject && !!preview && previewOf === key && preview.project === null

  // The agent's preview 300 ms after the last change; only the newest answer counts (R2).
  useEffect(() => {
    const n = ++seq.current
    const timer = setTimeout(() => {
      const [a, dest] = JSON.parse(key) as [SkillAnswers, SkillTo]
      api.skillPreview(a, dest).then(
        (p) => {
          if (n !== seq.current) return
          setPreview(p)
          setPreviewOf(key)
          setFailed(false)
          // Claude Code starts checked when it is on this computer (R3).
          setAis((cur) => cur ?? p.present.filter((ai) => ai === 'claude'))
        },
        () => n === seq.current && setFailed(true),
      )
    }, 300)
    return () => clearTimeout(timer)
  }, [api, key])

  useEffect(() => {
    if (result) resultRef.current?.focus()
  }, [result])

  const edit = (field: Field, set: (v: string) => void) => (v: string) => {
    set(v)
    setResult(null)
    setTouched((cur) => (cur.has(field) ? cur : new Set(cur).add(field)))
  }
  const errorOf = (field: Field) => {
    const ids = [...new Set((preview?.answerErrors ?? []).filter((e) => e.field === field).map((e) => e.id))]
    return touched.has(field) && ids.length ? ids.map((id) => tl(`criar.ans.${id}`)).join(' ') : undefined
  }
  const present = preview?.present ?? []
  const fields = [...new Set((preview?.answerErrors ?? []).map((e) => tl(`criar.field.${e.field}`)))]
  const reason = !preview
    ? null
    : !present.length
      ? t('criar.why.noAi')
      : fields.length
        ? t('criar.why.answers', fields.join(', '))
        : preview.format.errors.length
          ? t('criar.why.format')
          : preview.security.level !== 'ok'
            ? t('criar.why.security')
            : preview.blocked
              ? t('criar.why.blocked')
              : !to.ais.length
                ? t('criar.why.noTarget')
                : noProject
                  ? t('criar.why.noProject')
                  : projectGone
                    ? t('criar.why.projectGone')
                    : null
  // Off unless the preview is of these very answers and the core said it is not blocked (core/create-skill.md R6, R4 here).
  const ready = !!preview && previewOf === key && !failed && !preview.blocked && to.ais.length > 0 && !noProject && !projectGone
  const toggleAi = (ai: Ai) => {
    setResult(null)
    setAis((cur) => ((cur ?? []).includes(ai) ? (cur ?? []).filter((x) => x !== ai) : [...(cur ?? []), ai]))
  }
  async function pickProject() {
    setPicking(true)
    try {
      // null: the dialog was closed, or this window has no key (its banner says how to confirm); the folder chosen stays.
      const p = await api.skillProject()
      if (p) {
        setProject(p)
        setResult(null)
      }
    } catch {
      // The agent did not answer: the folder chosen stays.
    } finally {
      setPicking(false)
    }
  }

  async function save() {
    setSaving(true)
    setResult(null)
    try {
      // null: this window has no key; the banner of the window says how to confirm (window-confirmation.md R5).
      setResult(await api.skillCreate(answers, to))
    } catch {
      setResult({ ok: false, error: 'call', paths: [] })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={s.grid}>
      <form className={s.form} onSubmit={(e) => e.preventDefault()} aria-label={t('criar.title')}>
        <TextField field="name" value={name} onChange={edit('name', setName)} error={errorOf('name')} />
        <TextField field="description" value={description} onChange={edit('description', setDescription)} error={errorOf('description')} multi />
        <TextField field="steps" value={steps} onChange={edit('steps', setSteps)} error={errorOf('steps')} multi />
        <TextField field="examples" value={examples} onChange={edit('examples', setExamples)} error={errorOf('examples')} multi />
        <label className={s.check}>
          <input type="checkbox" checked={manual} onChange={(e) => (setResult(null), setManual(e.target.checked))} />
          {t('criar.manual')}
        </label>
        <fieldset className={s.where}>
          <legend>{t('criar.where')}</legend>
          {preview && !present.length && <Banner icon="alert" tone="warn">{t('criar.noAi')}</Banner>}
          {present.map((ai) => (
            <label key={ai} className={s.check}>
              <input type="checkbox" checked={to.ais.includes(ai)} onChange={() => toggleAi(ai)} />
              {AI_NAME[ai]}
            </label>
          ))}
        </fieldset>
        <fieldset className={s.where}>
          <legend>{t('criar.place')}</legend>
          <label className={s.check}>
            <input type="radio" name="criar-place" checked={!inProject} onChange={() => (setResult(null), setInProject(false))} />
            {t('criar.placeUser')}
          </label>
          <label className={s.check}>
            <input type="radio" name="criar-place" checked={inProject} onChange={() => (setResult(null), setInProject(true))} />
            {t('criar.placeProject')}
          </label>
          {inProject && (
            <div className={s.project}>
              <Button small icon="folder" disabled={picking} aria-busy={picking || undefined} onClick={() => void pickProject()}>
                {project ? t('criar.projectChange') : t('criar.projectPick')}
              </Button>
              {project && <PathText>{shown(project.shown)}</PathText>}
              <small>{t('criar.projectHint')}</small>
            </div>
          )}
        </fieldset>
        <div className={s.save}>
          <Button variant="pri" icon="spark" disabled={!ready || saving} aria-busy={saving || undefined} aria-describedby={why} onClick={() => void save()}>
            {saving ? t('criar.saving') : t('criar.save')}
          </Button>
          <span id={why} role="status" className={s.why}>
            {reason}
          </span>
        </div>
        {result && (
          <div ref={resultRef} tabIndex={-1} role={result.ok ? 'status' : 'alert'} className={s.result}>
            {result.ok ? (
              <>
                <p>{t('criar.done')}</p>
                {result.files.map((f) => (
                  <PathText key={f}>{shown(f)}</PathText>
                ))}
                <p>{t('criar.doneNext')}</p>
              </>
            ) : (
              <p>{tl(`criar.err.${result.error}`, shown(result.paths.join(', ')))}</p>
            )}
          </div>
        )}
      </form>
      <section className={s.preview} aria-labelledby="criar-preview-h">
        <h2 id="criar-preview-h">{t('criar.preview')}</h2>
        {failed ? (
          <Banner icon="alert" tone="bad">{t('criar.previewFailed')}</Banner>
        ) : !preview ? (
          <p className={s.muted}>
            <Spinner /> {t('criar.previewLoading')}
          </p>
        ) : !preview.text ? (
          <p className={s.muted}>{t('criar.previewEmpty')}</p>
        ) : (
          <>
            {preview.files.length > 0 && !noProject && (
              <div className={s.files}>
                <small>{t('criar.files', preview.files.length)}</small>
                {preview.files.map((f) => (
                  <PathText key={f}>{shown(f)}</PathText>
                ))}
              </div>
            )}
            <pre tabIndex={0} role="region" aria-label={t('criar.previewText')}>
              {shown(preview.text)}
            </pre>
            <Note>{manual ? t('criar.tokensManual') : t('criar.tokens', preview.tokens)}</Note>
            <Checks p={preview} />
          </>
        )}
      </section>
    </div>
  )
}
