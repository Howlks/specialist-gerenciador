/** Key of the state saved in this browser, the same as the old site. */
export const STATE_KEY = 'specialist-agent-v1'

// localStorage with protection: in an incognito tab, with storage blocked or outside the browser, nothing breaks.
export function readJSON(key: string): unknown {
  try {
    const text = globalThis.localStorage?.getItem(key)
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}

export function writeJSON(key: string, value: unknown): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value))
  } catch {
    // no storage: the state only lasts in this tab
  }
}
