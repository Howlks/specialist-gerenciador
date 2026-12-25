// The folders of a sandboxed connector, checked on the disk (`core/sandboxed-connector.md` R3).
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join, parse, relative, resolve } from 'node:path'
import { checkEnv, checkNetwork, type LimitProblem, type Limits } from '../sandbox.ts'

/** Inside a system folder there are devices, sockets and other programs' memory: a bind there would open more than files. */
const SYSTEM = ['/proc', '/sys', '/dev', '/run', '/etc', '/boot']
/** Every program of the computer leaves sockets here. A folder inside is fine. */
const SHARED = ['/tmp', '/var/tmp']

/** `child` is `parent` or is inside it. */
export function isInside(parent: string, child: string): boolean {
  const r = relative(parent, child)
  return r === '' || (r !== '..' && !r.startsWith('../') && !r.startsWith('..\\') && !isAbsolute(r))
}

const real = (path: string): string | null => {
  try {
    return realpathSync(path)
  } catch {
    return null
  }
}

export interface FolderRules {
  home?: string
  /** Files and folders that hold the limits or apply them: no list may contain one or be inside one. */
  protect?: readonly string[]
  /**
   * The launcher takes only the real path: the plan already resolved it, and a link swapped after the yes
   * would open another folder.
   */
  exact?: boolean
}

/** The real paths, and every problem of the list at once. */
export function checkFolders(list: readonly string[], { home = homedir(), protect = [], exact = false }: FolderRules = {}): { folders: string[]; problems: LimitProblem[] } {
  const folders: string[] = []
  const problems: LimitProblem[] = []
  const realHome = real(home) ?? home
  const guarded = protect.map((p) => real(p) ?? resolve(p))
  for (const value of list) {
    const typed = resolve(value === '~' ? home : /^~[\\/]/.test(value) ? join(home, value.slice(2)) : value)
    const path = real(typed)
    const bad = (code: LimitProblem['code']) => problems.push({ code, value })
    if (!path || !statSync(path).isDirectory()) bad('missing')
    else if (exact && path !== typed) bad('link')
    else if (parse(path).root === path) bad('root')
    else if (isInside(path, realHome)) bad('home')
    else if (SHARED.includes(path) || SYSTEM.some((s) => isInside(s, path))) bad('system')
    else if (guarded.some((g) => isInside(path, g) || isInside(g, path))) bad('protected')
    else if (path.includes(',')) bad('comma')
    // The launcher reads the list back without the blanks around each path: it would open another folder.
    else if (path !== path.trim()) bad('space')
    else if (!folders.includes(path)) folders.push(path)
  }
  return { folders, problems }
}

/** The three lists as they are used, and every problem at once (R5). */
export function checkLimits(asked: Limits, rules?: FolderRules): { limits: Limits; problems: LimitProblem[] } {
  const network = asked.network.map((x) => x.toLowerCase())
  const { folders, problems } = checkFolders(asked.folders, rules)
  return { limits: { network, folders, env: asked.env }, problems: [...checkNetwork(network), ...problems, ...checkEnv(asked.env)] }
}

/**
 * Sockets of running programs inside the folders, from `/proc/net/unix`. A network namespace does not close a socket that
 * has a path, so a program with the folder could talk to whoever listens there.
 */
export function socketsIn(folders: readonly string[], table: () => string = () => readFileSync('/proc/net/unix', 'utf8')): string[] {
  if (!folders.length) return []
  const paths = table().split('\n').slice(1).flatMap((l) => /^(?:\S+\s+){7}(\/.*)$/.exec(l.trimStart())?.[1] ?? [])
  return [...new Set(paths)].filter((p) => folders.some((f) => isInside(f, real(p) ?? p)))
}
