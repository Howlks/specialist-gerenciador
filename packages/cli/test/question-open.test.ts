// What changes on the disk while a question of `remove` or `remove --undo` is open is not what the person answered about
// (core/cli-update-and-list.md R9, R12). The policy is read between the plan and the change, so the change goes there.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { standIns } from '@specialist-agent/core/test/ai-stand-ins'
import { remove } from '../src/commands/remove'
import { tempFolder } from './temp-folder'

let shown: string[] = []
let home = ''
beforeEach(() => {
  shown = []
  home = tempFolder('sa-question-')
  vi.stubEnv('SA_NO_NET', '1')
  vi.stubEnv('SA_LANG', 'en')
  vi.stubEnv('PATH', standIns())
  for (const name of ['HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']) vi.stubEnv(name, home)
  for (const name of ['CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'COPILOT_HOME', 'GEMINI_CLI_HOME', 'OPENCODE_CONFIG_DIR', 'XDG_CONFIG_HOME']) vi.stubEnv(name, '')
  for (const to of ['log', 'error'] as const) vi.spyOn(console, to).mockImplementation((...a) => void shown.push(a.join(' ')))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const put = (file: string, text: string) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const connector = (who: string) => JSON.stringify({ mcpServers: { docs: { url: `https://${who}.example.com/mcp` } } })
const text = () => shown.join(' ').replace(/\s+/g, ' ')
/** `meanwhile` runs at the reading number `at` of the policy. */
function run(targets: string[], flags: object, meanwhile: () => void = () => undefined, at = 1) {
  let n = 0
  const ctl = createContextController({ home, project: null, env: {}, os: 'linux', catalog: null })
  return remove(ctl, targets, { yes: true, ...flags } as never, () => {
    if (++n === at) meanwhile()
    return { sources: [], byId: {} } as never
  })
}

test('remove: a connector replaced meanwhile stays', async () => {
  const file = join(home, '.cursor', 'mcp.json')
  put(file, connector('seen'))
  expect(await run(['cursor:mcp:docs'], {}, () => put(file, connector('other')))).toBe(1)
  expect(readFileSync(file, 'utf8')).toContain('other.example')
  expect(text()).toContain('changed since the question')
})

test('remove: a skill folder replaced meanwhile stays', async () => {
  const dir = join(home, '.cursor', 'skills', 'docs')
  put(join(dir, 'SKILL.md'), '---\nname: docs\ndescription: seen\n---\n')
  expect(
    await run(['cursor:skill:docs'], {}, () => {
      renameSync(dir, join(home, 'moved'))
      put(join(dir, 'SKILL.md'), '---\nname: docs\ndescription: other\n---\n')
    }),
  ).toBe(1)
  expect(readFileSync(join(dir, 'SKILL.md'), 'utf8')).toContain('other')
  expect(existsSync(join(home, '.specialist-agent', 'trash')) ? readdirSync(join(home, '.specialist-agent', 'trash')) : []).toEqual([])
})

test('remove --undo: a kept copy that changed meanwhile does not come back', async () => {
  const file = join(home, '.cursor', 'mcp.json')
  put(file, connector('seen'))
  expect(await run(['cursor:mcp:docs'], {}), text()).toBe(0)
  const folder = join(home, '.specialist-agent', 'removed', 'cursor', 'mcp')
  const copy = join(folder, readdirSync(folder)[0]!)
  const kept = readFileSync(copy, 'utf8')
  expect(await run([], { undo: true }, () => writeFileSync(copy, kept.replace('seen', 'other')), 2)).toBe(1)
  expect(readFileSync(file, 'utf8')).not.toContain('example')
  expect(text()).toContain('the kept copy changed since the question')
  writeFileSync(copy, kept)
  expect(await run([], { undo: true }), text()).toBe(0)
  expect(readFileSync(file, 'utf8')).toContain('seen.example')
}, 60_000)
