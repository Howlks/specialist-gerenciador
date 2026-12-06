// The account at the agent's start (google-account.md R18, R19): the user from the vault before the first read of what
// is installed, the first sync only after it, and the ended session worked out from the local files. The fake Google
// answers through the fake network; nothing leaves the test.
import { afterEach, describe, expect, test } from 'vitest'
import { URLS } from '@specialist-agent/sync/google'
import { emptyProfile, saveDevice, type Profile } from '@specialist-agent/sync/profile'
import { createAccount, type AccountDeps } from '../../src/agent/account/account'
import { validSettings } from '../../src/agent/rpc'
import { DEFAULT_SETTINGS } from '../../src/agent/store'
import type { Entry } from '../../src/shared/types'

const STORED = JSON.stringify({ refreshToken: 'r1', usuario: { id: 'u1', email: 'ana@exemplo.com', nome: 'Ana' } })
const ID = 'pc-teste-1'
const KEPT = { 'skill:a': { chave: 'skill:a', nome: 'A', tipo: 'skill', ativo: true, itemId: 'a' } }

/** Fake Google and Drive; `sent` keeps every profile written to Drive. With `recusar`, Drive answers 401 to everything. */
function google() {
  const g = { recusar: false, calls: 0, listagens: 0, sent: [] as string[] }
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } })
  const fetch = (async (url: string, init?: RequestInit) => {
    g.calls++
    if (url === URLS.token) return json({ access_token: 'a1', expires_in: 3600 })
    if (url === URLS.revoke) return new Response(null, { status: 200 })
    if (g.recusar) return new Response(null, { status: 401 })
    if (url.startsWith(`${URLS.files}?`)) return (g.listagens++, json({ files: [{ id: 'f1' }] }))
    if (url.startsWith(`${URLS.files}/f1?alt=media`)) return json(emptyProfile())
    if (init?.method === 'DELETE') return new Response(null, { status: 204 })
    if (url.startsWith(URLS.upload) && typeof init?.body === 'string') g.sent.push(init.body)
    return json({ id: 'f1' })
  }) as typeof globalThis.fetch
  return { g, fetch }
}

/** This computer already in the local profile, with what the last good read found. */
const withThisComputer = (): Profile => saveDevice(emptyProfile(), { id: ID, nome: 'PC', so: 'linux', app: '1.0.0', vistoEm: new Date().toISOString(), instalados: KEPT })

interface Disk {
  cofre: { valor: string | null }
  perfil: Profile
  limpou: number
}

/** `entries` null: no read of what is installed has succeeded (the agent's `c.scannedAt` is still null). */
function setup(fetch: typeof globalThis.fetch, disk: Disk, entries: () => Entry[] | null = () => []) {
  const deps: AccountDeps = {
    clientId: 'cliente',
    clientSecret: 'segredo',
    vault: { read: async () => disk.cofre.valor, write: async (v) => void (disk.cofre.valor = v) },
    local: {
      read: () => disk.perfil,
      write: (p: Profile) => void (disk.perfil = p),
      clear: () => void ((disk.perfil = emptyProfile()), disk.limpou++),
      deviceId: () => ID,
    } as never,
    fetch,
    openBrowser: () => undefined,
    lang: () => 'pt',
    device: () => ({ name: 'PC', os: 'linux' as never, app: '1.0.0', entries: entries(), pc: null }),
    knownItem: () => true,
    emit: () => undefined,
  }
  const conta = createAccount(deps)
  accounts.push(conta)
  return conta
}

const newDisk = (perfil: Profile = emptyProfile()): Disk => ({ cofre: { valor: STORED }, perfil, limpou: 0 })
const accounts: { stop(): void }[] = []
afterEach(() => accounts.splice(0).forEach((c) => c.stop()))

describe('account at start (R18)', () => {
  test('the user is known before the first read ends, without the network, and the first sync waits for the read', async () => {
    const { g, fetch } = google()
    const conta = setup(fetch, newDisk())
    await conta.load()
    expect(conta.get()).toMatchObject({ user: { name: 'Ana', email: 'ana@exemplo.com' }, busy: null, ended: false })
    expect(g.calls).toBe(0)
    // During the read: a job's sync, the window focus and "Sincronizar agora" all wait.
    conta.syncSoon()
    conta.onFocus()
    await conta.sync()
    expect(g.calls).toBe(0)
    expect(conta.get().busy).toBeNull()
    // The read ends: the account starts and syncs once.
    await conta.start()
    expect(g.listagens).toBe(1)
    expect(conta.get()).toMatchObject({ user: { name: 'Ana' }, error: null })
    expect(conta.get().lastSync).not.toBeNull()
  })

  test('a failed first read still starts the account, keeps the installed list the profile has and sends no empty list', async () => {
    const { g, fetch } = google()
    const disk = newDisk(withThisComputer())
    const conta = setup(fetch, disk, () => null)
    await conta.start()
    expect(g.listagens).toBe(1)
    expect(disk.perfil.dispositivos[ID]?.instalados).toEqual(KEPT)
    expect(g.sent.length).toBeGreaterThan(0)
    for (const body of g.sent) expect(body).not.toContain('"instalados":{}')
    // Nothing says what is here yet: the chosen list stays empty.
    expect(conta.get().chosen).toEqual([])
  })

  test('a failed first read with no record of this computer: the sync runs without adding it', async () => {
    const { g, fetch } = google()
    const disk = newDisk()
    const conta = setup(fetch, disk, () => null)
    await conta.start()
    expect(g.listagens).toBe(1)
    expect(disk.perfil.dispositivos[ID]).toBeUndefined()
    for (const body of g.sent) expect(body).not.toContain(ID)
  })

  test('the accountHintClosed setting: off by default, only a boolean from the window (R20)', () => {
    expect(DEFAULT_SETTINGS.accountHintClosed).toBe(false)
    expect(validSettings({ accountHintClosed: true })).toEqual({ accountHintClosed: true })
    expect(validSettings({ accountHintClosed: 'sim' })).toEqual({})
  })
})

describe('session ended by Google (R19)', () => {
  test('Drive refuses the token: the card is told, and again after a restart with the local profile kept', async () => {
    const { g, fetch } = google()
    const disk = newDisk(withThisComputer())
    g.recusar = true
    const conta = setup(fetch, disk)
    await conta.start()
    expect(conta.get()).toMatchObject({ user: null, error: 'signed-out', ended: true })
    expect(disk.cofre.valor).toBeNull()
    expect(disk.limpou).toBe(0)
    // Restart: no vault, the local profile still has this computer.
    const after = setup(fetch, disk)
    await after.load()
    expect(after.get()).toMatchObject({ user: null, ended: true })
    // Signing in again clears it.
    g.recusar = false
    disk.cofre.valor = STORED
    const again = setup(fetch, disk)
    await again.start()
    expect(again.get()).toMatchObject({ user: { name: 'Ana' }, ended: false })
  })

  test('not after "Sair" nor after "Apagar meus dados do Drive", also after a restart', async () => {
    const { fetch } = google()
    const out = newDisk(withThisComputer())
    const conta = setup(fetch, out)
    await conta.start()
    expect(await conta.signOut()).toMatchObject({ user: null, ended: false })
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

  test('a computer never signed in: nothing to explain', async () => {
    const { fetch } = google()
    const disk = newDisk()
    disk.cofre.valor = null
    const conta = setup(fetch, disk)
    await conta.load()
    expect(conta.get()).toMatchObject({ user: null, ended: false })
  })
})
