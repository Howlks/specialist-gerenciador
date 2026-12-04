// The manager window's URL parameters (planned/english-names.md, P3). The window reads each one under its English name
// and, for good, under its 3.2.0 name: old names live in bookmarks, pages and links other people wrote.
//
// Why the writers still write the old names: a 3.2.0 window knows only them. The site's fallback links and the terminal
// open whatever window the installed agent serves, so they write the 3.2.0 names (`windowParameter`) until the owner's
// cutover, together with the specialist-agent:// action names (planned/english-names.md R8 and R11).
//
// Hidden means: nothing else names the old parameters. This file is the only source file that lists them;
// packages/core/test/window-parameters.test.ts checks each one and that no other source file, script or user doc names them.

/** The window's parameters: install (`a,b`), code (`SA-...`), remove, disable, rollback (`<key>`) and from (`terminal`). */
export const WINDOW_PARAMETERS = ['install', 'code', 'remove', 'disable', 'rollback', 'from'] as const
export type WindowParameter = (typeof WINDOW_PARAMETERS)[number]

/** English → 3.2.0 name. */
export const LEGACY_WINDOW_PARAMETERS: Readonly<Record<WindowParameter, string>> = {
  install: 'instalar',
  code: 'codigo',
  remove: 'remover',
  disable: 'desligar',
  rollback: 'voltar',
  from: 'de',
}

/**
 * The name the site and the terminal write in a window address: the 3.2.0 one, which every window reads. Owner step
 * (cutover, with the specialist-agent:// actions of planned/english-names.md R8): return `name` and change the tests.
 */
export const windowParameter = (name: WindowParameter): string => LEGACY_WINDOW_PARAMETERS[name]

/** A parameter of the window address: its English name first, else its 3.2.0 name. An empty value counts as absent. */
export function readWindowParameter(query: URLSearchParams, name: WindowParameter): string | null {
  return query.get(name) || query.get(LEGACY_WINDOW_PARAMETERS[name]) || null
}
