// No test starts a real AI program of the computer it runs on (operations/no-real-ai-in-tests.md). The app looks for `claude`
// in the PATH and also in the usual folders of the system (`buildPath`, in the manager's exec.ts), so taking a folder out of
// the PATH does not hide it: a stand-in comes first. `no-real-ai.ts`, the `globalSetup` of core, cli and manager, puts these
// in the PATH every test inherits; a test that builds its own PATH starts it with `standIns()`, and with `nodeFolder()` when
// it needs `node`, because npm keeps the real `claude` in the same folder as the real node.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

/** The commands of the eight AIs, and `code`, which opens VS Code. */
export const AI_PROGRAMS = ['claude', 'codex', 'cursor', 'cursor-agent', 'gemini', 'opencode', 'agy', 'antigravity', 'copilot', 'devin', 'windsurf', 'code'] as const

const WINDOWS = process.platform === 'win32'
/** The folder `no-real-ai.ts` made for this run. */
const ROOT = 'SA_TEST_PROGRAMS'

/** With SA_TEST_AI_CALLS=<file>, a stand-in writes down how it was called. It always ends with 1, as a program that failed. */
const CMD = [
  '@if not defined SA_TEST_AI_CALLS exit /b 1',
  '@>>"%SA_TEST_AI_CALLS%" echo %~n0 %* ; cwd=%CD% ; CLAUDE_CONFIG_DIR=[%CLAUDE_CONFIG_DIR%]',
  '@exit /b 1',
  '',
].join('\r\n')
const SH = [
  '#!/bin/sh',
  '[ -n "$SA_TEST_AI_CALLS" ] && echo "${0##*/} $* ; cwd=$PWD ; CLAUDE_CONFIG_DIR=[$CLAUDE_CONFIG_DIR]" >> "$SA_TEST_AI_CALLS"',
  'exit 1',
  '',
].join('\n')

const program = (folder: string, name: string, cmd: string, sh: string) => writeFileSync(join(folder, WINDOWS ? `${name}.cmd` : name), WINDOWS ? cmd : sh, { mode: 0o755 })

/** Writes the programs in `root` and answers the variables that put them in place of the real ones. */
export function installPrograms(root: string, env: NodeJS.ProcessEnv): Record<string, string> {
  const [ais, node] = [join(root, 'ais'), join(root, 'node')]
  for (const folder of [ais, node]) mkdirSync(folder)
  for (const name of AI_PROGRAMS) program(ais, name, CMD, SH)
  program(node, 'node', `@"${process.execPath}" %*\r\n`, `#!/bin/sh\nexec "${process.execPath}" "$@"\n`)
  // Windows starts a bare name only as .exe, so a .cmd that comes first does not hide a real one: its folder leaves the PATH.
  const rest = (env.PATH ?? '').split(delimiter).filter((folder) => folder && !(WINDOWS && AI_PROGRAMS.some((name) => existsSync(join(folder, `${name}.exe`)))))
  const out: Record<string, string> = { [ROOT]: root, PATH: [ais, ...rest].join(delimiter) }
  if (!WINDOWS) {
    // The app asks the login shell for its PATH and puts it first, and a login shell may build one of its own.
    writeFileSync(join(root, 'shell'), '#!/bin/sh\nexec /bin/sh -c "$2"\n', { mode: 0o755 })
    out.SHELL = join(root, 'shell')
  }
  return out
}

function folder(name: string): string {
  const root = process.env[ROOT]
  if (!root) throw new Error('packages/core/test/no-real-ai.ts did not run: it goes in the globalSetup of the vitest.config.ts')
  return join(root, name)
}

/** The folder of the stand-ins: first in any PATH a test builds. */
export const standIns = () => folder('ais')

/** A folder with `node` and nothing else. */
export const nodeFolder = () => folder('node')
