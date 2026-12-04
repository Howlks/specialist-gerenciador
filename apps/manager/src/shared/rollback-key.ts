// The key of an installed thing in the window's rollback parameter: the terminal's `rollback` checks it before opening the window, and the window
// reads it with the same rule. The key only picks an entry the agent looks up (the rollback still needs the click in the window)
// and the window shows it as text, so any text without control characters goes, up to 200 characters: a skill folder with a
// space or an accent included.
export const ROLLBACK_KEY_RE = /^[^\x00-\x1f\x7f]{1,200}$/

export const isRollbackKey = (key: unknown): key is string => typeof key === 'string' && ROLLBACK_KEY_RE.test(key)
