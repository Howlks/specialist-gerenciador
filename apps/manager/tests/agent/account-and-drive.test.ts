// Google account and Drive sync (#139): the fake Google answers through the fake network; nothing leaves the test.
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { URLS } from '@specialist-agent/sync/google'
import { choose, chosenIds, emptyProfile, type Profile } from '@specialist-agent/sync/profile'
import { createAccount, type AccountDeps } from '../../src/agent/account/account'
import { createVault } from '../../src/agent/account/vault'
import { createRpc } from '../../src/agent/rpc'
import type { Entry } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

// With `silentRm.on`, rmSync does what Node 24.3's does with an accented path: nothing, and no error.
const silentRm = vi.hoisted(() => ({ on: false }))
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const rmSync: typeof fs.rmSync = (...a) => (silentRm.on ? undefined : fs.rmSync(...a))
  return { ...fs, default: { ...fs, rmSync }, rmSync }
})

const STORED = JSON.stringify({ refreshToken: 'r1', user: { id: 'u1', email: 'ana@exemplo.com', name: 'Ana' } })

/** Fake Google and Drive. With `recusar`, the Drive answers 401 to everything, even with the freshly renewed token. */
function google() {
  const g = { recusar: false, listagens: 0, renovacoes: 0, revogados: 0 }
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } })
  const fetch = (async (url: string, init?: RequestInit) => {
    if (url === URLS.token) return (g.renovacoes++, json({ access_token: `a${g.renovacoes}`, expires_in: 3600 }))
    if (url === URLS.revoke) return (g.revogados++, new Response(null, { status: 200 }))
    if (g.recusar) return new Response(null, { status: 401 })
    if (url.startsWith(`${URLS.files}?`)) return (g.listagens++, json({ files: [{ id: 'f1' }] }))
    if (url.startsWith(`${URLS.files}/f1?alt=media`)) return json(emptyProfile())
    if (init?.method === 'DELETE') return new Response(null, { status: 204 })
    return json({ id: 'f1' })
  }) as typeof globalThis.fetch
  return { g, fetch }
}

/**
 * With `leituraFalha`, the vault pretends the read failed (EBUSY, EPERM) and throws, like `vault.ts`. With
 * `apagarFalha`, deleting it throws, like `apagar` when the file is still there.
 */
function setup(fetch: typeof globalThis.fetch, cofre = { valor: STORED as string | null, leituraFalha: false, apagarFalha: false }, entries: Entry[] = []) {
  const local = { perfil: emptyProfile() as Profile, limpou: 0 }
  const deps: AccountDeps = {
    clientId: 'cliente',
    clientSecret: 'segredo',
    vault: {
      read: async () => {
        if (cofre.leituraFalha) throw Object.assign(new Error('EBUSY: account.json'), { code: 'EBUSY' })
        return cofre.valor
      },
      write: async (v) => {
        if (v === null && cofre.apagarFalha) throw Object.assign(new Error('EBUSY: account.json'), { code: 'EBUSY' })
        cofre.valor = v
      },
    },
    local: {
      read: () => local.perfil,
      write: (p: Profile) => void (local.perfil = p),
      clear: () => void ((local.perfil = emptyProfile()), local.limpou++),
      deviceId: () => 'pc-teste-1',
    } as never,
    fetch,
    openBrowser: () => undefined,
    lang: () => 'pt',
    device: () => ({ name: 'PC', os: 'linux' as never, app: '1.0.0', entries, pc: null }),
    knownItem: () => true,
    emit: () => undefined,
  }
  const conta = createAccount(deps)
  return { conta, cofre, local }
}

const accounts: { stop(): void }[] = []
afterEach(() => {
  accounts.splice(0).forEach((c) => c.stop())
  vi.restoreAllMocks()
})

describe('Google account and Drive (#139)', () => {
  test('Drive refuses twice (401) even after refreshing: signs out, deletes the vault without revoking at Google and the next start stays signed out (R3, R12)', async () => {
    const { g, fetch } = google()
    g.recusar = true
    const { conta, cofre, local } = setup(fetch)
    accounts.push(conta)
    await conta.start()
    expect(g.renovacoes).toBe(2)
    expect(conta.get()).toMatchObject({ user: null, chosen: [], error: 'signed-out', busy: null })
    expect(cofre.valor).toBeNull()
    expect(g.revogados).toBe(0)
    expect(local.limpou).toBe(0)
    // Next start, with the same vault: nobody signed in.
    const after = setup(fetch, cofre)
    accounts.push(after.conta)
    await after.conta.start()
    expect(after.conta.get().user).toBeNull()
  })

  test('unreadable vault on refresh (sem-login without asking Google): leaves only the state and does not delete the vault (R12)', async () => {
    const { g, fetch } = google()
    const { conta, cofre } = setup(fetch)
    accounts.push(conta)
    await conta.start()
    expect(conta.get().user?.name).toBe('Ana')
    // The Drive asks for a new token (401) and the vault read fails once.
    g.recusar = true
    cofre.leituraFalha = true
    await conta.sync()
    // The vault is still there: Google ended nothing, so the card does not say it did (R19).
    expect(conta.get()).toMatchObject({ user: null, error: 'signed-out', busy: null, ended: false })
    expect(cofre.valor).toBe(STORED)
    expect(g.revogados).toBe(0)
    // The read comes back and the next start is still signed in.
    g.recusar = false
    cofre.leituraFalha = false
    const after = setup(fetch, cofre)
    accounts.push(after.conta)
    await after.conta.start()
    expect(after.conta.get().user?.name).toBe('Ana')
  })

  test('"Apagar meus dados do Drive" with access refused: signs out and deletes the vault, without deleting the local profile (R13)', async () => {
    const { g, fetch } = google()
    const { conta, cofre, local } = setup(fetch)
    accounts.push(conta)
    await conta.start()
    expect(conta.get().user?.name).toBe('Ana')
    g.recusar = true
    const state = await conta.erase()
    expect(state).toMatchObject({ user: null, chosen: [], error: 'signed-out', busy: null })
    expect(cofre.valor).toBeNull()
    expect(g.revogados).toBe(0)
    expect(local.limpou).toBe(0)
  })

  test('"Apagar" with another error (network): stays signed in, with the vault, and the error shows (R13)', async () => {
    const { fetch } = google()
    let offline = false
    const failing = ((url: string, init?: RequestInit) => (offline ? Promise.reject(new Error('sem rede')) : fetch(url, init))) as typeof globalThis.fetch
    const { conta, cofre } = setup(failing)
    accounts.push(conta)
    await conta.start()
    offline = true
    expect(await conta.erase()).toMatchObject({ user: { name: 'Ana' }, error: 'network', busy: null })
    expect(cofre.valor).toBe(STORED)
  })

  test('"Sair" signs out only this computer: deletes the vault and the local profile without revoking at Google; "Apagar" revokes (R3, R13)', async () => {
    const { g, fetch } = google()
    const { conta, cofre, local } = setup(fetch)
    accounts.push(conta)
    await conta.start()
    expect(await conta.signOut()).toMatchObject({ user: null, chosen: [], error: null, busy: null })
    expect(cofre.valor).toBeNull()
    expect(local.limpou).toBe(1)
    expect(g.revogados).toBe(0)
    const again = setup(fetch)
    accounts.push(again.conta)
    await again.conta.start()
    expect(await again.conta.erase()).toMatchObject({ user: null, error: null, busy: null })
    expect(again.cofre.valor).toBeNull()
    expect(g.revogados).toBe(1)
  })

  test('"Sair" with a vault that does not leave the disk: stays signed in, keeps the local profile and shows the error (R13)', async () => {
    const { g, fetch } = google()
    const { conta, cofre, local } = setup(fetch)
    accounts.push(conta)
    await conta.start()
    cofre.apagarFalha = true
    expect(await conta.signOut()).toMatchObject({ user: { name: 'Ana' }, error: 'disk', busy: null })
    expect(cofre.valor).toBe(STORED)
    expect(local.limpou).toBe(0)
    expect(g.revogados).toBe(0)
    // The same on "Apagar": Drive's file is gone, but the vault stays, and so does the user.
    expect(await conta.erase()).toMatchObject({ user: { name: 'Ana' }, error: 'disk', busy: null })
    expect(local.limpou).toBe(0)
  })

  test('"Dispensar" only removes an item in the chosen list; an id installed here or unknown changes nothing (R10)', async () => {
    const { fetch } = google()
    const here = { key: 'skill:b', itemId: 'b' } as Entry
    const { conta, local } = setup(fetch, undefined, [here])
    accounts.push(conta)
    await conta.start()
    local.perfil = choose(emptyProfile(), ['a', 'b'], true)
    conta.refreshChosen()
    expect(conta.get().chosen).toEqual(['a'])
    conta.dismiss('b')
    conta.dismiss('outro')
    expect(chosenIds(local.perfil).sort()).toEqual(['a', 'b'])
    conta.dismiss('a')
    expect(chosenIds(local.perfil)).toEqual(['b'])
    expect(conta.get().chosen).toEqual([])
  })

  test('window focus: syncs only if the last sync is more than 2 minutes old (R5)', async () => {
    const { g, fetch } = google()
    const { conta } = setup(fetch)
    accounts.push(conta)
    await conta.start()
    expect(g.listagens).toBe(1)
    conta.onFocus()
    expect(conta.get().busy).toBeNull()
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 3 * 60e3)
    conta.onFocus()
    expect(conta.get().busy).toBe('sync')
    await conta.sync()
    expect(g.listagens).toBe(2)
  })

  test('window focus after a sync that failed: waits 2 minutes since the last attempt (R5)', async () => {
    const { fetch } = google()
    let offline = false
    let calls = 0
    const failing = ((url: string, init?: RequestInit) => (calls++, offline ? Promise.reject(new Error('sem rede')) : fetch(url, init))) as typeof globalThis.fetch
    const { conta } = setup(failing)
    accounts.push(conta)
    await conta.start()
    const now = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 3 * 60e3)
    offline = true
    conta.onFocus()
    await conta.sync()
    expect(conta.get()).toMatchObject({ error: 'network', busy: null })
    const afterFailure = calls
    // Two focus events right after the failure: none goes to Google, and the error bar stays.
    conta.onFocus()
    conta.onFocus()
    expect(conta.get()).toMatchObject({ error: 'network', busy: null })
    expect(calls).toBe(afterFailure)
    // More than 2 minutes after the attempt, the focus tries again.
    clock.mockReturnValue(now + 6 * 60e3)
    offline = false
    conta.onFocus()
    expect(conta.get().busy).toBe('sync')
    await conta.sync()
    expect(conta.get().error).toBeNull()
    expect(calls).toBeGreaterThan(afterFailure)
  })

  test('vault in a folder with accents: deleting removes the file even with the silent rmSync of Node 24.3 (R3)', async () => {
    const folder = tempFolder('sa-cofre-joão-')
    try {
      const file = join(folder, 'account', 'account.json')
      const vault = createVault(file)
      await vault.write(STORED)
      expect(await vault.read()).toBe(STORED)
      silentRm.on = true
      await vault.write(null)
      expect(existsSync(file)).toBe(false)
      expect(await vault.read()).toBeNull()
      await expect(vault.write(null)).resolves.toBeUndefined()
    } finally {
      silentRm.on = false
      rmSync(folder, { recursive: true, force: true })
    }
  })

  test('accountFocus reaches the account onFocus without asking for the window key (R5, R15)', async () => {
    const onFocus = vi.fn()
    const state = { configured: true, user: null }
    const account = { onFocus, get: () => state }
    const rpc = createRpc({ c: {}, ctx: {}, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account, system: {}, autoLang: () => 'pt' } as never)
    expect(await rpc.call('accountFocus', [], { confirmed: false } as never)).toBe(state)
    expect(onFocus).toHaveBeenCalledTimes(1)
  })
})
