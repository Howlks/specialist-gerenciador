// The local agent's HTTP API: its paths, the window key header, the session cookie and the events' ready message.
// The window, the terminal, the MCP connector and the scripts use only these names. The 3.2.0 names live in
// apps/manager/src/agent/legacy-api.ts, the only file that may name them (planned/english-names.md, P2).

export const ROUTES = {
  /** GET, no session: `{ app, version, pid }`. Tells the terminal whether the port is this user's agent. */
  health: '/health',
  /** GET `?c=<entry code>&to=<path>`: trades the single-use entry code for the session cookie and the window key claim. */
  enter: '/enter',
  /** GET: the Server-Sent Events of the open windows. */
  events: '/api/events',
  /** GET: 200 while the session is valid. */
  session: '/api/session',
  /** POST `/api/call/<method>` with the arguments as a JSON array: `{ ok, value }` or `{ ok: false, error }`. */
  call: '/api/call/',
  /** POST `{ code }`: the claim that came in the URL `#` becomes the window key, `{ key }`. */
  window: '/api/window',
  /** POST: a window without the key asks the agent to open one that can confirm. */
  newWindow: '/api/new-window',
  /** POST `{ ids }`: an install request from the terminal or the MCP connector. */
  request: '/api/request',
  /** POST, terminal only: a new single-use entry code, `{ code }`. */
  entry: '/api/entry',
  /** POST, terminal only: stops the agent. */
  shutdown: '/api/shutdown',
} as const

export type Route = (typeof ROUTES)[keyof typeof ROUTES]

/** The window key goes in this header; without it, nothing that changes the computer runs. */
export const WINDOW_HEADER = 'x-sa-window'

/** The session cookie, with the port in its name (`sa_session_<port>`). */
export const COOKIE = 'sa_session'

/** The URL fragment that carries the window key claim after entering (`#sa-window=<claim>`). */
export const CLAIM_FRAGMENT = 'sa-window'

/** The first event of every events connection, with the agent version: a window that dropped reloads on it. */
export const READY_EVENT = 'ready'
