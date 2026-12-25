// The "Criar" screen in the agent (spec manager/create-skill-screen.md R1 to R4, R6): the same core functions as `skill create`
// (prepareSkill, skillTargets, saveSkillTo) over the agent's home folder. The window sends answers, AI names and the id of a
// project folder the agent itself picked in its own dialog, never a path.
import { randomBytes } from 'node:crypto'
import { isAbsolute, join, resolve } from 'node:path'
import { INSTALL_AIS } from '@specialist-agent/core/ais'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { SkillDraftError, parseAnswers, prepareSkill, saveSkillTo } from '@specialist-agent/core/node/skill-draft'
import { type SkillDestination, skillTargets } from '@specialist-agent/core/node/skill-targets'
import type { Ai } from 'specialist-context'
import type { SkillAnswers, SkillCreateError, SkillCreateResult, SkillPreview, SkillProject, SkillTo } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { isDir } from './files.ts'

/** The id of a picked project folder: 16 hex characters, never a path. */
const PROJECT_ID = /^[0-9a-f]{16}$/
/** Project folders kept by id while the agent runs; the oldest goes first. */
const PROJECTS_MAX = 20

/** The answers by `skill create --from`'s strict schema (core/create-skill.md R13), or null: the call then answers 400. */
export function readSkillAnswers(v: unknown): SkillAnswers | null {
  const r = parseAnswers(JSON.stringify(v ?? null))
  return r.ok ? r.answers : null
}

/** `{ ais }` with known AI names, each once, and an optional project id; nothing else; or null. */
export function readSkillTo(v: unknown): SkillTo | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const { ais, project } = o
  if (!Array.isArray(ais) || Object.keys(o).some((k) => k !== 'ais' && k !== 'project')) return null
  if (!ais.every((a) => INSTALL_AIS.includes(a as Ai)) || new Set(ais).size !== ais.length) return null
  if (project === undefined) return { ais: ais as Ai[] }
  if (typeof project !== 'string' || !PROJECT_ID.test(project)) return null
  return { ais: ais as Ai[], project }
}

export function createSkillMaker(ctx: Pick<Ctx, 'home' | 'env' | 'os'>) {
  const env = { home: ctx.home, project: null, env: ctx.env, os: ctx.os }
  const tilde = (p: string) => homeTilde(p, ctx.home)
  const projects = new Map<string, string>()

  /**
   * R6: keeps a folder the agent's own dialog gave, normalized, if it is an absolute path of a folder; returns its id and
   * how it shows. The save only creates folders inside it (`base`, core/create-skill.md R12).
   */
  function keepProject(picked: string | null): SkillProject | null {
    if (!picked || !isAbsolute(picked)) return null
    const folder = resolve(picked)
    if (!isDir(folder)) return null
    const id = randomBytes(8).toString('hex')
    projects.set(id, folder)
    while (projects.size > PROJECTS_MAX) projects.delete(projects.keys().next().value!)
    return { id, shown: tilde(folder) }
  }

  /** The AIs present and the folders of the chosen ones (core/create-skill.md R12, R3 and R6 here), or why there are none. */
  function destinations(to: SkillTo): { present: Ai[]; project: string | null; list: SkillDestination[] | SkillCreateError } {
    const folder = to.project === undefined ? null : (projects.get(to.project) ?? null)
    const all = skillTargets('all', folder ? { ...env, project: folder } : env, { project: !!folder }).destinations
    const present = INSTALL_AIS.filter((ai) => all.some((d) => d.ais.includes(ai)))
    const project = folder && tilde(folder)
    if (to.project !== undefined && !folder) return { present, project, list: 'no-project' }
    if (!to.ais.length) return { present, project, list: 'no-target' }
    if (to.ais.some((ai) => !present.includes(ai))) return { present, project, list: 'absent' }
    return { present, project, list: all.filter((d) => d.ais.some((ai) => to.ais.includes(ai))) }
  }

  /** R2: reads only. */
  function preview(answers: SkillAnswers, to: SkillTo): SkillPreview {
    const draft = prepareSkill(answers)
    const { present, project, list } = destinations(to)
    const files = draft.text && typeof list !== 'string' ? list.map((d) => tilde(join(d.folder, answers.name.trim(), 'SKILL.md'))) : []
    return { ...draft, present, files, project }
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

  return { preview, create, keepProject }
}
