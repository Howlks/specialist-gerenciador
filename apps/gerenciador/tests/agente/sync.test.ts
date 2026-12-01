// Google account: snapshot of the computer and the refresh token vault.
import { mkdtempSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { perfilVazio, salvarDispositivo } from '@specialist-agent/sync/perfil'
import type { Entry } from '../../src/shared/types'
import { createCofre } from '../../src/agente/account/cofre'
import { chosenHere, deviceSnapshot, installedMap } from '../../src/agente/account/snapshot'

const entry = (o: Partial<Entry>): Entry => ({ key: 'plugin:a@m', source: 'plugin', id: 'a@m', name: 'A', itemId: 'superpowers', kind: 'plugin', enabled: true, can: { toggle: true, update: true, remove: true, open: true }, ...o })

describe('perfil do computador', () => {
  const dev = { id: 'abcdef123456', nome: 'PC de casa', os: 'linux' as const, app: '1.0.0', entries: [entry({ version: '6.3.1' }), entry({ key: 'skill:x', source: 'skill', id: 'x', name: 'X', itemId: null, kind: 'skill', enabled: false, commit: 'abcdef0123' })], pc: { os: 'linux' as const, brand: 'nvidia', vram: 8, ram: 32, name: 'RTX 4060', source: 'nvidia-smi' } }

  test('instalados com chave, tipo, item do catálogo, versão e se está ativo', () => {
    expect(installedMap(dev.entries)).toEqual({
      'plugin:a@m': { chave: 'plugin:a@m', nome: 'A', tipo: 'plugin', itemId: 'superpowers', versao: '6.3.1', ativo: true },
      'skill:x': { chave: 'skill:x', nome: 'X', tipo: 'skill', versao: 'abcdef0', ativo: false },
    })
  })

  test('sem mudança, o "visto em" não anda e o Drive não é gravado à toa', () => {
    const t0 = new Date('2026-11-02T10:00:00Z')
    const first = deviceSnapshot(perfilVazio(t0), dev, t0)
    expect(first.pc).toEqual({ marca: 'nvidia', gpu: 'RTX 4060', vram: 8, ram: 32 })
    const p = salvarDispositivo(perfilVazio(t0), first, t0)
    expect(deviceSnapshot(p, dev, new Date('2026-11-02T11:00:00Z')).vistoEm).toBe(first.vistoEm)
    expect(deviceSnapshot(p, dev, new Date('2026-11-03T11:00:00Z')).vistoEm).not.toBe(first.vistoEm)
    expect(deviceSnapshot(p, { ...dev, entries: dev.entries.slice(0, 1) }, new Date('2026-11-02T11:00:00Z')).vistoEm).not.toBe(first.vistoEm)
  })

  test('escolhidos no site: só o que falta aqui e o catálogo conhece', () => {
    expect(chosenHere(['superpowers', 'emil', 'sumiu'], dev.entries, (id) => id !== 'sumiu')).toEqual(['emil'])
  })
})

describe('cofre da conta', () => {
  test('guarda num arquivo só do usuário e apaga ao sair', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sa-cofre-')), 'conta', 'conta.json')
    const cofre = createCofre(file)
    expect(await cofre.ler()).toBeNull()
    await cofre.gravar('{"refreshToken":"x"}')
    expect(await createCofre(file).ler()).toBe('{"refreshToken":"x"}')
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600)
    await cofre.gravar(null)
    expect(await cofre.ler()).toBeNull()
  })
})
