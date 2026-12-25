// The rules of an install plan (manager/install-plan-and-advanced-use.md R25): the file each one goes to and its whole text,
// before the button. A rule that does not go in says why in its line of the list, not here.
import { AI_LABEL } from '@specialist-agent/core/ai-recipe'
import { planRuleGoes, ruleStops } from '../../../../shared/rule-plan'
import type { PlanRule } from '../../../../shared/types'
import { showHidden } from '@specialist-agent/core/private-catalog'
import { Banner } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { useActions, useI18n, useUi } from '../../state/context'
import { RuleText, Target } from '../rules/RuleParts'
import s from '../rules/Rules.module.css'

/** Why a rule stays out of the plan, in the window's language; '' when it goes in. */
export function useRuleReason() {
  const { t, tl } = useI18n()
  return (r: PlanRule | undefined): string => {
    if (!r || planRuleGoes(r)) return ''
    if (!r.plan) return tl(`ri.err.${r.error ?? 'unknown'}`, showHidden(r.detail ?? r.id))
    if (r.plan.stops) return t('pol.stops')
    const problem = ruleStops(r.plan)[0] ?? r.plan.problems[0]
    if (problem?.problem === 'noUserFile') return t('plan.ruleProject')
    if (problem) return [tl(`ri.p.${problem.problem}`), problem.file].filter(Boolean).join(' ')
    return t(r.plan.targets.length ? 'ri.same' : 'plan.ruleNoAi')
  }
}

/** The risk seal of a rule, when nothing else in the plan already asks to read the warnings. */
export function RuleRisk({ acked, onAck }: { acked: boolean; onAck: (v: boolean) => void }) {
  const { t } = useI18n()
  return (
    <>
      <Banner tone="bad" icon="alert">
        {t('plan.ruleRisk')}
      </Banner>
      <label className={s.ack}>
        <input type="checkbox" checked={acked} onChange={(e) => onAck(e.currentTarget.checked)} />
        {t('adv.ack')}
      </label>
    </>
  )
}

/** A rule whose text did not come: the rest can go without it, or it gets another try. */
export function RuleRetry({ rules, busy }: { rules: readonly PlanRule[]; busy: boolean }) {
  const { t } = useI18n()
  const { planAgain } = useActions()
  if (!rules.some((r) => r.error === 'network' || r.error === 'status')) return null
  return (
    <Banner tone="warn" icon="alert" action={<Button small disabled={busy} onClick={() => void planAgain()}>{t('rl.retry')}</Button>}>
      {t('plan.ruleRetry')}
    </Banner>
  )
}

export function PlanRules({ rules }: { rules: readonly PlanRule[] }) {
  const { t, tx, fmtNum } = useI18n()
  const byId = useUi((st) => st.byId)
  const going = rules.filter(planRuleGoes)
  if (!going.length) return null
  return (
    <section className={s.planRules} aria-labelledby="plan-rules-h">
      <h3 id="plan-rules-h">{t('plan.rules', going.length)}</h3>
      <p>{t('plan.rulesSub')}</p>
      {going.map(({ id, plan }) => {
        const name = tx(byId[id], 'name') || id
        return (
          <article key={id}>
            <h4>{name}</h4>
            <ul className={s.targets}>
              {plan!.targets.map((x) => (
                <Target key={x.file} target={x} who={x.ais.map((ai) => AI_LABEL[ai as keyof typeof AI_LABEL] ?? ai).join(', ')} />
              ))}
            </ul>
            <div className={s.whole}>
              <small>{t('ri.whole', fmtNum(plan!.tokens ?? 0))}</small>
              <RuleText text={plan!.text ?? ''} label={t('plan.ruleText', name)} />
            </div>
          </article>
        )
      })}
    </section>
  )
}
