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

/** Fake Google and Drive. With `refuse`, the Drive answers 401 to everything, even with the freshly renewed token. */
function google() {
  const g = { refuse: false, listings: 0, renewals: 0, revoked: 0 }
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } })
  const fetch = (async (url: string, init?: RequestInit) => {
    if (url === URLS.token) return (g.renewals++, json({ access_token: `a${g.renewals}`, expires_in: 3600 }))
    if (url === URLS.revoke) return (g.revoked++, new Response(null, { status: 200 }))
    if (g.refuse) return new Response(null, { status: 401 })
    if (url.startsWith(`${URLS.files}?`)) return (g.listings++, json({ files: [{ id: 'f1' }] }))
    if (url.startsWith(`${URLS.files}/f1?alt=media`)) return json(emptyProfile())
    if (init?.method === 'DELETE') return new Response(null, { status: 204 })
    return json({ id: 'f1' })
  }) as typeof globalThis.fetch
  return { g, fetch }
}

/**
 * With `readFails`, the vault pretends the read failed (EBUSY, EPERM) and throws, like `vault.ts`. With
 * `deleteFails`, deleting it throws, like `apagar` when the file is still there.
 */
function setup(fetch: typeof globalThis.fetch, vault = { value: STORED as string | null, readFails: false, deleteFails: false }, entries: Entry[] = []) {
  const local = { profile: emptyProfile() as Profile, cleared: 0 }
  const deps: AccountDeps = {
    clientId: 'cliente',
    clientSecret: 'segredo',
    vault: {
      read: async () => {
        if (vault.readFails) throw Object.assign(new Error('EBUSY: account.json'), { code: 'EBUSY' })
        return vault.value
      },
      write: async (v) => {
        if (v === null && vault.deleteFails) throw Object.assign(new Error('EBUSY: account.json'), { code: 'EBUSY' })
        vault.value = v
      },
    },
    local: {
      read: () => local.profile,
      write: (p: Profile) => void (local.profile = p),
      clear: () => void ((local.profile = emptyProfile()), local.cleared++),
      deviceId: () => 'pc-teste-1',
    } as never,
    fetch,
    openBrowser: () => undefined,
    lang: () => 'pt',
    device: () => ({ name: 'PC', os: 'linux' as never, app: '1.0.0', entries, pc: null }),
    knownItem: () => true,
    emit: () => undefined,
  }
  const account = createAccount(deps)
  return { account, vault, local }
}

const accounts: { stop(): void }[] = []
afterEach(() => {
  accounts.splice(0).forEach((c) => c.stop())
  vi.restoreAllMocks()
})

describe('Google account and Drive (#139)', () => {
  test('Drive refuses twice (401) even after refreshing: signs out, deletes the vault without revoking at Google and the next start stays signed out (R3, R12)', async () => {
    const { g, fetch } = google()
    g.refuse = true
    const { account, vault, local } = setup(fetch)
    accounts.push(account)
    await account.start()
    expect(g.renewals).toBe(2)
    expect(account.get()).toMatchObject({ user: null, chosen: [], error: 'signed-out', busy: null })
    expect(vault.value).toBeNull()
    expect(g.revoked).toBe(0)
    expect(local.cleared).toBe(0)
    // Next start, with the same vault: nobody signed in.
    const after = setup(fetch, vault)
    accounts.push(after.account)
    await after.account.start()
    expect(after.account.get().user).toBeNull()
  })

  test('unreadable vault on refresh (sem-login without asking Google): leaves only the state and does not delete the vault (R12)', async () => {
    const { g, fetch } = google()
    const { account, vault } = setup(fetch)
    accounts.push(account)
    await account.start()
    expect(account.get().user?.name).toBe('Ana')
    // The Drive asks for a new token (401) and the vault read fails once.
    g.refuse = true
    vault.readFails = true
    await account.sync()
    // The vault is still there: Google ended nothing, so the card does not say it did (R19).
    expect(account.get()).toMatchObject({ user: null, error: 'signed-out', busy: null, ended: false })
    expect(vault.value).toBe(STORED)
    expect(g.revoked).toBe(0)
    // The read comes back and the next start is still signed in.
    g.refuse = false
    vault.readFails = false
    const after = setup(fetch, vault)
    accounts.push(after.account)
    await after.account.start()
    expect(after.account.get().user?.name).toBe('Ana')
  })

  test('"Apagar meus dados do Drive" with access refused: signs out and deletes the vault, without deleting the local profile (R13)', async () => {
    const { g, fetch } = google()
    const { account, vault, local } = setup(fetch)
    accounts.push(account)
    await account.start()
    expect(account.get().user?.name).toBe('Ana')
    g.refuse = true
    const state = await account.erase()
    expect(state).toMatchObject({ user: null, chosen: [], error: 'signed-out', busy: null })
    expect(vault.value).toBeNull()
    expect(g.revoked).toBe(0)
    expect(local.cleared).toBe(0)
  })

  test('"Apagar" with another error (network): stays signed in, with the vault, and the error shows (R13)', async () => {
    const { fetch } = google()
    let offline = false
    const failing = ((url: string, init?: RequestInit) => (offline ? Promise.reject(new Error('sem rede')) : fetch(url, init))) as typeof globalThis.fetch
    const { account, vault } = setup(failing)
    accounts.push(account)
    await account.start()
    offline = true
    expect(await account.erase()).toMatchObject({ user: { name: 'Ana' }, error: 'network', busy: null })
    expect(vault.value).toBe(STORED)
  })

  test('"Sair" signs out only this computer: deletes the vault and the local profile without revoking at Google; "Apagar" revokes (R3, R13)', async () => {
    const { g, fetch } = google()
    const { account, vault, local } = setup(fetch)
    accounts.push(account)
    await account.start()
    expect(await account.signOut()).toMatchObject({ user: null, chosen: [], error: null, busy: null })
    expect(vault.value).toBeNull()
    expect(local.cleared).toBe(1)
    expect(g.revoked).toBe(0)
    const again = setup(fetch)
    accounts.push(again.account)
    await again.account.start()
    expect(await again.account.erase()).toMatchObject({ user: null, error: null, busy: null })
    expect(again.vault.value).toBeNull()
    expect(g.revoked).toBe(1)
  })

  test('"Sair" with a vault that does not leave the disk: stays signed in, keeps the local profile and shows the error (R13)', async () => {
    const { g, fetch } = google()
    const { account, vault, local } = setup(fetch)
    accounts.push(account)
    await account.start()
    vault.deleteFails = true
    expect(await account.signOut()).toMatchObject({ user: { name: 'Ana' }, error: 'disk', busy: null })
    expect(vault.value).toBe(STORED)
    expect(local.cleared).toBe(0)
    expect(g.revoked).toBe(0)
    // The same on "Apagar": Drive's file is gone, but the vault stays, and so does the user.
    expect(await account.erase()).toMatchObject({ user: { name: 'Ana' }, error: 'disk', busy: null })
    expect(local.cleared).toBe(0)
  })

  test('"Dispensar" only removes an item in the chosen list; an id installed here or unknown changes nothing (R10)', async () => {
    const { fetch } = google()
    const here = { key: 'skill:b', itemId: 'b' } as Entry
    const { account, local } = setup(fetch, undefined, [here])
    accounts.push(account)
    await account.start()
    local.profile = choose(emptyProfile(), ['a', 'b'], true)
    account.refreshChosen()
    expect(account.get().chosen).toEqual(['a'])
    account.dismiss('b')
    account.dismiss('outro')
    expect(chosenIds(local.profile).sort()).toEqual(['a', 'b'])
    account.dismiss('a')
    expect(chosenIds(local.profile)).toEqual(['b'])
    expect(account.get().chosen).toEqual([])
  })

  test('window focus: syncs only if the last sync is more than 2 minutes old (R5)', async () => {
    const { g, fetch } = google()
    const { account } = setup(fetch)
    accounts.push(account)
    await account.start()
    expect(g.listings).toBe(1)
    account.onFocus()
    expect(account.get().busy).toBeNull()
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(now + 3 * 60e3)
    account.onFocus()
    expect(account.get().busy).toBe('sync')
    await account.sync()
    expect(g.listings).toBe(2)
  })

  test('window focus after a sync that failed: waits 2 minutes since the last attempt (R5)', async () => {
    const { fetch } = google()
    let offline = false
    let calls = 0
    const failing = ((url: string, init?: RequestInit) => (calls++, offline ? Promise.reject(new Error('sem rede')) : fetch(url, init))) as typeof globalThis.fetch
    const { account } = setup(failing)
    accounts.push(account)
    await account.start()
    const now = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 3 * 60e3)
    offline = true
    account.onFocus()
    await account.sync()
    expect(account.get()).toMatchObject({ error: 'network', busy: null })
    const afterFailure = calls
    // Two focus events right after the failure: none goes to Google, and the error bar stays.
    account.onFocus()
    account.onFocus()
    expect(account.get()).toMatchObject({ error: 'network', busy: null })
    expect(calls).toBe(afterFailure)
    // More than 2 minutes after the attempt, the focus tries again.
    clock.mockReturnValue(now + 6 * 60e3)
    offline = false
    account.onFocus()
    expect(account.get().busy).toBe('sync')
    await account.sync()
    expect(account.get().error).toBeNull()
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
