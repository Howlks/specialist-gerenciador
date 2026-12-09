// Keys the manager window and the site keep in the browser's storage (planned/english-names.md, P3).
//
// Why the old names still exist: a browser that opened a 3.2.0 window or an older site keeps its key under the 3.2.0
// name. Each key moves read-old-write-new: read the English key, else the old one; write the English one; delete the old
// one. `migrateStorageKeys` does that once, before the first read; after it, the code reads and writes only English keys.
// For how long: 6 months after the first release with P3, then an owner decision (planned/english-names.md R3, R11).
//
// Hidden means: nothing else names the old keys. This file is the only source file that lists them;
// packages/core/test/storage-keys.test.ts checks each one and that no other source file names them.

/**
 * The keys: the window key of the manager window (`localStorage` of 127.0.0.1:<port>), the site's Google session and
 * profile, and the GitHub username typed on the site's account page (site/account-page.md R15; it has no 3.2.0 name).
 */
export const STORAGE_KEYS = {
  windowKey: 'sa-window-key',
  account: 'sa-account',
  profile: 'sa-profile',
  githubLogin: 'sa-github-login',
} as const

/** English key → 3.2.0 key. */
export const LEGACY_STORAGE_KEYS: Readonly<Record<string, string>> = {
  [STORAGE_KEYS.windowKey]: 'sa-janela',
  [STORAGE_KEYS.account]: 'sa-conta',
  [STORAGE_KEYS.profile]: 'sa-perfil',
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/**
 * Moves every old key this storage still holds to its English name, unless the English one is already there (then the
 * English value wins), and deletes the old key. Blocked or missing storage: nothing happens.
 */
export function migrateStorageKeys(storage: Store | null | undefined): void {
  if (!storage) return
  for (const [key, old] of Object.entries(LEGACY_STORAGE_KEYS)) {
    try {
      const value = storage.getItem(old)
      if (value === null) continue
      if (storage.getItem(key) === null) storage.setItem(key, value)
      storage.removeItem(old)
    } catch {
      // storage blocked or full: the old key stays for the next time
    }
  }
}
