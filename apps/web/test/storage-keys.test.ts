// The keys an older site left in this browser move to their English names on the first read (planned/english-names.md R11):
// the Google session and the last profile stay, under the new keys only.
import { describe, expect, it } from 'vitest'
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS } from '@specialist-agent/core/storage-keys'
import { emptyProfile } from '@specialist-agent/sync/profile'
import { _internal, createWebLogin } from '@specialist-agent/sync/web'
import { storedProfile } from '@/features/account/sync'
import { browserStorage } from '@/lib/storage'

const old = (key: string) => LEGACY_STORAGE_KEYS[key]!

describe('storage keys of an older site', () => {
  it('the sync package stores the session under the table key', () => {
    expect(_internal.STORAGE_KEY).toBe(STORAGE_KEYS.account)
  })

  it('the last profile stored under the old key is read, and moves to the English key', () => {
    const profile = emptyProfile(new Date('2026-12-01T00:00:00Z'))
    localStorage.setItem(old(STORAGE_KEYS.profile), JSON.stringify(profile))
    expect(storedProfile()).toEqual(profile)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.profile) || 'null')).toEqual(profile)
    expect(localStorage.getItem(old(STORAGE_KEYS.profile))).toBeNull()
  })

  it('the Google session stored under the old key still signs in, and moves to the English key', () => {
    const session = { usuario: { email: 'a@b.c', nome: 'A' }, accessToken: 't', expiraEm: Date.now() + 3_600_000 }
    localStorage.setItem(old(STORAGE_KEYS.account), JSON.stringify(session))
    const login = createWebLogin({ clientId: 'id', armazenamento: browserStorage(), carregar: async () => ({ initTokenClient: () => ({ requestAccessToken: () => undefined }) }) })
    expect(login.sessao()).toEqual(session)
    expect(localStorage.getItem(STORAGE_KEYS.account)).toBe(JSON.stringify(session))
    expect(localStorage.getItem(old(STORAGE_KEYS.account))).toBeNull()
  })
})
