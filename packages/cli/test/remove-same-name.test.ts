// `remove` and `remove --undo` with the same name twice in one AI (core/cli-update-and-list.md R9, R12): the id takes that one
// and no other, and it goes back to the file or folder it left. Fake homes, and no program is found on the PATH.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { remove } from '../src/commands/remove'
import { MARKS, PLACES, type Mark } from '@specialist-agent/core/test/same-name-places'
import { tempFolder } from './temp-folder'

let shown: string[] = []
beforeEach(() => {
  shown = []
  vi.stubEnv('SA_NO_NET', '1')
  vi.stubEnv('SA_LANG', 'en')
  for (const to of ['log', 'error'] as const) vi.spyOn(console, to).mockImplementation((...a) => void shown.push(a.join(' ')))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)])) : [])

describe.each(PLACES.filter((p) => p.places[1]))('$ai $kind in two places', { timeout: 60_000 }, ({ ai, kind, places }) => {
  function setup() {
    const home = tempFolder('sa-remove-same-')
    // The app also looks for programs in the usual folders of the system: this one comes first, and the real claude never runs.
    for (const name of ['claude', 'claude.cmd']) writeFileSync(join(home, name), name === 'claude' ? '#!/bin/sh\nexit 1\n' : '@exit /b 1\r\n', { mode: 0o755 })
    for (const name of ['PATH', 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']) vi.stubEnv(name, home)
    for (const name of ['CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'COPILOT_HOME', 'GEMINI_CLI_HOME', 'OPENCODE_CONFIG_DIR', 'XDG_CONFIG_HOME']) vi.stubEnv(name, '')
    places.forEach(([file, text], n) => {
      mkdirSync(dirname(join(home, file)), { recursive: true })
      writeFileSync(join(home, file), text(MARKS[n]!))
    })
    const ctl = createContextController({ home, project: null, env: {}, os: 'linux', catalog: null })
    const policy = () => ({ sources: [], byId: {} })
    return {
      /** Their ids, in the order of the places. */
      ids: () => MARKS.map((m) => ctl.items(ai as never).find((i) => i.kind === kind && i.name === 'docs' && i.description.includes(`${m}.example.com`))?.id),
      run: (targets: string[], flags = {}) => remove(ctl, targets, { yes: true, ...flags } as never, policy),
      /** The places in use, each with the text it has. */
      places: () => places.map(([file]) => (existsSync(join(home, file)) ? (MARKS.find((m) => readFileSync(join(home, file), 'utf8').includes(`${m}.example.com`)) ?? null) : null)),
      copies: (m: Mark) => walk(join(home, '.specialist-agent')).filter((f) => !f.endsWith('removals.json') && readFileSync(f, 'utf8').includes(`${m}.example.com`)).length,
    }
  }

  test.each([0, 1])('place %i leaves by its id, alone, and comes back to where it was', async (n) => {
    const a = setup()
    const ids = a.ids()
    expect(new Set(ids).size).toBe(2)
    expect(a.places()).toEqual(MARKS)
    expect(await a.run([ids[n]!], { ai }), shown.join('\n')).toBe(0)
    expect(a.places()).toEqual(n ? ['first', null] : [null, 'second'])
    expect([a.copies(MARKS[n]!), a.copies(MARKS[1 - n]!)]).toEqual([1, 0])
    expect(await a.run([], { undo: true }), shown.join('\n')).toBe(0)
    expect(a.places()).toEqual(MARKS)
  })

  test('the name alone is two items, and nothing leaves', async () => {
    const a = setup()
    expect(await a.run(['docs'], { ai })).toBe(1)
    expect(shown.join(' ').replace(/\s+/g, ' ')).toContain('is more than one item')
    expect(a.places()).toEqual(MARKS)
  })
})