// The browser storage keys (planned/english-names.md, P3): the exact table of 3.2.0 keys, the read-old-write-new move, and
// that no other source file names the old keys.
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS, migrateStorageKeys } from '../src/storage-keys.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

/** A storage in memory, as the browser's. */
function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  }
}

describe('the storage keys and their 3.2.0 names', () => {
  it('the table holds exactly the 3.2.0 keys, one for each English key that had one', () => {
    expect(STORAGE_KEYS).toEqual({ windowKey: 'sa-window-key', account: 'sa-account', profile: 'sa-profile', githubLogin: 'sa-github-login' })
    expect(LEGACY_STORAGE_KEYS).toEqual({ 'sa-window-key': 'sa-janela', 'sa-account': 'sa-conta', 'sa-profile': 'sa-perfil' })
  })

  it('an old key moves to its English name and goes away; other keys stay as they are', () => {
    const s = memory({ 'sa-janela': 'k', 'sa-conta': '{"a":1}', 'sa-perfil': '{"p":1}', 'specialist-agent-v1': '{}' })
    migrateStorageKeys(s)
    expect(Object.fromEntries(s.data)).toEqual({ 'sa-window-key': 'k', 'sa-account': '{"a":1}', 'sa-profile': '{"p":1}', 'specialist-agent-v1': '{}' })
  })

  it('an English key already there wins, and the old one still goes away', () => {
    const s = memory({ 'sa-janela': 'old', 'sa-window-key': 'new' })
    migrateStorageKeys(s)
    expect(Object.fromEntries(s.data)).toEqual({ 'sa-window-key': 'new' })
    migrateStorageKeys(s)
    expect(Object.fromEntries(s.data)).toEqual({ 'sa-window-key': 'new' })
  })

  it('no storage, a blocked one or a full one: nothing breaks, and an old key that could not move stays', () => {
    expect(() => migrateStorageKeys(null)).not.toThrow()
    expect(() => migrateStorageKeys(undefined)).not.toThrow()
    const blocked = { getItem: () => { throw new Error('SecurityError') }, setItem: () => undefined, removeItem: () => undefined }
    expect(() => migrateStorageKeys(blocked)).not.toThrow()
    const full = memory({ 'sa-conta': 'x' })
    full.setItem = () => { throw new Error('QuotaExceededError') }
    migrateStorageKeys(full)
    expect(Object.fromEntries(full.data)).toEqual({ 'sa-conta': 'x' })
  })

  it('no other source file names an old key: only packages/core/src/storage-keys.ts', () => {
    const SCANNED = /^(apps|packages)\/[^/]+\/(src|public|scripts)\/|^scripts\/|^\.github\/|^plugins\/|^\.claude-plugin\/|^(?:(?:apps|packages)\/[^/]+\/)?README\.md$|^docs\/APP\.md$/
    const OLD_KEY = /['"`](?:sa-janela|sa-conta|sa-perfil)['"`]/
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && SCANNED.test(f) && f !== 'packages/core/src/storage-keys.ts' && /\.(tsx?|mjs|js|json|ya?ml|md|ps1|sh|html)$/.test(f) && existsSync(join(ROOT, f)))
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((f) => OLD_KEY.test(readFileSync(join(ROOT, f), 'utf8')))).toEqual([])
  })
})
