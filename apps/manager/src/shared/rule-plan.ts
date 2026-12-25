// When a rule plan can run (core/rules-and-instructions.md R18): the agent checks it and the window enables the button by it.
import type { RulePlanView } from './types.ts'

/** What only leaves an AI out: it has no file for the user's rules, or it does not have the rule to remove. */
const skips = (problem: string) => problem === 'noUserFile' || problem === 'absent'

/** The problems that stop the change in every AI. */
export const ruleStops = <P extends { problem: string }>({ problems }: { problems: readonly P[] }): P[] => problems.filter((p) => !skips(p.problem))

/** Something changes, and nothing stops it. */
export const ruleGoes = (plan: { problems: readonly { problem: string }[]; targets: readonly Pick<RulePlanView['targets'][number], 'action'>[] }): boolean => !ruleStops(plan).length && plan.targets.some((t) => t.action !== 'same')
