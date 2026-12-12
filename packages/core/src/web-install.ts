// Install from the site, without the manager (site/install-with-ai.md): the AIs the site offers and the path each one
// accepts for an item. Pure code, the same in the browser and in Node: no `node:*` and no `core/node/*` imports.

/** The AIs the site asks for, in the order of the list. `claude` is Claude Code, the same id as the controller's. */
export const WEB_AIS = ['gerenciador', 'claude', 'claude-web', 'cursor', 'vscode'] as const
export type WebAI = (typeof WEB_AIS)[number]

/** An `ia` value as read from the site state: one of `WEB_AIS`, or `''` for anything else (R1). */
export function readAI(x: unknown): WebAI | '' {
  return WEB_AIS.find((a) => a === x) ?? ''
}

/** The AIs to offer: `gerenciador` only with a published agent, and then first (R3). */
export function aiChoices(hasAgent: boolean): WebAI[] {
  return WEB_AIS.filter((a) => a !== 'gerenciador' || hasAgent)
}

/** The AI that applies: `gerenciador` without a published agent counts as not chosen (R3). */
export function effectiveAI(ia: WebAI | '', hasAgent: boolean): WebAI | '' {
  return ia === 'gerenciador' && !hasAgent ? '' : ia
}

/** The fields of an item the table reads. The site's item and the catalog item both fit. */
export interface WebInstallItem {
  id: string
  kind: string
  env: readonly string[]
  chat?: string
  i: { t: string; c?: readonly string[] }
}

/**
 * The path of one item in one AI (R4):
 * - `manager`: the manager's "Instalar" button (`specialist-agent://`);
 * - `commands`: the item's own commands, in order;
 * - `builtin`: it already comes in the Claude chat;
 * - `none`: no path in this AI; the site shows today's path (manager or scripts).
 */
export type WebPath = { kind: 'manager' } | { kind: 'commands'; commands: string[] } | { kind: 'builtin' } | { kind: 'none' }

const CLAUDE_CODE_KINDS: readonly string[] = ['plugin', 'mod', 'skill', 'mcp']

/** The first row of the table that matches the AI and the item (R4). */
export function webPath(ai: WebAI, item: WebInstallItem): WebPath {
  if (ai === 'gerenciador') return { kind: 'manager' }
  if (ai === 'claude' && CLAUDE_CODE_KINDS.includes(item.kind) && item.env.includes('ccpc') && item.i.t === 'cmd') {
    const commands = (item.i.c ?? []).filter((c) => typeof c === 'string' && c.trim() !== '')
    if (commands.length) return { kind: 'commands', commands }
  }
  if (ai === 'claude-web' && item.chat === 'builtin') return { kind: 'builtin' }
  return { kind: 'none' }
}

/** A pack or My setup, item by item, in the given order; the items with no path come apart, for the end (R5). */
export function webPlan<T extends WebInstallItem>(ai: WebAI, items: readonly T[]): { paths: { item: T; path: Exclude<WebPath, { kind: 'none' }> }[]; none: T[] } {
  const paths: { item: T; path: Exclude<WebPath, { kind: 'none' }> }[] = []
  const none: T[] = []
  for (const item of items) {
    const path = webPath(ai, item)
    if (path.kind === 'none') none.push(item)
    else paths.push({ item, path })
  }
  return { paths, none }
}
