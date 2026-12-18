/** Key of the state saved in this browser, the same as the old site. */
export const STATE_KEY = 'specialist-agent-v1'

/** This browser's localStorage; null in an incognito tab with storage blocked or outside the browser. */
export function browserStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

// localStorage with protection: in an incognito tab, with storage blocked or outside the browser, nothing breaks.
export function readJSON(key: string): unknown {
  try {
    const text = browserStorage()?.getItem(key)
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}

export function writeJSON(key: string, value: unknown): void {
  try {
    browserStorage()?.setItem(key, JSON.stringify(value))
  } catch {
    // no storage: the state only lasts in this tab
  }
}

export function removeKey(key: string): void {
  try {
    browserStorage()?.removeItem(key)
  } catch {
    // no storage
  }
}
