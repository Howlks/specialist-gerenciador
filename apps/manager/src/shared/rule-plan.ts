// When a rule plan can run (core/rules-and-instructions.md R18): the agent checks it and the window enables the button by it.
import type { InstallAi, Plan, PlanRule, RulePlanView } from './types.ts'

/** What only leaves an AI out: it has no file for the user's rules, or it does not have the rule to remove. */
const skips = (problem: string) => problem === 'noUserFile' || problem === 'absent'

/** The problems that stop the change in every AI. */
export const ruleStops = <P extends { problem: string }>({ problems }: { problems: readonly P[] }): P[] => problems.filter((p) => !skips(p.problem))

/** Something changes, and nothing stops it. */
export const ruleGoes = (plan: { problems: readonly { problem: string }[]; targets: readonly Pick<RulePlanView['targets'][number], 'action'>[] }): boolean => !ruleStops(plan).length && plan.targets.some((t) => t.action !== 'same')

/** A rule of an install plan that goes in: the others show as skipped, with the reason, and the rest installs (install-plan-and-advanced-use.md R25). */
export const planRuleGoes = ({ plan }: PlanRule): boolean => !!plan && !plan.stops && ruleGoes(plan)

/**
 * The install plan with its rules planned: `step` writes the one that goes in, where the plan had only a message; one that
 * does not go in is skipped, and no warning speaks of it.
 */
export function withRules<P extends Pick<Plan, 'items' | 'steps' | 'warnings'>>(p: P, rules: PlanRule[], ai: InstallAi, step: (r: PlanRule) => P['steps'][number]): P & { rules: PlanRule[] } {
  const byId = new Map(rules.map((r) => [r.id, r]))
  const out = new Set(rules.filter((r) => !planRuleGoes(r)).map((r) => r.id))
  return {
    ...p,
    items: p.items.map((i) => (byId.has(i.id) ? { ...i, status: out.has(i.id) ? 'skip' : 'install', reason: null, ai } : i)),
    steps: p.steps.flatMap((s) => {
      const r = s.itemId ? byId.get(s.itemId) : undefined
      if (!r) return [s]
      return out.has(r.id) ? [] : s.k === 'header' ? [s, { ...step(r), itemId: r.id }] : []
    }),
    warnings: p.warnings.map((w) => ({ ...w, ids: w.ids.filter((id) => !out.has(id)) })).filter((w) => w.ids.length),
    rules,
  }
}
