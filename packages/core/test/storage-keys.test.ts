// The browser storage keys: one table, English only.
import { describe, expect, it } from 'vitest'
import { STORAGE_KEYS } from '../src/storage-keys.ts'

describe('the storage keys', () => {
  it('the table holds exactly the English keys', () => {
    expect(STORAGE_KEYS).toEqual({ windowKey: 'sa-window-key', account: 'sa-account', profile: 'sa-profile', githubLogin: 'sa-github-login' })
  })
})
