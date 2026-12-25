// The account at the agent's start (google-account.md R18, R19): the user from the vault before the first read of what
// is installed, the first sync only after it, and the ended session worked out from the local files. The fake Google
// answers through the fake network; nothing leaves the test.
import { afterEach, describe, expect, test, vi } from 'vitest'
import { URLS } from '@specialist-agent/sync/google'
import { emptyProfile, saveDevice, type Profile } from '@specialist-agent/sync/profile'
import { aroundFirstRead, createAccount, type AccountDeps } from '../../src/agent/account/account'
import { validSettings } from '../../src/agent/rpc'
import { DEFAULT_SETTINGS } from '../../src/agent/store'
import type { Entry } from '../../src/shared/types'

const STORED = JSON.stringify({ refreshToken: 'r1', user: { id: 'u1', email: 'ana@exemplo.com', name: 'Ana' } })
const ID = 'pc-teste-1'
const KEPT = { 'skill:a': { key: 'skill:a', name: 'A', kind: 'skill', enabled: true, itemId: 'a' } }

/** Fake Google and Drive; `sent` keeps every profile written to Drive. With `refuse`, Drive answers 401 to everything. */
function google() {
  const g = { refuse: false, calls: 0, listings: 0, sent: [] as string[] }
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } })
  const fetch = (async (url: string, init?: RequestInit) => {
    g.calls++
    if (url === URLS.token) return json({ access_token: 'a1', expires_in: 3600 })
    if (url === URLS.revoke) return new Response(null, { status: 200 })
    if (g.refuse) return new Response(null, { status: 401 })
    if (url.startsWith(`${URLS.files}?`)) return (g.listings++, json({ files: [{ id: 'f1' }] }))
    if (url.startsWith(`${URLS.files}/f1?alt=media`)) return json(emptyProfile())
    if (init?.method === 'DELETE') return new Response(null, { status: 204 })
    if (url.startsWith(URLS.upload) && typeof init?.body === 'string') g.sent.push(init.body)
    return json({ id: 'f1' })
  }) as typeof globalThis.fetch
  return { g, fetch }
}

/** This computer already in the local profile, with what the last good read found. */
const withThisComputer = (): Profile => saveDevice(emptyProfile(), { id: ID, name: 'PC', os: 'linux', app: '1.0.0', seenAt: new Date().toISOString(), installed: KEPT })

interface Disk {
  vault: { value: string | null }
  profile: Profile
  cleared: number
}

/** `entries` null: no read of what is installed has succeeded (the agent's `c.scannedAt` is still null). */
function setup(fetch: typeof globalThis.fetch, disk: Disk, entries: () => Entry[] | null = () => []) {
  const deps: AccountDeps = {
    clientId: 'cliente',
    clientSecret: 'segredo',
    vault: { read: async () => disk.vault.value, write: async (v) => void (disk.vault.value = v) },
    local: {
      read: () => disk.profile,
      write: (p: Profile) => void (disk.profile = p),
      clear: () => void ((disk.profile = emptyProfile()), disk.cleared++),
      deviceId: () => ID,
    } as never,
    fetch,
    openBrowser: () => undefined,
    lang: () => 'pt',
    device: () => ({ name: 'PC', os: 'linux' as never, app: '1.0.0', entries: entries(), pc: null }),
    knownItem: () => true,
    emit: () => undefined,
  }
  const account = createAccount(deps)
  accounts.push(account)
  return account
}

const newDisk = (profile: Profile = emptyProfile()): Disk => ({ vault: { value: STORED }, profile, cleared: 0 })
const accounts: { stop(): void }[] = []
afterEach(() => accounts.splice(0).forEach((c) => c.stop()))

describe('account at start (R18)', () => {
  test('the user is known before the first read ends, without the network, and the first sync waits for the read', async () => {
    const { g, fetch } = google()
    const account = setup(fetch, newDisk())
    await account.load()
    expect(account.get()).toMatchObject({ user: { name: 'Ana', email: 'ana@exemplo.com' }, busy: null, ended: false })
    expect(g.calls).toBe(0)
    // During the read: a job's sync (after its 5 seconds), the window focus and "Sincronizar agora" are all dropped.
    vi.useFakeTimers()
    try {
      account.syncSoon()
      vi.advanceTimersByTime(5000)
    } finally {
      vi.useRealTimers()
    }
    account.onFocus()
    await account.sync()
    expect(g.calls).toBe(0)
    expect(account.get().busy).toBeNull()
    // The read ends: the account starts and syncs once.
    await account.start()
    expect(g.listings).toBe(1)
    expect(account.get()).toMatchObject({ user: { name: 'Ana' }, error: null })
    expect(account.get().lastSync).not.toBeNull()
  })

  test("the agent's start: the user is known while the first read runs, and a failed read still starts the account", async () => {
    const { g, fetch } = google()
    const disk = newDisk(withThisComputer())
    const account = setup(fetch, disk, () => null)
    let fail!: (e: unknown) => void
    const reading = new Promise<void>((_, reject) => (fail = reject))
    const errors: unknown[] = []
    const done = aroundFirstRead(account, () => reading, (e) => errors.push(e))
    // The read has not ended: the user is already there, and nothing went to the network.
    await vi.waitFor(() => expect(account.get().user?.name).toBe('Ana'))
    expect(g.calls).toBe(0)
    fail(new Error('the read failed'))
    // The failed read does not throw, so the rest of the agent's start runs; the account starts and syncs once.
    await expect(done).resolves.toBeUndefined()
    expect(errors).toHaveLength(1)
    await vi.waitFor(() => expect(account.get().lastSync).not.toBeNull())
    expect(g.listings).toBe(1)
    for (const body of g.sent) expect(body).not.toContain('"installed":{}')
  })

  test("the agent's start with a good read: the account starts after it and nothing is reported", async () => {
    const { g, fetch } = google()
    const account = setup(fetch, newDisk())
    let finish!: () => void
    const reading = new Promise<void>((resolve) => (finish = resolve))
    const errors: unknown[] = []
    const done = aroundFirstRead(account, () => reading, (e) => errors.push(e))
    await vi.waitFor(() => expect(account.get().user?.name).toBe('Ana'))
    expect(g.calls).toBe(0)
    finish()
    await done
    await vi.waitFor(() => expect(g.listings).toBe(1))
    expect(errors).toEqual([])
  })

  test('a failed first read still starts the account, keeps the installed list the profile has and sends no empty list', async () => {
    const { g, fetch } = google()
    const disk = newDisk(withThisComputer())
    const account = setup(fetch, disk, () => null)
    await account.start()
    expect(g.listings).toBe(1)
    expect(disk.profile.devices[ID]?.installed).toEqual(KEPT)
    expect(g.sent.length).toBeGreaterThan(0)
    for (const body of g.sent) expect(body).not.toContain('"installed":{}')
    // Nothing says what is here yet: the chosen list stays empty.
    expect(account.get().chosen).toEqual([])
  })

  test('a failed first read with no record of this computer: the sync runs without adding it', async () => {
    const { g, fetch } = google()
    const disk = newDisk()
    const account = setup(fetch, disk, () => null)
    await account.start()
    expect(g.listings).toBe(1)
    expect(disk.profile.devices[ID]).toBeUndefined()
    for (const body of g.sent) expect(body).not.toContain(ID)
  })

  test('the accountHintClosed setting: off by default, only a boolean from the window (R20)', () => {
    expect(DEFAULT_SETTINGS.accountHintClosed).toBe(false)
    expect(validSettings({ accountHintClosed: true })).toEqual({ accountHintClosed: true })
    expect(validSettings({ accountHintClosed: 'sim' })).toEqual({})
    // The dismissed tips are a list of up to 200 ids (system-tips.md R16).
    expect(validSettings({ dismissedTips: ['unused:mcp:a'] })).toEqual({ dismissedTips: ['unused:mcp:a'] })
    expect(validSettings({ dismissedTips: Array(201).fill('a') })).toEqual({})
  })
})

describe('session ended by Google (R19)', () => {
  test('Drive refuses the token: the card is told, and again after a restart with the local profile kept', async () => {
    const { g, fetch } = google()
    const disk = newDisk(withThisComputer())
    g.refuse = true
    const account = setup(fetch, disk)
    await account.start()
    expect(account.get()).toMatchObject({ user: null, error: 'signed-out', ended: true })
    expect(disk.vault.value).toBeNull()
    expect(disk.cleared).toBe(0)
    // Restart: no vault, the local profile still has this computer.
    const after = setup(fetch, disk)
    await after.load()
    expect(after.get()).toMatchObject({ user: null, ended: true })
    // Signing in again clears it.
    g.refuse = false
    disk.vault.value = STORED
    const again = setup(fetch, disk)
    await again.start()
    expect(again.get()).toMatchObject({ user: { name: 'Ana' }, ended: false })
  })

  test('not after "Sair" nor after "Apagar meus dados do Drive", also after a restart', async () => {
    const { fetch } = google()
    const out = newDisk(withThisComputer())
    const account = setup(fetch, out)
    await account.start()
    expect(await account.signOut()).toMatchObject({ user: null, ended: false })
    const back = setup(fetch, out)
    await back.load()
    expect(back.get()).toMatchObject({ user: null, ended: false })

    const erased = newDisk(withThisComputer())
    const other = setup(fetch, erased)
    await other.start()
    expect(await other.erase()).toMatchObject({ user: null, ended: false })
    const restarted = setup(fetch, erased)
    await restarted.load()
    expect(restarted.get()).toMatchObject({ user: null, ended: false })
  })

  test('a vault still on disk that cannot be read: nobody signed in, but Google is not blamed (R12, R19)', async () => {
    const { g, fetch } = google()
    const disk = newDisk(withThisComputer())
    disk.vault.value = '{not json'
    const account = setup(fetch, disk)
    await account.start()
    expect(account.get()).toMatchObject({ user: null, ended: false })
    expect(disk.vault.value).toBe('{not json')
    expect(g.calls).toBe(0)
  })

  test('a computer never signed in: nothing to explain', async () => {
    const { fetch } = google()
    const disk = newDisk()
    disk.vault.value = null
    const account = setup(fetch, disk)
    await account.load()
    expect(account.get()).toMatchObject({ user: null, ended: false })
  })
})
