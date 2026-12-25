// The programs of the AIs that a test can start are the stand-ins, never the real ones of this computer.
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join, parse } from 'node:path'
import { expect, test } from 'vitest'
import { AI_PROGRAMS, installPrograms, nodeFolder, standIns } from './ai-stand-ins.ts'
import { tempFolder } from './temp-folder.ts'

test('an AI started by its name in this environment is the stand-in, which ends with 1 and writes the call down', () => {
  const calls = join(tempFolder('sa-ai-calls-'), 'calls.txt')
  for (const name of AI_PROGRAMS) expect(spawnSync(`${name} mcp list`, { shell: true, env: { ...process.env, CLAUDE_CONFIG_DIR: '', SA_TEST_AI_CALLS: calls } }).status, name).toBe(1)
  const lines = readFileSync(calls, 'utf8').trim().split(/\r?\n/)
  expect(lines.map((l) => l.split(' ; ')[0])).toEqual(AI_PROGRAMS.map((name) => `${name} mcp list`))
  expect(lines[0]).toContain('CLAUDE_CONFIG_DIR=[]')
  expect(readdirSync(standIns()).map((f) => parse(f).name).sort()).toEqual([...AI_PROGRAMS].sort())
})

test('the folder of node has only node, and it runs', () => {
  expect(readdirSync(nodeFolder()).map((f) => parse(f).name)).toEqual(['node'])
  const r = spawnSync('node -p 40+2', { shell: true, encoding: 'utf8', env: { ...process.env, PATH: [nodeFolder(), process.env.PATH].join(process.platform === 'win32' ? ';' : ':') } })
  expect(r.stdout.trim()).toBe('42')
})

test.runIf(process.platform === 'win32')('Windows: a folder with a real AI .exe leaves the PATH, because a bare name starts only an .exe', () => {
  const [real, other] = [tempFolder('sa-real-ai-'), tempFolder('sa-other-')]
  spawnSync('cmd.exe', ['/d', '/c', 'type nul > claude.exe'], { cwd: real })
  expect(readdirSync(real)).toEqual(['claude.exe'])
  const root = tempFolder('sa-programs-')
  expect(installPrograms(root, { PATH: [real, other].join(';') }).PATH).toBe([join(root, 'ais'), other].join(';'))
})
