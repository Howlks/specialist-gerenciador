// Google account: snapshot of the computer and the refresh token vault.
import { mkdtempSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { emptyProfile, saveDevice } from '@specialist-agent/sync/profile'
import type { Entry } from '../../src/shared/types'
import { createVault } from '../../src/agent/account/vault'
import { chosenHere, deviceSnapshot, installedMap } from '../../src/agent/account/snapshot'

const entry = (o: Partial<Entry>): Entry => ({ key: 'plugin:a@m', source: 'plugin', id: 'a@m', name: 'A', itemId: 'superpowers', kind: 'plugin', enabled: true, can: { toggle: true, update: true, remove: true, open: true }, ...o })

describe('computer profile', () => {
  const dev = { id: 'abcdef123456', nome: 'PC de casa', os: 'linux' as const, app: '1.0.0', entries: [entry({ version: '6.3.1' }), entry({ key: 'skill:x', source: 'skill', id: 'x', name: 'X', itemId: null, kind: 'skill', enabled: false, commit: 'abcdef0123' })], pc: { os: 'linux' as const, brand: 'nvidia', vram: 8, ram: 32, name: 'RTX 4060', source: 'nvidia-smi' } }

  test('installed items with key, type, catalog item, version and whether it is active', () => {
    expect(installedMap(dev.entries)).toEqual({
      'plugin:a@m': { chave: 'plugin:a@m', nome: 'A', tipo: 'plugin', itemId: 'superpowers', versao: '6.3.1', ativo: true },
      'skill:x': { chave: 'skill:x', nome: 'X', tipo: 'skill', versao: 'abcdef0', ativo: false },
    })
  })

  test('without a change, "visto em" does not move and the Drive is not written for nothing', () => {
    const t0 = new Date('2026-11-02T10:00:00Z')
    const first = deviceSnapshot(emptyProfile(t0), dev, t0)
    expect(first.pc).toEqual({ marca: 'nvidia', gpu: 'RTX 4060', vram: 8, ram: 32 })
    const p = saveDevice(emptyProfile(t0), first, t0)
    expect(deviceSnapshot(p, dev, new Date('2026-11-02T11:00:00Z')).vistoEm).toBe(first.vistoEm)
    expect(deviceSnapshot(p, dev, new Date('2026-11-03T11:00:00Z')).vistoEm).not.toBe(first.vistoEm)
    expect(deviceSnapshot(p, { ...dev, entries: dev.entries.slice(0, 1) }, new Date('2026-11-02T11:00:00Z')).vistoEm).not.toBe(first.vistoEm)
  })

  test('chosen on the site: only what is missing here and the catalog knows', () => {
    expect(chosenHere(['superpowers', 'emil', 'sumiu'], dev.entries, (id) => id !== 'sumiu')).toEqual(['emil'])
  })
})

describe('account vault', () => {
  test('stores in a file only for the user and deletes it on sign-out', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sa-cofre-')), 'conta', 'conta.json')
    const vault = createVault(file)
    expect(await vault.ler()).toBeNull()
    await vault.gravar('{"refreshToken":"x"}')
    expect(await createVault(file).ler()).toBe('{"refreshToken":"x"}')
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600)
    await vault.gravar(null)
    expect(await vault.ler()).toBeNull()
  })
})
