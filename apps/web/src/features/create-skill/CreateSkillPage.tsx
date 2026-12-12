'use client'
// The /create-skill page (site/create-skill-page.md): the questions of `skill create`, the SKILL.md built in the browser
// by the core's own functions (core/skill-text: no copy of the template), the format check, the download, where to put
// the file and the steps to the catalog. Nothing typed leaves the page: no request, no storage, no measurement.
import { useState, type ReactNode } from 'react'
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  EXAMPLES_MAX,
  ITEM_MAX,
  NAME_MAX,
  PUBLISH_STEPS,
  STEPS_MAX,
  buildSkill,
  checkAnswers,
  shownText,
  suggestProjectUrl,
  type AnswerErrorId,
  type AnswerField,
} from '@specialist-agent/core/skill-text'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import type { Key } from '@/lib/i18n/texts'
import { Button, buttonClasses } from '@/components/Button'
import s from './CreateSkill.module.css'

/** The limit each error names, as `{n}`. */
const LIMIT: Partial<Record<AnswerErrorId, number>> = {
  'name-long': NAME_MAX,
  'description-short': DESCRIPTION_MIN,
  'description-long': DESCRIPTION_MAX,
  'steps-too-many': STEPS_MAX,
  'examples-too-many': EXAMPLES_MAX,
  'item-long': ITEM_MAX,
}

/** One step or example per line; blank lines are dropped, as on the app's screen. */
const lines = (v: string) => v.split('\n').map((l) => l.trim()).filter(Boolean)

const code = (text: string) => <code className={s.cmd}>{text}</code>

export function CreateSkillPage() {
  const T = useT()
  const { comunidade } = useConfig()
  const [form, setForm] = useState<Record<AnswerField, string>>({ name: '', description: '', steps: '', examples: '' })
  const [touched, setTouched] = useState<Partial<Record<AnswerField, boolean>>>({})
  const [manual, setManual] = useState(false)
  const answers = { name: form.name.trim(), description: form.description, steps: lines(form.steps), examples: lines(form.examples), manual }
  const errors = checkAnswers(answers)
  const text = errors.length ? null : buildSkill(answers)
  // A direction character shows as ? in the preview but would go into the file as typed: no download until it is gone.
  const hidden = !!text && shownText(text) !== text
  // The folder and command use the typed name once it is valid; until then, a sample name.
  const name = answers.name && !errors.some((e) => e.field === 'name') ? answers.name : T.en ? 'skill-name' : 'nome-da-skill'

  const field = (id: AnswerField, label: Key, rows: number, hint?: ReactNode) => {
    const own = touched[id] ? errors.filter((e) => e.field === id) : []
    const described = [own.length ? `cs-${id}-error` : '', hint ? `cs-${id}-hint` : ''].filter(Boolean).join(' ') || undefined
    const props = {
      id: `cs-${id}`,
      value: form[id],
      spellCheck: id !== 'name',
      'aria-invalid': own.length ? true : undefined,
      'aria-describedby': described,
      onChange: (e: { target: { value: string } }) => {
        setForm((f) => ({ ...f, [id]: e.target.value }))
        setTouched((t) => ({ ...t, [id]: true }))
      },
    }
    return (
      <div className={s.field}>
        <label htmlFor={`cs-${id}`}>{T.t(label)}</label>
        {rows === 1 ? <input type="text" autoComplete="off" autoCapitalize="off" maxLength={200} {...props} /> : <textarea rows={rows} {...props} />}
        {hint && (
          <p id={`cs-${id}-hint`} className="note">
            {hint}
          </p>
        )}
        {own.length > 0 && (
          <p id={`cs-${id}-error`} className={s.error}>
            {own.map((e) => T.t(`cs.e.${e.id}`, { n: LIMIT[e.id] ?? '' })).join(' ')}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="screen">
      <div>
        <h1 className={s.title}>{T.t('cs.title')}</h1>
        <p className={s.lede}>{T.t('cs.lede')}</p>
      </div>
      <div className={s.grid}>
        <form className={s.box} aria-labelledby="cs-form" onSubmit={(e) => e.preventDefault()} noValidate>
          <h2 id="cs-form">{T.t('cs.formH')}</h2>
          {field('name', 'cs.name', 1, T.t('cs.nameHint'))}
          {field('description', 'cs.desc', 3)}
          {field('steps', 'cs.steps', 5)}
          {field('examples', 'cs.examples', 3)}
          <label className="check">
            <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} />
            <span>{T.t('cs.manual')}</span>
          </label>
        </form>
        <section className={s.box} aria-labelledby="cs-preview">
          <h2 id="cs-preview">{T.t('cs.previewH')}</h2>
          {text ? (
            <pre className={s.preview} tabIndex={0} role="region" aria-label={T.t('cs.previewAria')}>
              {text.split('\n').map(shownText).join('\n')}
            </pre>
          ) : (
            <p className="note">{T.t('cs.previewEmpty')}</p>
          )}
          <p id="cs-check" role="status" className={errors.length ? s.error : s.ok}>
            {errors.length ? T.tn('cs.formatErr', errors.length) : T.t('cs.formatOk')}
          </p>
          <p className="note">
            <Rich text={T.t('cs.security')} parts={{ cmd: code(`specialist-agent skill validate ${name}`) }} />
          </p>
          {hidden && <p className={s.error}>{T.t('cs.hidden')}</p>}
          {text && !hidden && (
            <a className={buttonClasses('pri')} href={`data:text/markdown;charset=utf-8,${encodeURIComponent(text)}`} download="SKILL.md">
              {T.t('cs.download')}
            </a>
          )}
        </section>
      </div>
      <section className={s.box} aria-labelledby="cs-install">
        <h2 id="cs-install">{T.t('cs.installH')}</h2>
        <ol className={s.steps}>
          <li>
            <Rich text={T.t('cs.install1')} parts={{ name: code(name) }} />
          </li>
          <li>{T.t('cs.install2')}</li>
          <li>{T.t('cs.install3')}</li>
          <li>{T.t('cs.install4')}</li>
        </ol>
      </section>
      <section className={s.box} aria-labelledby="cs-publish">
        <h2 id="cs-publish">{T.t('cs.publishH')}</h2>
        <ol className={s.steps}>
          {PUBLISH_STEPS.map((step) => (
            <li key={step}>{T.t(`cs.p.${step}`)}</li>
          ))}
        </ol>
        {text && !hidden && (
          <div className={s.row}>
            <Button href={suggestProjectUrl(comunidade.repositorio, answers)} external rel="noopener noreferrer" icon="github">
              {T.t('cs.suggest')}
            </Button>
            <p className="note">{T.t('cs.suggestNote')}</p>
          </div>
        )}
        <p className="note">
          <Rich text={T.t('cs.cli')} parts={{ cmd: code(`specialist-agent skill publish ${name}`) }} />
        </p>
      </section>
    </div>
  )
}
