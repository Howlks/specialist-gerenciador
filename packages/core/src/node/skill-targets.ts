// Where `skill create --ai` writes (spec core/create-skill.md R12): each AI's own skills folder, with the paths of the
// specialist-context library (the ones its adapters read and the manager installs into), never a second copy of them.
// Nothing here writes: it only says which folders, and which AIs are on this computer.
import { dirname } from 'node:path'
import {
  AIS,
  claudePaths,
  codexPaths,
  createClaudeAdapter,
  createCodexAdapter,
  createCursorAdapter,
  cursorPaths,
  type Adapter,
  type Ai,
  type Environment,
} from 'specialist-context'
import type { SkillTarget } from './skill-draft.ts'

/** The user's skills folder of each AI: Claude Code's honors CLAUDE_CONFIG_DIR; Codex reads ~/.agents/skills. */
const SKILLS: Record<Ai, (env: Environment) => string> = {
  claude: (env) => claudePaths(env).skills,
  cursor: (env) => cursorPaths(env).skills,
  codex: (env) => codexPaths(env).skills,
}

const ADAPTER: Record<Ai, (env: Environment) => Adapter> = { claude: createClaudeAdapter, cursor: createCursorAdapter, codex: createCodexAdapter }

/**
 * Each AI's project skills folder has the layout of its user one with the project as home and no environment variable:
 * `.claude/skills`, `.cursor/skills` and `.agents/skills`, the folders the library's adapters read in a project.
 */
const projectEnv = (env: Environment, project: string): Environment => ({ ...env, home: project, project, env: {} })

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
  const present = wanted.filter((ai) => ADAPTER[ai](env).present())
  const absent = asked === 'all' ? [] : wanted.filter((ai) => !present.includes(ai))
  const from = project && env.project ? projectEnv(env, env.project) : env
  const destinations: SkillDestination[] = []
  for (const ai of present) {
    const folder = SKILLS[ai](from)
    const same = destinations.find((d) => d.folder === folder)
    if (same) same.ais.push(ai)
    else destinations.push({ ais: [ai], folder, base: dirname(dirname(folder)) })
  }
  return { destinations, absent }
}
