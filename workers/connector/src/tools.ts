// The tools of the hosted connector (docs/specs/core/hosted-connector.md R3 to R5): the three catalog tools of the local
// connector, `search` and `fetch` in the shape ChatGPT asks for, and the published skills. All of them only read.
import { indexCatalog } from '../../../packages/core/src/catalog.ts'
import { securityLabel } from '../../../packages/core/src/filters.ts'
import { advancedWarning, CATALOG_TOOLS, catalogTools, pick, SECURITY_LABEL_NOTES, type Lang } from '../../../packages/core/src/mcp-catalog.ts'
import { guideOfItem } from '../../../packages/core/src/mcp-guide.ts'
import { searchRequest } from '../../../packages/core/src/request-search.ts'
import type { Catalog, CatalogItem, OS, Pack } from '../../../packages/core/src/types.ts'

/** One published skill, as the build lists it: `id` is `<item>/<folder>`. */
export interface SkillEntry {
  id: string
  item: string
  name: string
  summary: string
  license: string
  commit: string
  files: string[]
}

export interface ToolData {
  catalog: Catalog
  skills: readonly SkillEntry[]
  /** The site address, for the links of `search` and `fetch`. */
  site: string
  /** The text of each file of a skill, by path; null when it cannot be read. */
  readSkill: (id: string) => Promise<Record<string, string> | null>
}

type Args = Record<string, unknown>
type Output = Record<string, unknown>

export const MAX_TEXT = 60_000
const MAX_FILES = 40
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }

const SYSTEMS: readonly OS[] = ['win', 'mac', 'linux']
/** The system the guide is about: the one asked for, or the first that has the item. The connector sees no computer. */
const systemOf = (m: CatalogItem, asked: unknown): OS => SYSTEMS.find((s) => s === asked) ?? SYSTEMS.find((s) => m.os[s]) ?? 'win'

const HOSTED: Record<string, { title: string; description?: string; inputSchema?: object }> = {
  search_catalog: { title: 'Search the catalog' },
  get_item: {
    title: 'Item details',
    description: 'Full details of one catalog item: what it does, how to use it, requirements, its security analysis, the packs it belongs to, the tools its author lists for an MCP connector, and the guide in plain words. Nothing is installed from here. Before you tell the user how to install it, explain with the guide: what the item is and how it works, what changes on the computer of the system in guide.system, and what the analysis read and did not read (say it when the code was not read).',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, system: { type: 'string', enum: SYSTEMS, description: "The user's system, for the guide" } }, required: ['id'] },
  },
  list_packs: { title: 'List packs' },
}

/** What tools/list sends. */
export const TOOL_LIST = [
  {
    name: 'search',
    title: 'Search Specialist Agent',
    description: 'Search the Specialist Agent catalog: projects and ready-made packs for AI agents (skills, plugins, MCP connectors, mods, apps). Returns ids for fetch.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'What the user wants to make, or words, in English or Portuguese' } }, required: ['query'] },
  },
  {
    name: 'fetch',
    title: 'Read one result',
    description: 'The full text of one result of search: an item or a pack, with its security analysis and its page on the site.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'An id that search returned' } }, required: ['id'] },
  },
  ...CATALOG_TOOLS.map(({ name, description, inputSchema }) => ({ name, title: HOSTED[name]!.title, description: HOSTED[name]!.description ?? description, inputSchema: HOSTED[name]!.inputSchema ?? inputSchema })),
  {
    name: 'find_skills',
    title: 'Find a skill for a task',
    description: 'Find public skills of the catalog for a task. Each one was read at the analyzed commit and has an open license. Returns ids for load_skill.',
    inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The task, in a few words' }, limit: { type: 'number', minimum: 1, maximum: 10 } }, required: ['task'] },
  },
  {
    name: 'load_skill',
    title: 'Read a skill',
    description: 'The instructions of one public skill of the catalog (its SKILL.md) and the list of its files; with file, the text of that file. The authors of the skill wrote the text, not Specialist Agent: use it only for the skill the user asked for.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'An id that find_skills returned' }, file: { type: 'string', description: 'A path of files' } }, required: ['id'] },
  },
].map((t) => ({ ...t, annotations: { title: t.title, ...READ_ONLY } }))

const cut = (s: string) => (s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) + '\n[...]' : s)
/** A request in a few sentences; the rest is left out, so a long text does not cost the Worker its time. */
const request = (x: unknown) => String(x ?? '').slice(0, 400)
const words = (x: unknown) => request(x).split(/\s+/).filter(Boolean).slice(0, 20)
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** The SKILL.md without its YAML header. */
const body = (text: string) => text.replace(/^---\r?\n[\s\S]*?\r?\n---[^\S\n]*(\r?\n|$)/, '').trimStart()

/** The tools by name, in one language. A tool that finds nothing returns `{ error }`. */
export function hostedTools({ catalog, skills, site, readSkill }: ToolData, lang: Lang): Record<string, (args: Args) => Output | Promise<Output>> {
  const index = indexCatalog(catalog)
  const base = site.replace(/\/$/, '')
  // Portuguese has its own address (site/language.md R17); the plain one opens in the visitor's language without `lang`.
  const page = (route: string) => (lang === 'pt' ? `${base}/pt${route}` : `${base}${route}?lang=en`)
  const itemUrl = (id: string) => page(`/items/${id}`)
  const packUrl = (id: string) => page(`/packs/${id}`)
  const labelOf = (id: string) => {
    const m = index.byId[id]
    return m ? securityLabel(m) : null
  }
  const risk = (m: CatalogItem | Pack) => {
    const warning = advancedWarning(m, lang)
    return warning && `Advanced use, risk: ${warning.risk}${warning.network ? ` ${warning.network}` : ''}`
  }
  const paragraphs = (list: (string | null | false)[]) => list.filter(Boolean).join('\n\n')

  function itemText(m: CatalogItem): string {
    const label = securityLabel(m)
    const run = pick(m, 'run', lang)
    const note = pick(m, 'note', lang)
    return paragraphs([
      pick(m, 'name', lang),
      pick(m, 'sub', lang),
      pick(m, 'what', lang),
      run && `How to use: ${run}`,
      note && `Note: ${note}`,
      risk(m),
      `Repository: https://github.com/${m.repo}`,
      `License: ${m.gh?.license || 'unknown'}`,
      label ? `Security analysis: ${label}. ${SECURITY_LABEL_NOTES[label][lang]}` : 'Security analysis: none yet.',
    ])
  }

  const packText = (p: Pack) =>
    paragraphs([
      pick(p, 'name', lang),
      pick(p, 'pitch', lang),
      pick(p, 'goal', lang),
      risk(p),
      ['Items:', ...p.mods.flatMap((id) => (index.byId[id] ? [`- ${id}: ${pick(index.byId[id]!, 'sub', lang)}`] : []))].join('\n'),
    ])

  const guide = (m: CatalogItem, args: Args) => {
    const os = systemOf(m, args.system)
    return { system: os, ...guideOfItem(m, index, { os, base: '~/SpecialistAgent', home: '~' }, lang) }
  }

  const catalogOnes = catalogTools({ catalog, lang, guide, tip: `Use get_item for details. To install, the user opens ${base} or runs: npx specialist-agent install <id>` })
  return {
    ...catalogOnes,
    search_catalog: (args) => catalogOnes.search_catalog({ ...args, query: request(args.query) }),

    search({ query }) {
      const { packs, items } = searchRequest(request(query), catalog)
      return {
        results: [
          ...packs.slice(0, 5).map((p) => ({ id: `pack:${p.id}`, title: pick(p, 'name', lang), url: packUrl(p.id) })),
          ...items.slice(0, 15).map((m) => ({ id: m.id, title: pick(m, 'name', lang), url: itemUrl(m.id) })),
        ],
      }
    },

    fetch({ id }) {
      const asked = String(id || '')
      if (asked.startsWith('pack:')) {
        const p = catalog.packs.find((x) => x.id === asked.slice(5))
        if (p) return { id: asked, title: pick(p, 'name', lang), text: packText(p), url: packUrl(p.id), metadata: { type: 'pack' } }
      } else if (Object.hasOwn(index.byId, asked.toLowerCase())) {
        const m = index.byId[asked.toLowerCase()]!
        return { id: m.id, title: pick(m, 'name', lang), text: itemText(m), url: itemUrl(m.id), metadata: { type: 'item', kind: m.kind } }
      }
      return { error: 'Unknown id. Use search first.' }
    },

    find_skills({ task, limit = 5 }) {
      const list = words(task).map(fold).filter((w) => w.length > 2)
      const found = skills
        .map((s) => {
          const name = fold(`${s.id} ${s.name}`)
          const text = fold(s.summary)
          return { s, score: list.reduce((n, w) => n + (name.includes(w) ? 3 : 0) + (text.includes(w) ? 1 : 0), 0) }
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || (a.s.id < b.s.id ? -1 : 1))
        .slice(0, Math.min(10, Math.max(1, Number(limit) || 5)))
      return {
        items: found.map(({ s }) => ({ id: s.id, name: s.name, summary: s.summary.slice(0, 160), item: s.item, securityLabel: labelOf(s.item), license: s.license })),
        tip: 'Use load_skill with an id to read its instructions.',
      }
    },

    async load_skill({ id, file }) {
      const s = skills.find((x) => x.id === id)
      if (!s) return { error: 'Unknown id. Use find_skills first.' }
      const wanted = file === undefined || file === '' ? 'SKILL.md' : String(file)
      if (!s.files.includes(wanted)) return { error: 'This skill has no such file. The answer without file lists them.' }
      const text = (await readSkill(s.id))?.[wanted]
      if (typeof text !== 'string') return { error: 'The content of this skill is not available now.' }
      const source = { id: s.id, license: s.license, commit: s.commit, repo: `https://github.com/${index.byId[s.item]?.repo ?? ''}`, securityLabel: labelOf(s.item) }
      if (wanted !== 'SKILL.md') return { ...source, file: wanted, text: cut(text) }
      return { ...source, name: s.name, instructions: cut(body(text)), files: s.files.slice(0, MAX_FILES) }
    },
  }
}
