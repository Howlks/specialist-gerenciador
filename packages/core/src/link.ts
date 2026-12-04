// specialist-agent:// links that the site opens with one click ("Instalar", "Remover", "Desligar").
// The system hands the link to the agent's terminal (registered only for the user, never for the whole computer),
// which starts the agent if needed and opens the manager with the plan. Nothing runs without the user confirming in the window.
//
// Format: specialist-agent://<action>?ids=<target>,<target>
//   action: install, remove or disable
//   target: catalog item id, combo:<pack id> or an SA- code
// Anything else (another action, another parameter, user, port, #, id outside the catalog) rejects the whole link.
import { decodeCode, encodeSetup } from './codes.ts'
import type { CatalogIndex } from './types.ts'

export const PROTOCOL = 'specialist-agent'
export const LINK_ACTIONS = ['install', 'remove', 'disable'] as const
export type LinkAction = (typeof LINK_ACTIONS)[number]

/**
 * The 3.2.0 action names, kept only as hidden compatibility (planned/english-names.md, P2). Every agent reads them, and an
 * installed 3.2.0 agent reads only them until it updates itself: so `readLink` accepts them for good, and the site still
 * builds them (`buildLink` with `legacy`) until the owner moves it to the English ones. This file is the only source
 * file that names them; packages/core/test/link.test.ts checks each one and that no other source file builds them.
 */
export const LEGACY_LINK_ACTIONS: Readonly<Record<string, LinkAction>> = { instalar: 'install', remover: 'remove', desligar: 'disable' }

/** The window URL parameter of each action (a public contract that keeps its 3.2.0 name until planned/english-names.md P3). */
const WINDOW_PARAMETER: Readonly<Record<LinkAction, string>> = { install: 'instalar', remove: 'remover', disable: 'desligar' }

export interface LinkRequest {
  action: LinkAction
  /** The targets as they came (ids, combo:<id> and SA- codes), without repeats. */
  targets: string[]
  /** The catalog items the targets ask for, without repeats. */
  ids: string[]
}

export const MAX_LINK = 2048
const MAX_TARGETS = 60
const MAX_IDS = 200
/** Above this, the install request goes as an SA- code (the address stays short). */
const MAX_IDS_IN_URL = 30
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/
const COMBO = /^combo:([a-z0-9][a-z0-9._-]{0,63})$/
const CODE = /^SA-[A-Za-z0-9_-]{2,1800}$/
// Space, control characters, quotes and backslash never appear in a valid link (the browser already encodes them).
const FORBIDDEN = /[\s\x00-\x1f\x7f"'`<>\\]/

export const isLinkAction = (v: unknown): v is LinkAction => typeof v === 'string' && (LINK_ACTIONS as readonly string[]).includes(v)

/** Reads a specialist-agent:// link. Returns null when any part is not on the allowlist. */
export function readLink(link: unknown, index: Pick<CatalogIndex, 'byId' | 'packById'>): LinkRequest | null {
  const text = typeof link === 'string' ? link.trim() : ''
  if (!text || text.length > MAX_LINK || FORBIDDEN.test(text)) return null
  let u: URL
  try {
    u = new URL(text)
  } catch {
    return null
  }
  if (u.protocol !== PROTOCOL + ':' || u.username || u.password || u.port || u.hash) return null
  const host = u.hostname.toLowerCase()
  const action = isLinkAction(host) ? host : Object.hasOwn(LEGACY_LINK_ACTIONS, host) ? LEGACY_LINK_ACTIONS[host]! : null
  if (!action || (u.pathname !== '' && u.pathname !== '/')) return null
  const keys = [...u.searchParams.keys()]
  if (keys.length !== 1 || keys[0] !== 'ids') return null
  const parts = String(u.searchParams.get('ids') || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  if (!parts.length || parts.length > MAX_TARGETS) return null
  const targets: string[] = []
  const ids: string[] = []
  const add = (id: string) => {
    if (!ids.includes(id)) ids.push(id)
  }
  for (const part of parts) {
    const lower = part.toLowerCase()
    const combo = COMBO.exec(lower)
    if (ID.test(lower) && index.byId[lower]) {
      add(lower)
      if (!targets.includes(lower)) targets.push(lower)
    } else if (combo && index.packById[combo[1]!]) {
      index.packById[combo[1]!]!.mods.forEach(add)
      if (!targets.includes(lower)) targets.push(lower)
    } else if (CODE.test(part)) {
      const fromCode = decodeCode(part)
      if (!fromCode.length || !fromCode.every((id) => index.byId[id])) return null
      fromCode.forEach(add)
      if (!targets.includes(part)) targets.push(part)
    } else return null
  }
  if (!ids.length || ids.length > MAX_IDS) return null
  return { action, targets, ids }
}

/**
 * Builds a link. The targets go separated by commas, each one encoded. `legacy`: the action under its 3.2.0 name, which
 * every installed agent reads (the site, until the owner moves it to the English names; planned/english-names.md P2).
 */
export function buildLink(action: LinkAction, targets: readonly string[], { legacy = false }: { legacy?: boolean } = {}): string {
  const name = legacy ? Object.keys(LEGACY_LINK_ACTIONS).find((old) => LEGACY_LINK_ACTIONS[old] === action)! : action
  return `${PROTOCOL}://${name}?ids=${targets.map(encodeURIComponent).join(',')}`
}

/** Where the manager window goes: the install plan or the confirmation to remove or disable. */
export function requestPath(p: Pick<LinkRequest, 'action' | 'ids'>): string {
  const list = p.ids.map(encodeURIComponent).join(',')
  if (p.action === 'install') return p.ids.length > MAX_IDS_IN_URL ? '/?codigo=' + encodeURIComponent(encodeSetup(p.ids)) : `/?${WINDOW_PARAMETER.install}=${list}`
  return `/?${WINDOW_PARAMETER[p.action]}=${list}`
}
