// The connector tools that only read the catalog (docs/specs/core/mcp-connector.md), one copy for the local connector
// (packages/cli/src/mcp/tools.ts) and the hosted one (workers/connector). No `node:*`: it also runs in a Worker.
import { advancedPacksOf, advancedText, indexCatalog, isAdvanced, isAdvancedItem, localizeCatalog, packHasAdvanced } from './catalog.ts'
import { toolDesc, type ConnectorTool } from './connector-tools.ts'
import { securityLabel, type SecurityLabel } from './filters.ts'
import type { CoreLang } from './lang.ts'
import { isPrivate } from './private-catalog.ts'
import { searchRequest } from './request-search.ts'
import type { Catalog, CatalogItem, Pack } from './types.ts'

export type Lang = CoreLang
type Localizable = { en?: Record<string, unknown> } & Record<string, unknown>
/** A text of an item or a pack in the connector's language; Portuguese when it has no English one. */
export const pick = (m: CatalogItem | Pack, f: string, lang: Lang): string => {
  const x = m as Localizable
  return String((lang === 'en' && x.en && x.en[f]) || x[f] || '')
}
type Seg = { level?: string; reviewed?: { level?: string } }

/** What the label next to the seal means (security-phase-2 R13), in the connector's language; never a promise of safety. */
export const SECURITY_LABEL_NOTES: Record<SecurityLabel, Record<Lang, string>> = {
  blocked: { pt: 'A curadoria bloqueou este item: ele não instala.', en: 'Curation blocked this item: it does not install.' },
  risk: { pt: 'A análise achou um risco: avise a pessoa e só instale se ela confirmar.', en: 'The analysis found a risk: tell the user and install only if they confirm.' },
  'not-analyzed': { pt: 'A análise não leu o código deste item: grande demais, erro ao baixar ou nada que ela leia.', en: "The analysis did not read this item's code: too large, a download error or nothing it reads." },
  pinned: { pt: 'A instalação usa uma versão fixa, que não muda sozinha: o commit analisado ou uma versão exata do pacote.', en: 'The install uses a pinned version that does not change on its own: the analyzed commit or an exact package version.' },
  analyzed: { pt: 'Foi analisado, mas a instalação pega a versão mais recente do autor, que pode ser mais nova que a analisada.', en: "It was analyzed, but the install takes the author's latest version, which may be newer than the analyzed one." },
}

function itemCard(m: CatalogItem, lang: Lang, packs: readonly Pack[]) {
  const security = m.security as Seg | undefined
  return {
    id: m.id,
    name: pick(m, 'name', lang),
    kind: m.kind,
    summary: pick(m, 'sub', lang),
    stars: m.gh?.stars || 0,
    official: !!m.official,
    security: security ? security.reviewed?.level || security.level || null : null,
    securityLabel: securityLabel(m),
    worksIn: m.env,
    advancedUse: isAdvancedItem(m, packs),
    ...(isPrivate(m) ? { private: true } : {}),
  }
}

/**
 * A connector's tools as its author lists them (connector-tools.md R5), with the descriptions in the connector's
 * language and the build's estimate (computed here for a catalog built before it); null without a list.
 */
function connectorTools(m: CatalogItem, lang: Lang, tokens?: Tokens) {
  if (!Array.isArray(m.tools) || !m.tools.length) return null
  return {
    source: m.toolsSource || 'author',
    checkedAt: m.toolsCheckedAt || null,
    estimatedTokens: typeof m.toolsTok === 'number' ? m.toolsTok : (tokens?.(m.tools) ?? null),
    estimateNote: "Names and descriptions only; the input schemas are left out, so the real cost is higher. The list is the author's and may differ from what the installed version sends.",
    list: m.tools.map((t) => ({ name: t.name, description: toolDesc(t, lang === 'en') })),
  }
}

/** Advanced use: the risk (and the network warning) the agent needs to show the user before installing. */
export const advancedWarning = (m: CatalogItem | Pack, lang: Lang) =>
  isAdvanced(m) ? { risk: advancedText(m, 'risk', lang), network: advancedText(m, 'network', lang) || null } : null

/** The definitions of the three tools, as tools/list sends them (`short` is for the local connector's compact mode). */
export const CATALOG_TOOLS = [
  {
    name: 'search_catalog',
    short: 'Find packs and projects (plugins, skills, MCP, apps) in the Specialist Agent catalog for a request, in English or Portuguese.',
    description: 'Search the Specialist Agent catalog of GitHub projects, each with an automatic security analysis, for AI coding agents and local AI (plugins, mods, skills, MCP connectors, desktop apps), and its ready-made packs. Use it when the user wants a new capability (video, voice, games, design, reverse engineering...): pass what they want to make, in their own words, in English or Portuguese. Returns the best packs (install one with "pack:<id>") and the best projects, most relevant first, with a security level (ok, warning = review first, risk) and a securityLabel: pinned installs a pinned version (the analyzed commit or an exact package version), analyzed may install a newer version, not-analyzed means the code was not read, blocked means curation blocked it. Items with advancedUse: true carry a risk warning (see get_item) that the user must read before installing.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'What the user wants to make, or words, e.g. "an app with a database for my orders", "voice clone", "ghidra"' }, kind: { type: 'string', enum: ['plugin', 'mod', 'skill', 'agent', 'rule', 'mcp', 'app', 'lib', 'cli'] }, limit: { type: 'number', minimum: 1, maximum: 30 } }, required: ['query'] },
  },
  {
    name: 'get_item',
    short: 'One catalog item, with a guide to explain it before installing and its risk warning when advancedUse.',
    description: "Full details of one catalog item: what it does, how to use it, requirements, whether it runs on this PC, its security analysis, the packs it belongs to, the tools its author lists for an MCP connector, and the guide in plain words. Before you offer to install it, explain with the guide: what the item is and how it works, what changes on the computer, one change at a time, and what the analysis read and did not read (say it when the code was not read).",
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'list_packs',
    short: 'List ready-made packs, optionally by theme.',
    description: 'List the ready-made packs (combos of items), optionally by theme: terminal, games, design, media (video/voice/image), dev, local, reverse (reverse engineering).',
    inputSchema: { type: 'object', properties: { theme: { type: 'string' } } },
  },
]

/** What search_catalog returns by default: few and good. */
const SEARCH_ITEMS = 6
const SEARCH_PACKS = 3
/** An honest answer when nothing fits: the AI must not make a project up. */
const NOTHING_FOUND = 'Nothing in the catalog fits this request. Tell the user so; do not make up a project. You can try other words, or list_packs to see everything there is.'
const REFUSED_FOUND = 'The team policy refuses what the catalog has for this request. Tell the user so; do not look for another way to install it. Run specialist-agent policy to see which file decides.'

type Args = Record<string, unknown>
type Output = Record<string, unknown>
/** The estimate of a tool list needs a Node library, so the caller passes it in; the public catalog already has the number. */
type Tokens = (tools: readonly ConnectorTool[]) => number

export interface CatalogToolOptions {
  catalog: Catalog
  lang: Lang
  /** Whether an item runs on this computer. Without it (hosted: no computer to read), the answer has no `runsOnThisPC`. */
  runs?: (m: CatalogItem) => { k: string; t: unknown }
  /** The guide in plain words (`mcp-guide.ts`); the connector says which computer it is about. */
  guide: (m: CatalogItem, args: Args) => Output
  tokens?: Tokens
  /**
   * What the team policy lets install, read on every search (team-policy.md); an object with `error` when a policy file
   * is not valid. Without it (hosted: no computer, no policy), everything.
   */
  allowed?: () => Catalog | { error: string; problems: string[] }
  /** The next step, which names tools of that connector. */
  tip: string
}

/** Each tool returns an object; the server turns it into JSON text for the agent. */
export function catalogTools({ catalog, lang, runs, guide, tokens, allowed, tip }: CatalogToolOptions) {
  const index = indexCatalog(catalog)
  return {
    search_catalog({ query, kind, limit = SEARCH_ITEMS }: Args): Output {
      const part = allowed?.() ?? catalog
      if ('error' in part) return { ...part, items: [] }
      const search = (only: Catalog) => searchRequest(String(query ?? ''), catalog, { kind: kind ? String(kind) : undefined, allowed: only })
      const whole = search(catalog)
      const { packs, items } = part === catalog ? whole : search(part)
      const { unmatched } = whole
      // Only a count: the AI does not offer what an install would refuse, and does not say the catalog has nothing either.
      const hidden = part === catalog ? 0 : whole.items.filter((m) => !part.items.includes(m)).length + whole.packs.filter((p) => !part.packs.includes(p)).length
      const byPolicy = hidden ? { hiddenByPolicy: hidden } : {}
      if (!packs.length && !items.length) return { total: 0, packs: [], items: [], ...byPolicy, message: hidden ? REFUSED_FOUND : NOTHING_FOUND }
      const list = items.slice(0, Math.min(30, Math.max(1, Number(limit) || SEARCH_ITEMS)))
      return {
        total: items.length,
        packs: packs.slice(0, SEARCH_PACKS).map((p) => ({ id: p.id, target: `pack:${p.id}`, name: pick(p, 'name', lang), goal: pick(p, 'goal', lang), items: p.mods, advancedUse: packHasAdvanced(p, index.byId) })),
        items: list.map((m) => itemCard(m, lang, catalog.packs)),
        // Said out loud, so the AI does not present a partial answer as a full one.
        notInCatalog: unmatched.length ? unmatched : null,
        ...byPolicy,
        tip: `${tip} notInCatalog: words of the request that no project mentions; say so if they matter.`,
      }
    },
    get_item(args: Args): Output {
      const { id } = args
      const m = index.byId[String(id || '').toLowerCase()]
      if (!m) return { error: `Unknown id "${id}". Use search_catalog first.` }
      const v = runs?.(m)
      return {
        ...itemCard(m, lang, catalog.packs),
        guide: guide(m, args),
        securityLabelNote: (() => {
          const label = securityLabel(m)
          return label ? SECURITY_LABEL_NOTES[label][lang] : null
        })(),
        repo: `https://github.com/${m.repo}`,
        whatItDoes: pick(m, 'what', lang),
        howToUse: pick(m, 'run', lang),
        note: pick(m, 'note', lang) || null,
        advancedWarning: advancedWarning(m, lang),
        advancedPacks: advancedPacksOf(m.id, catalog.packs).map((p) => ({ id: p.id, ...advancedWarning(p, lang) })),
        level: m.lvl,
        ...(v ? { runsOnThisPC: { verdict: v.k, detail: v.t } } : {}),
        license: m.gh?.license || null,
        lastChange: m.gh?.push || null,
        securityCheck: m.security || null,
        packs: catalog.packs.filter((p) => p.mods.includes(m.id)).map((p) => ({ id: p.id, name: pick(p, 'name', lang) })),
        tools: connectorTools(m, lang, tokens),
      }
    },
    list_packs({ theme }: Args = {}): Output {
      const list = catalog.packs.filter((p) => !theme || p.theme === theme)
      return { themes: localizeCatalog(catalog, lang).themes || {}, packs: list.map((p) => ({ id: p.id, theme: p.theme || null, name: pick(p, 'name', lang), pitch: pick(p, 'pitch', lang), goal: pick(p, 'goal', lang), items: p.mods, advancedUse: packHasAdvanced(p, index.byId), advancedWarning: advancedWarning(p, lang), advancedItems: p.mods.filter((id) => isAdvanced(index.byId[id])), ...(isPrivate(p) ? { private: true } : {}) })) }
    },
  }
}
