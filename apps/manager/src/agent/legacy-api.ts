// The 3.2.0 names of the local agent's HTTP API, kept only as hidden compatibility (planned/english-names.md, P2).
//
// Why they still exist: an installed 3.2.0 agent, its window (open, or cached by the installed app) and its MCP
// connector speak only these names, and a newer terminal from npm can meet an older agent and the other way round.
// The agent answers an old path exactly as 3.2.0 did: the same JSON keys, error codes, `/entrar` parameter and
// ready event. A new path answers only in English. The terminal tries the English path first and, when an older agent
// answers 404 (or something that is not its health JSON), tries the old one.
//
// Hidden means: nothing writes, links or documents these names as current. This file is the only source file that
// lists them; apps/manager/tests/agent/legacy-api.test.ts checks each one and that no other source file names them.
import { ROUTES, type Route } from '../shared/routes.ts'

/** Old path → English path. */
export const LEGACY_PATHS: Readonly<Record<string, Route>> = {
  '/saude': ROUTES.health,
  '/entrar': ROUTES.enter,
  '/api/eventos': ROUTES.events,
  '/api/sessao': ROUTES.session,
  '/api/janela': ROUTES.window,
  '/api/nova-janela': ROUTES.newWindow,
  '/api/pedido': ROUTES.request,
  '/api/entrada': ROUTES.entry,
  '/api/desligar': ROUTES.shutdown,
}

/** The old prefix of `/api/call/<method>` (the method names were already English). */
export const LEGACY_CALL = '/api/chamar/'

/** JSON keys of requests and responses (top level only): English → old. */
export const LEGACY_KEYS: Readonly<Record<string, string>> = {
  value: 'valor',
  error: 'erro',
  stored: 'guardado',
  code: 'codigo',
  key: 'janela',
  version: 'versao',
}

/** Error codes in `error`: English → old. `ids`, `terminal` and `host` had no Portuguese. */
export const LEGACY_ERRORS: Readonly<Record<string, string>> = {
  origin: 'origem',
  'no-session': 'sem-sessao',
  method: 'metodo',
  'content-type': 'tipo',
  body: 'corpo',
  confirm: 'confirmar',
  warnings: 'avisos',
  argument: 'argumento',
  internal: 'interno',
  window: 'janela',
  'not-found': 'nao-achei',
  path: 'caminho',
}

/** Query parameters of the entry path: English → old. */
export const LEGACY_QUERY: Readonly<Record<string, string>> = { to: 'ir' }

/** The ready event of the events stream: English → old. */
export const LEGACY_EVENTS: Readonly<Record<string, string>> = { ready: 'pronto' }

/** The window key header 3.2.0 windows send. */
export const LEGACY_WINDOW_HEADER = 'x-sa-janela'

/** The session cookie 3.2.0 set (`sa_sessao_<port>`, valid for a year). */
export const LEGACY_COOKIE = 'sa_sessao'

/** The English path of an old one (`/api/chamar/x` included), or null when the path is not an old one. */
export function currentPath(path: string): string | null {
  if (path.startsWith(LEGACY_CALL)) return ROUTES.call + path.slice(LEGACY_CALL.length)
  return Object.hasOwn(LEGACY_PATHS, path) ? LEGACY_PATHS[path]! : null
}

/** The old path of an English one (`/api/call/x` included), or null when it had no other name. */
export function legacyPath(path: string): string | null {
  if (path.startsWith(ROUTES.call)) return LEGACY_CALL + path.slice(ROUTES.call.length)
  return Object.keys(LEGACY_PATHS).find((old) => LEGACY_PATHS[old] === path) ?? null
}

/** The address that opens the window with a single-use entry code; for an agent older than the English paths, its old path and parameter. */
export function entryAddress(base: string, code: string, to: string, legacy = false): string {
  return legacy ? `${base}${legacyPath(ROUTES.enter)}?c=${code}&${LEGACY_QUERY.to}=${encodeURIComponent(to)}` : `${base}${ROUTES.enter}?c=${code}&to=${encodeURIComponent(to)}`
}

const invert = (t: Readonly<Record<string, string>>): Record<string, string> => Object.fromEntries(Object.entries(t).map(([en, pt]) => [pt, en]))
const OLD_KEYS = invert(LEGACY_KEYS)
const OLD_ERRORS = invert(LEGACY_ERRORS)

function rename(body: unknown, keys: Record<string, string>, errors: Record<string, string>): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body
  return Object.fromEntries(
    Object.entries(body).map(([k, v]) => {
      const name = Object.hasOwn(keys, k) ? keys[k]! : k
      const isError = name === 'error' || name === 'erro'
      return [name, isError && typeof v === 'string' && Object.hasOwn(errors, v) ? errors[v] : v]
    }),
  )
}

/** A response for an old path: the top-level keys and the error code as 3.2.0 wrote them. `value` is not touched. */
export const toLegacy = (body: unknown) => rename(body, LEGACY_KEYS as Record<string, string>, LEGACY_ERRORS as Record<string, string>)

/** A request body that came to an old path, or a response an older agent sent: the top-level keys and error code in English. */
export const fromLegacy = (body: unknown) => rename(body, OLD_KEYS, OLD_ERRORS)
