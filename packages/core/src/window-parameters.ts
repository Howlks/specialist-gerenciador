// The manager window's URL parameters. The window reads, and the site and the terminal write, only these names.

/** The window's parameters: install (`a,b`), code (`SA-...`), remove, disable, rollback (`<key>`) and from (`terminal`). */
export const WINDOW_PARAMETERS = ['install', 'code', 'remove', 'disable', 'rollback', 'from'] as const
export type WindowParameter = (typeof WINDOW_PARAMETERS)[number]

/** The name the site and the terminal write in a window address: checked against the list above. */
export const windowParameter = (name: WindowParameter): string => name

/** A parameter of the window address. An empty value counts as absent. */
export function readWindowParameter(query: URLSearchParams, name: WindowParameter): string | null {
  return query.get(name) || null
}
