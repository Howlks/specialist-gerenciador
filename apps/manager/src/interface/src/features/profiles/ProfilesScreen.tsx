// "Perfis" (manager/profiles-screen.md): what each AI on this computer loads in every conversation, the limit the user set,
// the profiles and the items. Every number and every plan is the agent's, over the context controller: the screen only
// shows them and asks for the confirmation.
import { useEffect, useId, useState } from 'react'
import type { Ai, AiContextView, ContextItemView, ProfileDraft, ProfileView, ProfilesView } from '../../../../shared/types'
import { Kind, Pill, Tag, type Tone } from '../../components/Badges'
import { ActionsRow, Banner, Card, Empty, Note, SectionHeader, Tile, Tiles } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { NumberField } from '../../components/Field'
import { Switch } from '../../components/Switch'
import { Tabs } from '../../components/Tabs'
import { AI_LABEL } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { TopBar } from '../shell/TopBar'
import { ProfileEditor } from './ProfileEditor'
import { useKindLabel } from './parts'
import s from './Profiles.module.css'

/** How many items show before "Mostrar tudo". */
const HEAVIEST = 12

export function ProfilesTop() {
  const { t } = useI18n()
  const a = useActions()
  return (
    <TopBar
      title={t('nav.profiles')}
      sub={t('pf.sub')}
      actions={
        <Button icon="refresh" onClick={() => void a.loadProfiles()}>
          {t('pf.refresh')}
        </Button>
      }
    />
  )
}


export function ProfilesBody() {
  const { t } = useI18n()
  const a = useActions()
  const view = useUi((st) => st.profiles)
  const failed = useUi((st) => st.profilesError)
  const entries = useUi((st) => st.scan.entries)
  const [picked, setPicked] = useState<Ai | null>(null)
  const [editing, setEditing] = useState<{ draft: ProfileDraft; isNew: boolean } | null>(null)
  const { loadProfiles } = a
  // Read on opening, and again whenever a scan brings another list: a job that ended, an item switched in Installed (R18).
  useEffect(() => void loadProfiles(), [loadProfiles, entries])

  if (!view)
    return failed ? (
      <Empty title={t('pf.error')}>
        <p>{t('pf.errorSub')}</p>
        <Button onClick={() => void loadProfiles()}>{t('pf.retry')}</Button>
      </Empty>
    ) : (
      <Empty title={t('pf.loading')}>
        <p>{t('pf.loadingSub')}</p>
      </Empty>
    )
  const now = view.ais.find((x) => x.ai === picked) ?? view.ais[0]
  if (!now)
    return (
      <Empty title={t('pf.noAi')}>
        <p>{t('pf.noAiSub')}</p>
      </Empty>
    )
  return (
    <>
      {failed && (
        <Banner tone="warn" icon="alert" alert>
          {t('pf.errorSub')}
        </Banner>
      )}
      {view.error && (
        <Banner tone="bad" icon="alert" alert>
          {t('pf.unreadable', view.error)}
        </Banner>
      )}
      {view.ais.length > 1 && <Tabs label={t('pf.tabs')} tabs={view.ais.map((x) => ({ id: x.ai, label: AI_LABEL[x.ai] }))} active={now.ai} onPick={setPicked} idPrefix="pf-tab-" panelId="pf-panel" />}
      <div id="pf-panel" className={s.panel} {...(view.ais.length > 1 ? { role: 'tabpanel', 'aria-labelledby': `pf-tab-${now.ai}` } : {})}>
        {editing ? (
          <ProfileEditor key={editing.draft.id || 'new'} context={now} view={view} draft={editing.draft} isNew={editing.isNew} onClose={() => setEditing(null)} />
        ) : (
          <>
            <Weight key={now.ai} context={now} view={view} />
            <Advice context={now} />
            <ProfileList context={now} view={view} onEdit={(draft, isNew) => setEditing({ draft, isNew })} />
            <Items context={now} locked={!!view.error} />
          </>
        )}
      </div>
    </>
  )
}

/** What loads in every conversation, against the limit, with the active profile and the way back (R3, R5, R17). */
function Weight({ context, view }: { context: AiContextView; view: ProfilesView }) {
  const { t, fmtNum } = useI18n()
  const a = useActions()
  const [limit, setLimit] = useState(context.budget ? String(context.budget) : '')
  const [saving, setSaving] = useState(false)
  const hint = useId()
  const active = view.profiles.find((p) => p.id === context.profile)
  const { total, budget } = context
  const over = budget !== null && total > budget
  const value = limit.trim() === '' ? null : Number(limit)
  const valid = value === null || (Number.isSafeInteger(value) && value > 0)
  async function save() {
    setSaving(true)
    await a.saveBudget(context.ai, value)
    setSaving(false)
  }
  return (
    <>
      <Tiles>
        <Tile label={t('pf.always')} value={`~${fmtNum(total)}`} sub={t('pf.alwaysSub')} />
        <Tile label={t('pf.library')} value={`~${fmtNum(context.library.tokens)}`} sub={t('pf.librarySub', context.library.items)} />
        <Tile label={t('pf.active')} value={context.profile ? (active?.name ?? context.profile) : t('pf.none')} sub={context.profile ? t('pf.activeSub') : t('pf.noneSub')} />
        <Tile label={t('pf.limit')} value={budget === null ? t('pf.none') : fmtNum(budget)} sub={budget === null ? t('pf.limitNone') : over ? t('pf.over', fmtNum(total - budget)) : t('pf.under', fmtNum(budget - total))} />
      </Tiles>
      {context.profile && (
        <Banner
          tone="copper"
          icon="layers"
          action={
            <Button small onClick={() => void a.askProfile({ mode: 'restore', ai: context.ai })}>
              {t('pf.back')}
            </Button>
          }
        >
          {t('pf.activeNote', active?.name ?? context.profile, AI_LABEL[context.ai])}
        </Banner>
      )}
      <Card className={s.limit}>
        <div className={s.limitText}>
          <b>{t('pf.limitTitle')}</b>
          <small id={hint}>{valid ? t('pf.limitHint') : t('pf.limitBad')}</small>
        </div>
        {budget !== null && (
          <div className={s.meter} role="img" aria-label={t('pf.meter', fmtNum(total), fmtNum(budget))}>
            <i data-over={over || undefined} style={{ width: `${Math.min(100, (total / budget) * 100)}%` }} />
          </div>
        )}
        <form
          className={s.limitForm}
          onSubmit={(e) => {
            e.preventDefault()
            if (valid && value !== budget) void save()
          }}
        >
          <NumberField label={t('pf.limitField', AI_LABEL[context.ai])} value={limit} onChange={setLimit} placeholder={t('pf.none')} invalid={!valid} describedBy={hint} />
          <Button small type="submit" disabled={!valid || value === budget || saving || !!view.error} aria-busy={saving || undefined}>
            {t('pf.save')}
          </Button>
        </form>
      </Card>
    </>
  )
}

/** Where the AI can be lighter, in the controller's words, with the command to copy (R4). */
function Advice({ context }: { context: AiContextView }) {
  const { t, fmtNum } = useI18n()
  const a = useActions()
  if (!context.advice.length) return null
  return (
    <>
      <SectionHeader title={t('pf.advice')} sub={t('pf.adviceSub')} />
      <ul className={s.advice}>
        {context.advice.map((r) => (
          <li key={r.text}>
            <span>{r.text}</span>
            {r.savings > 0 && <b>{t('pf.savesShort', fmtNum(r.savings))}</b>}
            {r.command && (
              <span className={s.command}>
                <code>{r.command}</code>
                <Button small icon="copy" aria-label={t('pf.copyCommand', r.command)} onClick={() => void a.copy(r.command!)}>
                  {t('pf.copy')}
                </Button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

const EMPTY: ProfileDraft = { id: '', name: '', description: '', keywords: [], categories: [], include: [], exclude: [], tools: {} }
const draftOf = ({ id, name, description, keywords, categories, include, exclude, tools }: ProfileView): ProfileDraft => ({ id, name, description, keywords, categories, include, exclude, tools })

function ProfileList({ context, view, onEdit }: { context: AiContextView; view: ProfilesView; onEdit: (draft: ProfileDraft, isNew: boolean) => void }) {
  const { t, fmtNum } = useI18n()
  const a = useActions()
  const busy = useUi((st) => st.jobs.some((j) => (j.kind === 'profile' || j.kind === 'restore') && ['queued', 'running', 'waiting'].includes(j.state)))
  // The user's own first, then the defaults in the catalog's order.
  const list = [...view.profiles].sort((x, y) => Number(y.origin === 'yours') - Number(x.origin === 'yours'))
  return (
    <>
      <SectionHeader
        title={t('pf.profiles')}
        sub={t('pf.profilesSub')}
        action={
          <Button small icon="spark" disabled={!!view.error} onClick={() => onEdit(EMPTY, true)}>
            {t('pf.new')}
          </Button>
        }
      />
      <ul className={s.cards}>
        {list.map((p) => {
          const here = p.by[context.ai]
          const active = p.activeIn.includes(context.ai)
          return (
            <li key={p.id} className={s.profile} data-active={active || undefined}>
              <h3>
                {p.name}
                {active && <Tag tone="official">{t('pf.isActive')}</Tag>}
                {p.origin !== 'default' && <Tag>{t(p.origin === 'yours' ? 'pf.yours' : 'pf.changed')}</Tag>}
              </h3>
              <p>{p.description}</p>
              {here && (
                <p className={s.effect}>
                  {t('pf.staysOn', here.on)} · {here.savings > 0 ? t('pf.saves', fmtNum(here.savings)) : here.savings < 0 ? t('pf.adds', fmtNum(-here.savings)) : t('pf.same')}
                </p>
              )}
              <ActionsRow>
                <Button variant="pri" small disabled={busy} aria-label={t('a.named', t(active ? 'pf.applyAgain' : 'pf.apply'), p.name)} onClick={() => void a.askProfile({ mode: 'apply', ai: context.ai, id: p.id })}>
                  {t(active ? 'pf.applyAgain' : 'pf.apply')}
                </Button>
                <Button small disabled={!!view.error} aria-label={t('a.named', t('pf.edit'), p.name)} onClick={() => onEdit(draftOf(p), false)}>
                  {t('pf.edit')}
                </Button>
                {p.origin !== 'default' && (
                  <Button variant="ghost" small disabled={!!view.error} aria-label={t('a.named', t(p.origin === 'yours' ? 'pf.delete' : 'pf.reset'), p.name)} onClick={() => a.askProfileDelete(p.id)}>
                    {t(p.origin === 'yours' ? 'pf.delete' : 'pf.reset')}
                  </Button>
                )}
              </ActionsRow>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** An item's state, the same words as the terminal's `context`. */
function useItemState() {
  const { t } = useI18n()
  return (i: ContextItemView): { tone: Tone; label: string } =>
    i.stored ? { tone: 'off', label: t('pf.st.stored') } : !i.enabled ? { tone: 'off', label: t('pf.st.off') } : i.pinned || i.hooks || !i.manageable ? { tone: 'ok', label: t('pf.st.always') } : { tone: 'ok', label: t('pf.st.on') }
}

/** Everything the AI loads, the heaviest first, with "Sempre ligado" (R3, R12). */
function Items({ context, locked }: { context: AiContextView; locked: boolean }) {
  const { t, fmtNum } = useI18n()
  const a = useActions()
  const kind = useKindLabel()
  const state = useItemState()
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const weighed = context.items.filter((i) => i.tokens > 0 || i.stored)
  const list = all ? context.items : weighed.slice(0, HEAVIEST)
  const rest = context.items.length - list.length
  if (!context.items.length) return null
  async function pin(i: ContextItemView) {
    setBusy(i.id)
    await a.pinItem(i.name, !i.pinned)
    setBusy(null)
  }
  return (
    <>
      <SectionHeader title={t('pf.items', AI_LABEL[context.ai])} sub={t('pf.itemsSub')} />
      <div className={s.items} role="table" aria-label={t('pf.items', AI_LABEL[context.ai])}>
        <div role="row" className={s.itemsHead}>
          <span role="columnheader">{t('pf.col.item')}</span>
          <span role="columnheader">{t('pf.col.state')}</span>
          <span role="columnheader">{t('pf.col.tokens')}</span>
          <span role="columnheader">{t('pf.col.pin')}</span>
        </div>
        {list.map((i) => {
          const st = state(i)
          return (
            <div role="row" key={i.id}>
              <span role="cell" className={s.itemName}>
                <b>{i.name}</b>
                <small>
                  <Kind kind={i.kind} label={kind(i.kind)} />
                  {i.reason && <span title={i.reason}>{i.reason}</span>}
                </small>
              </span>
              <span role="cell">
                <Pill tone={st.tone}>{st.label}</Pill>
              </span>
              <span role="cell" className={s.tokens} title={i.estimated ? t('d.estimateTip') : undefined}>
                ~{fmtNum(i.tokens)}
              </span>
              <span role="cell" className={s.pin}>
                {i.manageable && !i.hooks ? <Switch checked={!!i.pinned} busy={busy === i.id || locked} label={t('pf.pin', i.name)} onChange={() => void pin(i)} /> : <small>{t(i.hooks ? 'pf.hooks' : 'pf.fixed')}</small>}
              </span>
            </div>
          )
        })}
      </div>
      {(rest > 0 || all) && context.items.length > HEAVIEST && (
        <ActionsRow>
          <Button small onClick={() => setAll(!all)}>
            {all ? t('pf.showLess') : t('pf.showAll', context.items.length)}
          </Button>
        </ActionsRow>
      )}
      <Note>{t('pf.itemsNote')}</Note>
    </>
  )
}

