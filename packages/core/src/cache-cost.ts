// When a change makes the open Claude Code sessions read everything again (manager/cache-cost-warning.md R6).

/** What Claude Code loads only in a new session: an open one keeps its prompt, and its cache. */
const NEXT_SESSION: readonly string[] = ['mcp', 'plugin', 'agent']

/** Whether changing these items of `ai` costs the open sessions their cache. */
export const costsCache = (ai: string, kinds: readonly string[]): boolean => ai === 'claude' && kinds.some((k) => !NEXT_SESSION.includes(k))
