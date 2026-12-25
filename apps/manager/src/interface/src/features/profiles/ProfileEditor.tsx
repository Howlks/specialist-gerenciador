// The profile editor (manager/profiles-screen.md R7 to R10): name, description, words, categories and a choice per item,
// with what the profile would do in the AI of the tab read from the agent 300 ms after the last change.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { DEFAULT_PROFILE_IDS, RESERVED_PROFILE_IDS, isProfileId } from 'specialist-context/browser'
import type { AiContextView, ContextItemView, ProfileChange, ProfileDraft, ProfilesView } from '../../../../shared/types'
import { Kind } from '../../components/Badges'
import { ActionsRow, Banner, Note, SectionHeader } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Chip, Chips } from '../../components/Chip'
import { Select, SearchField } from '../../components/Field'
import { AI_LABEL } from '../../state/derived'
import { useActions, useApi, useI18n, useUi } from '../../state/context'
import { Loading, useKindLabel, WholeNotes } from './parts'
import { ToolChoice } from './ToolChoice'
import s from './Profiles.module.css'

const MAX_WORDS = 60
const MAX_CATEGORIES = 20
const MEASURE = 'npx specialist-agent context --measure'

/** "Edição de vídeo" becomes `edicao-de-video`. */
export const idFrom = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/, '')

export const wordsFrom = (text: string) => [...new Set(text.split(/[\s,;]+/).filter(Boolean))]

type Choice = 'profile' | 'on' | 'stored'
const names = (i: ContextItemView, x: string) => [i.name.toLowerCase(), i.id.toLowerCase()].includes(x.trim().toLowerCase())

export function ProfileEditor({ context, view, draft: initial, isNew, onClose }: { context: AiContextView; view: ProfilesView; draft: ProfileDraft; isNew: boolean; onClose: () => void }) {
  const { t, lab, fmtNum } = useI18n()
  const a = useActions()
  const api = useApi()
  const kind = useKindLabel()
  const catalog = useUi((st) => st.catalog)
  const field = useId()
  const title = useRef<HTMLHeadingElement>(null)
  const [draft, setDraft] = useState(initial)
  const [typedId, setTypedId] = useState(!isNew)
  const [wordText, setWordText] = useState(initial.keywords.join(' '))
  const [query, setQuery] = useState('')
  const [preview, setPreview] = useState<{ of: string; change: ProfileChange | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const set = (patch: Partial<ProfileDraft>) => {
    setRefused(null)
    setDraft((d) => ({ ...d, ...patch }))
  }
  // The screen changed in place: the focus goes to the editor's title, so the screen reader says where it is.
  useEffect(() => title.current?.focus(), [])

  const taken = isNew && (DEFAULT_PROFILE_IDS.includes(draft.id) || view.profiles.some((p) => p.id === draft.id))
  const idError = !draft.id ? null : !isProfileId(draft.id) ? t('pf.ed.idBad') : RESERVED_PROFILE_IDS.includes(draft.id) || taken ? t('pf.ed.idTaken') : null
  const long = draft.keywords.find((w) => w.length > 24)
  const wordError = long ? t('pf.ed.wordLong', long) : draft.keywords.length > MAX_WORDS ? t('pf.ed.wordMany', MAX_WORDS) : null
  const missing = !draft.name.trim() ? t('pf.ed.needName') : !draft.description.trim() ? t('pf.ed.needDescription') : !draft.id ? t('pf.ed.needId') : null
  // A connector with no tool marked: storing it is another choice, so the profile is not saved like this.
  const empty = Object.keys(draft.tools ?? {}).find((k) => !draft.tools![k]!.length)
  const toolError = empty === undefined ? null : t('pf.ed.toolsNone', empty)
  const ready = !missing && !idError && !wordError && !toolError

  // The plan does not depend on the name, so the editor shows it before there is one.
  const asked = JSON.stringify({ ...draft, id: draft.id && !idError ? draft.id : 'draft', name: 'x', description: 'x' })
  const usable = !wordError && !toolError
  useEffect(() => {
    if (!usable) return
    let current = true
    const timer = setTimeout(() => {
      api.profilePreview(JSON.parse(asked) as ProfileDraft, context.ai).then(
        (change) => current && setPreview({ of: asked, change }),
        () => current && setPreview({ of: asked, change: null }),
      )
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [api, asked, context.ai, usable])

  const change = preview?.change ?? null
  const reading = usable && preview?.of !== asked
  const outcome = useMemo(() => {
    const on = new Set(change?.enable.map((i) => i.id))
    const off = new Set(change?.store.map((i) => i.id))
    return (i: ContextItemView) => (!change ? '' : on.has(i.id) ? t('pf.ed.turnsOn') : off.has(i.id) ? t('pf.ed.getsStored') : i.enabled ? t('pf.ed.staysOn') : i.stored ? t('pf.ed.staysStored') : t('pf.ed.staysOff'))
  }, [change, t])
  const choiceOf = (i: ContextItemView): Choice => (draft.exclude.some((x) => names(i, x)) ? 'stored' : draft.include.some((x) => names(i, x)) ? 'on' : 'profile')
  const choose = (i: ContextItemView, c: Choice) => {
    const without = (list: string[]) => list.filter((x) => !names(i, x))
    set({
      include: c === 'on' ? [...without(draft.include), i.name] : without(draft.include),
      exclude: c === 'stored' ? [...without(draft.exclude), i.name] : without(draft.exclude),
      // A stored connector has no tools to choose (R13).
      ...(c === 'stored' ? { tools: Object.fromEntries(Object.entries(draft.tools ?? {}).filter(([k]) => !names(i, k))) } : {}),
    })
  }
  const toolKey = (i: ContextItemView) => Object.keys(draft.tools ?? {}).find((k) => names(i, k))
  const chooseTools = (i: ContextItemView, list: string[] | null) => {
    const { [toolKey(i) ?? '']: _old, ...rest } = draft.tools ?? {}
    set({ tools: list ? { ...rest, [toolKey(i) ?? i.name]: list } : rest })
  }
  const connectors = context.items.filter((i) => i.kind === 'mcp' && i.manageable)
  const unmeasured = context.toolFilter && connectors.some((i) => !i.tools)
  const items = context.items.filter((i) => i.manageable && (!query.trim() || i.name.toLowerCase().includes(query.trim().toLowerCase())))
  const toggleCategory = (c: string) => set({ categories: draft.categories.includes(c) ? draft.categories.filter((x) => x !== c) : [...draft.categories, c] })
  // A category of the profile that the catalog does not list (a theme) keeps its chip, so it can be taken out.
  const categories = [...new Set([...Object.keys(catalog.categories), ...draft.categories])]

  async function save() {
    setSaving(true)
    const r = await a.saveProfile({ ...draft, name: draft.name.trim(), description: draft.description.trim() }, isNew)
    setSaving(false)
    if (r === true) onClose()
    else if (r) setRefused(r)
  }

  return (
    <div className={s.editor}>
      <form
        className={s.form}
        aria-labelledby={`${field}-h`}
        onSubmit={(e) => {
          e.preventDefault()
          if (ready && !saving) void save()
        }}
      >
        <div>
          <h2 id={`${field}-h`} ref={title} tabIndex={-1} style={{ margin: 0, outline: 0, fontSize: 18 }}>
            {isNew ? t('pf.ed.new') : t('pf.ed.edit', initial.name)}
          </h2>
        </div>
        <div className={s.field}>
          <label htmlFor={`${field}-name`}>{t('pf.ed.name')}</label>
          <input id={`${field}-name`} type="text" maxLength={40} autoComplete="off" value={draft.name} onChange={(e) => set({ name: e.target.value, ...(typedId ? {} : { id: idFrom(e.target.value) }) })} />
        </div>
        {isNew && (
          <div className={s.field}>
            <label htmlFor={`${field}-id`}>{t('pf.ed.id')}</label>
            <input
              id={`${field}-id`}
              type="text"
              maxLength={32}
              autoComplete="off"
              spellCheck={false}
              value={draft.id}
              aria-invalid={idError ? true : undefined}
              aria-describedby={`${field}-id-hint`}
              onChange={(e) => (setTypedId(true), set({ id: e.target.value }))}
            />
            <small id={`${field}-id-hint`} className={idError ? s.err : undefined}>
              {idError ?? t('pf.ed.idHint')}
            </small>
          </div>
        )}
        <div className={s.field}>
          <label htmlFor={`${field}-desc`}>{t('pf.ed.description')}</label>
          <textarea id={`${field}-desc`} rows={2} maxLength={280} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
        </div>
        <div className={s.field}>
          <label htmlFor={`${field}-words`}>{t('pf.ed.words')}</label>
          <textarea
            id={`${field}-words`}
            rows={2}
            spellCheck={false}
            value={wordText}
            aria-invalid={wordError ? true : undefined}
            aria-describedby={`${field}-words-hint`}
            onChange={(e) => (setWordText(e.target.value), set({ keywords: wordsFrom(e.target.value) }))}
          />
          <small id={`${field}-words-hint`} className={wordError ? s.err : undefined}>
            {wordError ?? t('pf.ed.wordsHint')}
          </small>
        </div>
        <div className={s.field}>
          <b>{t('pf.ed.categories')}</b>
          <Chips label={t('pf.ed.categories')}>
            {categories.map((c) => (
              <Chip key={c} pressed={draft.categories.includes(c)} disabled={draft.categories.length >= MAX_CATEGORIES} onClick={() => toggleCategory(c)}>
                {catalog.categories[c] ? lab('categories', c) : catalog.themes[c] ? t('pf.ed.theme', lab('themes', c)) : c}
              </Chip>
            ))}
          </Chips>
        </div>
        <SectionHeader title={t('pf.ed.items', AI_LABEL[context.ai])} sub={t('pf.ed.itemsSub')} />
        <SearchField label={t('pf.ed.search')} placeholder={t('pf.ed.search')} value={query} onChange={setQuery} grow />
        {items.length ? (
          <ul className={s.choices}>
            {items.map((i) => (
              <li key={i.id}>
                <span className={s.itemName}>
                  <b>{i.name}</b>
                  <span className={s.outcome}>
                    <Kind kind={i.kind} label={kind(i.kind)} />
                    <span>~{fmtNum(i.tokens)} tokens</span>
                    <span>{outcome(i)}</span>
                  </span>
                </span>
                {i.pinned || i.hooks ? (
                  <small>{t(i.hooks ? 'pf.ed.hooks' : 'pf.ed.pinned')}</small>
                ) : (
                  <Select
                    label={t('pf.ed.choice', i.name)}
                    value={choiceOf(i)}
                    onChange={(v) => choose(i, v as Choice)}
                    options={[
                      { value: 'profile', label: t('pf.ed.byProfile') },
                      { value: 'on', label: t('pf.ed.alwaysOn') },
                      { value: 'stored', label: t('pf.ed.alwaysStored') },
                    ]}
                  />
                )}
                {i.tools && !i.pinned && choiceOf(i) !== 'stored' && <ToolChoice item={{ ...i, tools: i.tools }} chosen={draft.tools?.[toolKey(i) ?? ''] ?? null} onChange={(list) => chooseTools(i, list)} />}
              </li>
            ))}
          </ul>
        ) : (
          <Note>{t(query.trim() ? 'pf.ed.noMatch' : 'pf.ed.noItems')}</Note>
        )}
        {unmeasured && (
          <Banner
            icon="info"
            action={
              <Button small icon="copy" onClick={() => void a.copy(MEASURE)}>
                {t('pf.copy')}
              </Button>
            }
          >
            {t('pf.ed.toolsMeasure')} <code>{MEASURE}</code>
          </Banner>
        )}
        {!context.toolFilter && connectors.length > 0 && <Note>{t('pf.ed.toolsNoFilter', AI_LABEL[context.ai])}</Note>}
      </form>
      <aside className={s.side} aria-label={t('pf.ed.effect')}>
        <h3>{t('pf.ed.effectIn', AI_LABEL[context.ai])}</h3>
        {reading && !change ? (
          <Loading>{t('pf.ed.reading')}</Loading>
        ) : change ? (
          <>
            <dl aria-busy={reading || undefined}>
              <dt>{t('pf.ed.after')}</dt>
              <dd>~{fmtNum(change.total)}</dd>
              <dt>{t('pf.ed.now')}</dt>
              <dd>~{fmtNum(context.total)}</dd>
              <dt>{t('pf.ed.enable')}</dt>
              <dd>{fmtNum(change.enable.length)}</dd>
              <dt>{t('pf.ed.store')}</dt>
              <dd>{fmtNum(change.store.length)}</dd>
            </dl>
            <WholeNotes change={change} />
            {change.budget !== null && change.total > change.budget && <p className={s.over}>{t('pf.over', fmtNum(change.total - change.budget))}</p>}
          </>
        ) : (
          <p className={s.loading}>{t('pf.ed.noEffect')}</p>
        )}
        <Note>{t('pf.ed.onlySaves')}</Note>
        <ActionsRow>
          <Button variant="pri" disabled={!ready || saving} aria-busy={saving || undefined} aria-describedby={`${field}-why`} onClick={() => void save()}>
            {t('pf.ed.save')}
          </Button>
          <Button onClick={onClose}>{t('a.cancel')}</Button>
        </ActionsRow>
        <p id={`${field}-why`} role="status" className={refused ? s.over : s.loading}>
          {refused ?? (ready ? '' : (missing ?? idError ?? wordError ?? toolError))}
        </p>
      </aside>
    </div>
  )
}
