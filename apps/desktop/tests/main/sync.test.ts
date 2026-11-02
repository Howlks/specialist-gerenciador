// Conta e atualização do app: retrato do computador, cofre e leitura do feed de versões.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { perfilVazio, salvarDispositivo } from '@specialist-agent/sync/perfil'
import type { Entry } from '../../src/shared/types'
import { canEncrypt, createCofre, type SafeStorageLike } from '../../src/main/account/cofre'
import { chosenHere, deviceSnapshot, installedMap } from '../../src/main/account/snapshot'
import { createAppUpdate, parseLatestYml } from '../../src/main/app-update'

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

function fakeSafe(available: boolean, backend = 'gnome_libsecret'): SafeStorageLike {
  return {
    isAsyncEncryptionAvailable: async () => available,
    encryptStringAsync: async (t) => Buffer.from([...Buffer.from(t)].reverse()),
    decryptStringAsync: async (b) => ({ result: Buffer.from([...b].reverse()).toString(), shouldReEncrypt: false }),
    getSelectedStorageBackend: () => backend,
  }
}

describe('cofre da conta', () => {
  test('cifra no disco quando o sistema guarda a chave', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sa-cofre-')), 'conta.bin')
    const cofre = createCofre(file, fakeSafe(true), 'linux')
    await cofre.gravar('{"refreshToken":"x"}')
    expect(await createCofre(file, fakeSafe(true), 'linux').ler()).toBe('{"refreshToken":"x"}')
    await cofre.gravar(null)
    expect(await cofre.ler()).toBeNull()
  })

  test('sem chaveiro de verdade, a sessão fica só na memória', async () => {
    expect(await canEncrypt(fakeSafe(true, 'basic_text'), 'linux')).toBe(false)
    expect(await canEncrypt(fakeSafe(false), 'win32')).toBe(false)
    const file = join(mkdtempSync(join(tmpdir(), 'sa-cofre-')), 'conta.bin')
    const cofre = createCofre(file, fakeSafe(true, 'basic_text'), 'linux')
    await cofre.gravar('segredo')
    expect(await cofre.ler()).toBe('segredo')
    expect(await createCofre(file, fakeSafe(true, 'basic_text'), 'linux').ler()).toBeNull()
  })
})

test('atualização do app: lê a versão e o instalador do latest-*.yml', () => {
  const yml = "version: 1.2.0\nfiles:\n  - url: Specialist-Agent-1.2.0-mac.dmg\n    sha512: abc\n    size: 10\npath: Specialist-Agent-1.2.0-mac.dmg\nsha512: abc\nreleaseDate: '2026-11-02T10:00:00.000Z'\n"
  expect(parseLatestYml(yml, '.dmg')).toEqual({ version: '1.2.0', file: 'Specialist-Agent-1.2.0-mac.dmg' })
  expect(parseLatestYml(yml, '.AppImage')).toBeNull()
  expect(parseLatestYml('version: 1.2.0\npath: Specialist-Agent-1.2.0-x86_64.AppImage\n', '.AppImage')).toEqual({ version: '1.2.0', file: 'Specialist-Agent-1.2.0-x86_64.AppImage' })
})

test('atualização do app no Mac: um .dmg por tipo de chip', () => {
  const yml = 'version: 3.1.0\nfiles:\n  - url: Specialist-Agent-3.1.0-mac-arm64.dmg\n    sha512: a\n  - url: Specialist-Agent-3.1.0-mac-x64.dmg\n    sha512: b\npath: Specialist-Agent-3.1.0-mac-arm64.dmg\n'
  expect(parseLatestYml(yml, '.dmg', 'arm64')?.file).toBe('Specialist-Agent-3.1.0-mac-arm64.dmg')
  expect(parseLatestYml(yml, '.dmg', 'x64')?.file).toBe('Specialist-Agent-3.1.0-mac-x64.dmg')
  expect(parseLatestYml(yml, '.dmg')?.file).toBe('Specialist-Agent-3.1.0-mac-arm64.dmg')
})

test('instalado pela Microsoft Store: o app não procura versão nova', async () => {
  let pedidos = 0
  const estados: unknown[] = []
  const upd = createAppUpdate({
    os: 'win', packaged: true, version: '3.0.0', auto: () => true, appImage: false, store: true, arch: 'x64',
    fetchText: async () => { pedidos++; return null },
    openExternal: () => undefined,
    emit: (st) => estados.push(st),
  })
  const st = await upd.check()
  expect(st).toMatchObject({ status: 'idle', store: true })
  expect(pedidos).toBe(0)
  expect(upd.install()).toBe(false)
})
