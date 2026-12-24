// What the open project says about the profile that fits it (`core/advisor.md` R9): the names in `dependencies` and
// `devDependencies` of its package.json, matched with the profiles' keywords. It reads that one file and nothing else.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { terms, type Profile } from 'specialist-context'

export interface ProjectSignal {
  /** The profile with the most matching dependencies, or null with none or with a tie. */
  profile: Profile | null
  /** The profiles that share the highest count, when more than one does. */
  tie: Profile[]
  /** The dependencies that matched the profile. */
  dependencies: string[]
}

const NONE: ProjectSignal = { profile: null, tie: [], dependencies: [] }

const withoutBom = (s: string) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s)

/** The dependency names of the project, or none: a missing or unreadable file is no signal, not an error. */
export function projectDependencies(project: string | null): string[] {
  if (!project) return []
  try {
    const pkg = JSON.parse(withoutBom(readFileSync(join(project, 'package.json'), 'utf8'))) as Record<string, unknown> | null
    const names = [pkg?.dependencies, pkg?.devDependencies].flatMap((d) => (d && typeof d === 'object' && !Array.isArray(d) ? Object.keys(d) : []))
    return [...new Set(names)]
  } catch {
    return []
  }
}

/** The profile the dependencies point to: one dependency counts once for each profile that has one of its words. */
export function projectSignal(dependencies: readonly string[], profiles: readonly Profile[]): ProjectSignal {
  const rows = profiles.map((profile) => {
    const words = new Set(terms(profile.keywords.join(' ')))
    return { profile, dependencies: dependencies.filter((d) => terms(d).some((t) => words.has(t))) }
  })
  const most = Math.max(0, ...rows.map((r) => r.dependencies.length))
  if (!most) return NONE
  const best = rows.filter((r) => r.dependencies.length === most)
  return best.length > 1 ? { ...NONE, tie: best.map((r) => r.profile) } : { ...best[0]!, tie: [] }
}
