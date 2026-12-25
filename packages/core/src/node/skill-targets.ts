// Where `skill create --ai` writes (spec core/create-skill.md R12): each AI's own skills folder, with the paths of the
// specialist-context library (the ones its adapters read and the manager installs into), never a second copy of them.
// Nothing here writes: it only says which folders, and which AIs are on this computer.
import { dirname } from 'node:path'
import {
  AIS,
  claudePaths,
  codexPaths,
  cursorPaths,
  type Ai,
  type Environment,
} from 'specialist-context'
import { adapterOf } from './context-controller.ts'
import type { SkillTarget } from './skill-draft.ts'

/** The skills folder of the AIs with paths of their own: Claude Code's honors CLAUDE_CONFIG_DIR; Codex reads ~/.agents/skills. */
const SKILLS: Partial<Record<Ai, (env: Environment) => string>> = {
  claude: (env) => claudePaths(env).skills,
  cursor: (env) => cursorPaths(env).skills,
  codex: (env) => codexPaths(env).skills,
}

/**
 * For those three, the project skills folder has the layout of its user one with the project as home and no environment variable:
 * `.claude/skills`, `.cursor/skills` and `.agents/skills`, the folders the library's adapters read in a project.
 */
const projectEnv = (env: Environment, project: string): Environment => ({ ...env, home: project, project, env: {} })

/** Where a new skill of the AI goes; the others say it themselves (`itemFolders`, the first folder). */
function skillsFolder(ai: Ai, env: Environment, project: boolean): string {
  const own = SKILLS[ai]
  if (own) return own(project && env.project ? projectEnv(env, env.project) : env)
  return adapterOf(ai, env).itemFolders!('skill', project && env.project ? 'project' : 'user')[0]!
}

export interface SkillDestination extends SkillTarget {
  /** The AIs that read this folder (two AIs can share one). */
  ais: Ai[]
  base: string
}

export interface SkillTargets {
  destinations: SkillDestination[]
  /** AIs asked by name that are not on this computer (their configuration folder does not exist). */
  absent: Ai[]
}

/**
 * The skills folders of `--ai` (R12): one AI by name, or `all` for every AI on this computer. With `project`, the
 * folders of `env.project` instead of the user's. The `base` of each one is the folder two levels up (the home, the
 * project or the folder above CLAUDE_CONFIG_DIR): the save creates the AI's folder and its `skills` folder when missing,
 * never anything above them. Two AIs on the same folder get one destination.
 */
export function skillTargets(asked: Ai | 'all', env: Environment, { project = false }: { project?: boolean } = {}): SkillTargets {
  const wanted = asked === 'all' ? [...AIS] : [asked]
  const present = wanted.filter((ai) => adapterOf(ai, env).present())
  const absent = asked === 'all' ? [] : wanted.filter((ai) => !present.includes(ai))
  const destinations: SkillDestination[] = []
  for (const ai of present) {
    const folder = skillsFolder(ai, env, project)
    const same = destinations.find((d) => d.folder === folder)
    if (same) same.ais.push(ai)
    else destinations.push({ ais: [ai], folder, base: dirname(dirname(folder)) })
  }
  return { destinations, absent }
}
