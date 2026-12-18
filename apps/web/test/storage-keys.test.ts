// The site's storage keys come from one table (core/storage-keys.ts): the Google session is stored under its key.
import { describe, expect, it } from 'vitest'
import { STORAGE_KEYS } from '@specialist-agent/core/storage-keys'
import { _internal } from '@specialist-agent/sync/web'

describe('storage keys of the site', () => {
  it('the sync package stores the session under the table key', () => {
    expect(_internal.STORAGE_KEY).toBe(STORAGE_KEYS.account)
  })
})
