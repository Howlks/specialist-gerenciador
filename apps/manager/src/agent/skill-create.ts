// The "Criar" screen in the agent (spec manager/create-skill-screen.md R1 to R4): the same core functions as `skill create`
// (prepareSkill, skillTargets, saveSkillTo) over the agent's home folder. The window sends answers and AI names, never
// a path.
import { join } from 'node:path'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { SkillDraftError, parseAnswers, prepareSkill, saveSkillTo } from '@specialist-agent/core/node/skill-draft'
import { type SkillDestination, skillTargets } from '@specialist-agent/core/node/skill-targets'
import { AIS, type Ai } from 'specialist-context'
import type { SkillAnswers, SkillCreateError, SkillCreateResult, SkillPreview, SkillTo } from '../shared/types.ts'
import type { Ctx } from './env.ts'

/** The answers by `skill create --from`'s strict schema (core/create-skill.md R13), or null: the call then answers 400. */
export function readSkillAnswers(v: unknown): SkillAnswers | null {
  const r = parseAnswers(JSON.stringify(v ?? null))
  return r.ok ? r.answers : null
}

/** `{ ais }` with known AI names, each once, and nothing else; or null. */
export function readSkillTo(v: unknown): SkillTo | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const ais = o.ais
  if (!Array.isArray(ais) || Object.keys(o).some((k) => k !== 'ais')) return null
  if (!ais.every((a) => AIS.includes(a as Ai)) || new Set(ais).size !== ais.length) return null
  return { ais: ais as Ai[] }
}

export function createSkillMaker(ctx: Pick<Ctx, 'home' | 'env' | 'os'>) {
  const env = { home: ctx.home, project: null, env: ctx.env, os: ctx.os }
  const tilde = (p: string) => homeTilde(p, ctx.home)

  /** The AIs present and the folders of the chosen ones (core/create-skill.md R12, R3 here), or why there are none. */
  function destinations(to: SkillTo): { present: Ai[]; list: SkillDestination[] | SkillCreateError } {
    const all = skillTargets('all', env).destinations
    const present = AIS.filter((ai) => all.some((d) => d.ais.includes(ai)))
    if (!to.ais.length) return { present, list: 'no-target' }
    if (to.ais.some((ai) => !present.includes(ai))) return { present, list: 'absent' }
    return { present, list: all.filter((d) => d.ais.some((ai) => to.ais.includes(ai))) }
  }

  /** R2: reads only. */
  function preview(answers: SkillAnswers, to: SkillTo): SkillPreview {
    const draft = prepareSkill(answers)
    const { present, list } = destinations(to)
    const files = draft.text && typeof list !== 'string' ? list.map((d) => tilde(join(d.folder, answers.name.trim(), 'SKILL.md'))) : []
    return { ...draft, present, files }
  }

  /** R4: all or none, never replacing; the draft is prepared again inside `saveSkillTo`. */
  function create(answers: SkillAnswers, to: SkillTo): SkillCreateResult {
    const { list } = destinations(to)
    if (typeof list === 'string') return { ok: false, error: list, paths: [] }
    try {
      return { ok: true, files: saveSkillTo(list, answers).map(tilde) }
    } catch (e) {
      if (e instanceof SkillDraftError) return { ok: false, error: e.code, paths: e.paths.map(tilde) }
      throw e
    }
  }

  return { preview, create }
}
