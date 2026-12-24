// A program planted in the current folder never runs in place of the one on the PATH (core/cli-install.md R34). The Windows
// case runs in a child process, because a test worker has its own copy of process.env and Windows reads the real one.
import { spawnSync } from 'node:child_process'
import { copyFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { onlyProgramsFromPath } from '../src/program-search.ts'
import { tempFolder } from './temp-folder.ts'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src')

describe('programs come from the PATH, never from the current folder (cli-install R34)', () => {
  it('sets the variable only on Windows', () => {
    const win: NodeJS.ProcessEnv = {}
    const linux: NodeJS.ProcessEnv = {}
    onlyProgramsFromPath('win32', win)
    onlyProgramsFromPath('linux', linux)
    expect(win.NoDefaultCurrentDirectoryInExePath).toBe('1')
    expect(linux).toEqual({})
  })

  it.runIf(process.platform === 'win32')('a git.exe at the root of a cloned repository does not run', { timeout: 60000 }, () => {
    const folder = tempFolder('sa-plant-')
    // Any small program does: `whoami /?` and git never print the same thing.
    copyFileSync(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'whoami.exe'), join(folder, 'git.exe'))
    const script = join(tempFolder('sa-plant-script-'), 'run.mjs')
    writeFileSync(
      script,
      `import { spawnSync } from 'node:child_process'
const git = () => spawnSync('git', ['--version'], { cwd: process.argv[2], encoding: 'utf8' }).stdout
const before = git()
const { onlyProgramsFromPath } = await import(${JSON.stringify(pathToFileURL(join(SRC, 'program-search.ts')).href)})
onlyProgramsFromPath()
const shell = spawnSync('git --version', { cwd: process.argv[2], encoding: 'utf8', shell: true }).stdout
console.log(JSON.stringify({ before, after: git(), shell }))`,
    )
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'nodefaultcurrentdirectoryinexepath'))
    const r = spawnSync(process.execPath, [script, folder], { env, encoding: 'utf8' })
    const out = JSON.parse(r.stdout.trim()) as { before: string; after: string; shell: string }
    expect(out.before).not.toContain('git version')
    expect(out.after).toContain('git version')
    expect(out.shell).toContain('git version')
  })
})
