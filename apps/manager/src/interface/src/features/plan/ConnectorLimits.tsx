// The limits of the connectors of a plan (install-plan-and-advanced-use.md R24): the person picks the addresses, the folders
// and the variables, or reads why this computer has none.
import { useId, useState } from 'react'
import { LIMIT_PROBLEMS, type LimitProblem, type Limits, NO_LIMITS_OPEN, splitList } from '@specialist-agent/core/sandbox'
import type { PlanLimits } from '../../../../shared/limits'
import { Note } from '../../components/Blocks'
import { useActions, useI18n } from '../../state/context'
import s from './Plan.module.css'

const LISTS = ['network', 'folders', 'env'] as const
type List = (typeof LISTS)[number]
const EXAMPLE: Record<List, string> = { network: 'api.github.com, localhost:8188', folders: '~/projects/site', env: 'GITHUB_TOKEN' }
const listOf = ({ code }: LimitProblem): List => (['network', 'port', 'localhost'].includes(code) ? 'network' : ['env', 'reserved'].includes(code) ? 'env' : 'folders')

export function ConnectorLimits({ view, limits }: { view: PlanLimits; limits: Limits | null }) {
  const { t, lang } = useI18n()
  if (view.why) return <Note icon="info">{t('lim.none', view.why[lang])}</Note>
  return <Choice problems={view.problems ?? []} limits={limits} />
}

function Choice({ problems, limits }: { problems: LimitProblem[]; limits: Limits | null }) {
  const { t, tl, lang } = useI18n()
  const { planLimits } = useActions()
  const id = useId()
  const [typed, setTyped] = useState<Record<List, string>>(() => ({ network: '', folders: '', env: '', ...(limits && Object.fromEntries(LISTS.map((k) => [k, limits[k].join(', ')]))) }))
  const read = (from: Record<List, string>): Limits => ({ network: splitList(from.network), folders: splitList(from.folders), env: splitList(from.env) })
  const change = (list: List, text: string) => {
    const next = { ...typed, [list]: text }
    setTyped(next)
    planLimits(read(next))
  }
  return (
    <fieldset className={s.limits}>
      <legend>{t('lim.title')}</legend>
      <label className={s.limitsOn}>
        <input type="checkbox" checked={!!limits} aria-describedby={`${id}-sub`} onChange={(e) => planLimits(e.currentTarget.checked ? { ...NO_LIMITS_OPEN, ...read(typed) } : null)} />
        {t('lim.on')}
      </label>
      <small id={`${id}-sub`}>{t(limits ? 'lim.subOn' : 'lim.subOff')}</small>
      {limits &&
        LISTS.map((list) => {
          const bad = problems.filter((p) => listOf(p) === list)
          return (
            <div key={list} className={s.limit}>
              <label htmlFor={`${id}-${list}`}>{tl(`lim.${list}`)}</label>
              <input id={`${id}-${list}`} type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder={EXAMPLE[list]} value={typed[list]} aria-invalid={bad.length > 0 || undefined} aria-describedby={`${id}-${list}-hint`} onChange={(e) => change(list, e.target.value)} />
              <small id={`${id}-${list}-hint`} aria-live="polite">
                {bad.length ? bad.map((p) => <b key={p.code + p.value}>{`${p.value}: ${LIMIT_PROBLEMS[p.code][lang]}.`}</b>) : tl(`lim.${list}Hint`)}
              </small>
            </div>
          )
        })}
    </fieldset>
  )
}
