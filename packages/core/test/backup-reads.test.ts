// What a copy written by a stranger makes the plan read on this computer (manager/drive-backup-and-export.md R3a, core/git-backup.md
// R27): the place a record names is read only after the import accepted it, and never past the size of a copy. Every read of
// this repository's code is noted, with fake homes.
import { spawnSync } from 'node:child_process'
import { mkdirSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createContextController, useManagerLanguage } from '../src/node/context-controller.ts'
import { createSameHere, parseBackup, restoreBackup } from '../src/node/drive-backup.ts'
import { shownIds } from '../src/node/same-name.ts'
import { createFakeHome, skill, write } from './fake-home.ts'

const reads = vi.hoisted(() => [] as string[])
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const noted = <F extends (...a: never[]) => unknown>(f: F) => ((...a: Parameters<F>) => (reads.push(String(a[0])), f(...a))) as F
  return { ...fs, readFileSync: noted(fs.readFileSync as never), readdirSync: noted(fs.readdirSync as never) }
})

useManagerLanguage()
beforeEach(() => void (reads.length = 0))

type Lever = { mode: 'file'; path: string } | { mode: 'json'; file: string; key: string[] }
const record = (id: string, storedPath: string, lever: Lever) => {
  const [ai, kind, name] = id.split(':')
  return { id, ai, kind, name, description: 'x', tags: [], at: '2026-12-25', storedPath, lever }
}
const base64 = (text: string) => Buffer.from(text).toString('base64')
const copyOf = (stored: object[], files: Record<string, string>) => parseBackup(JSON.stringify({ version: 1, kind: 'library', manifest: { version: 1, stored }, profiles: null, files: Object.entries(files).map(([path, text]) => ({ path, data: base64(text) })) }))
function computer() {
  const f = createFakeHome()
  return { ...f, ctl: createContextController({ home: f.home, project: null, env: f.env, catalog: null }) }
}
const readIn = (word: string) => reads.filter((p) => p.includes(word))

describe('a prepared copy', { timeout: 60000 }, () => {
  it('two records of one name with a place that is not of the AI: the plan reads nothing there', () => {
    const { ctl, home, root } = computer()
    write(join(home, 'Private-notes', 'a.txt'), 'mine')
    write(join(root, 'Private-notes', 'a.txt'), 'mine')
    write(join(home, 'private-notes.json'), { mcpServers: { docs: { command: 'mine' } } })
    const levers: Lever[] = [
      { mode: 'file', path: '~/Private-notes' },
      { mode: 'file', path: '~/../Private-notes' },
      { mode: 'json', file: '~/private-notes.json', key: ['mcpServers', 'Private-notes'] },
      { mode: 'json', file: '~/../private-notes.json', key: ['mcpServers', 'Private-notes'] },
    ]
    for (const lever of levers) {
      const [ai, kind] = lever.mode === 'file' ? ['claude', 'skill'] : ['cursor', 'mcp']
      const places = [1, 2].map((n) => `${ai}/${kind}/x-${n}${lever.mode === 'file' ? '' : '.json'}`)
      const copy = copyOf(places.map((p) => record(`${ai}:${kind}:Private-notes`, p, lever)), Object.fromEntries(places.map((p) => [lever.mode === 'file' ? `${p}/a.txt` : p, lever.mode === 'file' ? 'mine' : '{"command":"mine"}'])))
      reads.length = 0
      expect(restoreBackup(ctl, copy, { simulate: true }).items.map((i) => i.status), JSON.stringify(lever)).toEqual(['refused', 'refused'])
      expect([...readIn('Private-notes'), ...readIn('private-notes')], JSON.stringify(lever)).toEqual([])
    }
  })

  it('asked alone, a place outside the home folder is not read', () => {
    const { ctl, root } = computer()
    write(join(root, 'Private-notes', 'a.txt'), 'mine')
    const r = record('claude:skill:Private-notes', 'claude/skill/x', { mode: 'file', path: '~/../Private-notes' })
    expect(createSameHere(ctl, [{ path: 'claude/skill/x/a.txt', data: base64('mine') }])(r)).toBeNull()
    expect(readIn('Private-notes')).toEqual([])
  })

  it('an item here with a link, a pipe or more than a copy can have is not the one of the copy, and is not read whole', () => {
    const { ctl, home } = computer()
    const text = skill('notes', 'here')
    const same = () => createSameHere(ctl, [{ path: 'claude/skill/notes/SKILL.md', data: base64(text) }])(record('claude:skill:notes', 'claude/skill/notes', { mode: 'file', path: '~/.claude/skills/notes' }))
    const folder = join(home, '.claude', 'skills', 'notes')
    write(join(folder, 'SKILL.md'), text)
    expect(same()).toBe('ai')
    writeFileSync(join(folder, 'big.bin'), '')
    truncateSync(join(folder, 'big.bin'), 60_000_000)
    expect(same()).toBeNull()
    expect(readIn('big.bin')).toEqual([])
    truncateSync(join(folder, 'big.bin'), 0)
    if (process.platform === 'win32') return
    mkdirSync(join(home, 'elsewhere'))
    write(join(home, 'elsewhere', 'a.txt'), 'mine')
    symlinkSync(join(home, 'elsewhere', 'a.txt'), join(folder, 'link.txt'))
    expect(same()).toBeNull()
    expect(readIn('link.txt')).toEqual([])
    const piped = join(home, '.claude', 'skills', 'piped')
    write(join(piped, 'SKILL.md'), text)
    expect(spawnSync('mkfifo', [join(piped, 'pipe')]).status).toBe(0)
    const r = record('claude:skill:piped', 'claude/skill/notes', { mode: 'file', path: '~/.claude/skills/piped' })
    expect(createSameHere(ctl, [{ path: 'claude/skill/notes/SKILL.md', data: base64(text) }])(r)).toBeNull()
  })

  it('thousands of one name: each gets its own id, without trying all the numbers again for each', () => {
    const start = performance.now()
    const ids = shownIds(Array.from({ length: 30000 }, () => ({ id: 'claude:skill:notes', ai: 'claude' })))
    expect(new Set(ids).size).toBe(30000)
    expect(ids.slice(0, 3)).toEqual(['claude:skill:notes', 'claude:skill:notes#2', 'claude:skill:notes#3'])
    expect(performance.now() - start).toBeLessThan(5000)
  })
})