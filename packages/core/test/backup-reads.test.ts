// What a copy written by a stranger makes the plan read on this computer (manager/drive-backup-and-export.md R3a, core/git-backup.md
// R27): the place a record names is read only after the import accepted it, and never past the size of a copy. Every read of
// this repository's code is noted, with fake homes.
import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createContextController, useManagerLanguage } from '../src/node/context-controller.ts'
import { createSameHere, parseBackup, restoreBackup } from '../src/node/drive-backup.ts'
import { readRegular } from '../src/node/read-regular.ts'
import { shownIds } from '../src/node/same-name.ts'
import { createFakeHome, skill, write } from './fake-home.ts'

const reads = vi.hoisted(() => [] as string[])
/** What happens once, right after a folder is listed or an open file is checked: another program changes the file. */
const after = vi.hoisted(() => ({ list: null as null | (() => void), check: null as null | (() => void) }))
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const noted = <F extends (...a: never[]) => unknown>(f: F) => ((...a: Parameters<F>) => (reads.push(String(a[0])), f(...a))) as F
  const opened = new Map<number, string>()
  const then = (when: 'list' | 'check') => {
    const change = after[when]
    after[when] = null
    change?.()
  }
  return {
    ...fs,
    readFileSync: noted(fs.readFileSync as never),
    readdirSync: (...a: unknown[]) => {
      reads.push(String(a[0]))
      const list = (fs.readdirSync as (...a: unknown[]) => unknown)(...a)
      then('list')
      return list
    },
    openSync: (...a: Parameters<typeof fs.openSync>) => {
      const fd = fs.openSync(...a)
      opened.set(fd, String(a[0]))
      return fd
    },
    fstatSync: (...a: unknown[]) => {
      const st = (fs.fstatSync as (...a: unknown[]) => unknown)(...a)
      if (a.length === 1) then('check')
      return st
    },
    readSync: (...a: unknown[]) => {
      reads.push(opened.get(a[0] as number)!)
      return (fs.readSync as (...a: unknown[]) => number)(...a)
    },
  }
})

useManagerLanguage()
beforeEach(() => {
  reads.length = 0
  after.list = after.check = null
})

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

  it('a file that grows after its size is checked is read up to the limit, never past it', () => {
    const { home } = computer()
    const path = join(home, 'a.txt')
    write(path, 'x'.repeat(100))
    expect(readRegular(path, 1000)).toEqual(Buffer.from('x'.repeat(100)))
    after.check = () => appendFileSync(path, 'y'.repeat(200))
    expect(readRegular(path, 1000)?.length).toBe(300)
    after.check = () => appendFileSync(path, 'y'.repeat(500_000))
    reads.length = 0
    expect(readRegular(path, 1000)).toBe('big')
    // Two reads: what the size said and one byte, then the rest of the limit and one byte.
    expect(reads.length).toBe(2)
  })

  it('a file of an item here that grows past what a copy can have while it is read is not the one of the copy', () => {
    const { ctl, home } = computer()
    const text = skill('notes', 'here')
    const file = join(home, '.claude', 'skills', 'notes', 'SKILL.md')
    write(file, text)
    const same = () => createSameHere(ctl, [{ path: 'claude/skill/notes/SKILL.md', data: base64(text) }])(record('claude:skill:notes', 'claude/skill/notes', { mode: 'file', path: '~/.claude/skills/notes' }))
    after.check = () => truncateSync(file, 60_000_000)
    expect(same()).toBeNull()
    expect(after.check).toBeNull()
  })

  /** A skill here that is the one of the copy, and the same text in a folder elsewhere. */
  function withElsewhere() {
    const { ctl, home } = computer()
    const text = skill('notes', 'here')
    const folder = join(home, '.claude', 'skills', 'notes')
    const elsewhere = join(home, 'elsewhere')
    write(join(folder, 'SKILL.md'), text)
    write(join(elsewhere, 'SKILL.md'), text)
    const same = () => createSameHere(ctl, [{ path: 'claude/skill/notes/SKILL.md', data: base64(text) }])(record('claude:skill:notes', 'claude/skill/notes', { mode: 'file', path: '~/.claude/skills/notes' }))
    expect(same()).toBe('ai')
    return { home, folder, elsewhere, same }
  }

  it('an item that is itself a link is not listed nor read', () => {
    const { folder, elsewhere, same } = withElsewhere()
    rmSync(folder, { recursive: true })
    symlinkSync(elsewhere, folder, 'junction')
    reads.length = 0
    expect(same()).toBeNull()
    expect([...readIn(join('skills', 'notes')), ...readIn('elsewhere')]).toEqual([])
  })

  it('a folder that becomes a link after it is listed counts for nothing', () => {
    const { home, folder, elsewhere, same } = withElsewhere()
    after.list = () => {
      renameSync(folder, join(home, 'before'))
      symlinkSync(elsewhere, folder, 'junction')
    }
    expect(same()).toBeNull()
    expect(after.list).toBeNull()
  })

  it('a file that becomes a link after its folder is listed is not followed', (t) => {
    const { home, folder, elsewhere, same } = withElsewhere()
    const file = join(folder, 'SKILL.md')
    try {
      symlinkSync(file, join(home, 'try'))
    } catch {
      // Windows only lets some accounts make a link to a file.
      return t.skip()
    }
    after.list = () => {
      rmSync(file)
      symlinkSync(join(elsewhere, 'SKILL.md'), file)
    }
    reads.length = 0
    expect(same()).toBeNull()
    expect(after.list).toBeNull()
    expect(readIn('SKILL.md')).toEqual([])
  })

  it('thousands of one name: each gets its own id, without trying all the numbers again for each', () => {
    const start = performance.now()
    const ids = shownIds(Array.from({ length: 30000 }, () => ({ id: 'claude:skill:notes', ai: 'claude' })))
    expect(new Set(ids).size).toBe(30000)
    expect(ids.slice(0, 3)).toEqual(['claude:skill:notes', 'claude:skill:notes#2', 'claude:skill:notes#3'])
    expect(performance.now() - start).toBeLessThan(5000)
  })
})
