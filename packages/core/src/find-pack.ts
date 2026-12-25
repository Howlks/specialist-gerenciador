// "Ache o seu pack" ("Find your pack"): picks a pack and some catalog items from the words of a goal.
// No AI, no cost and nothing sent: synonym tables and word stems, in Portuguese and in English.
// Pure, so every app that shows the search uses the same rule.
import { noAccents } from './text.ts'
import type { VerdictKind } from './types.ts'

/**
 * Front-end words: they point to sites and to design. `front` also covers "frontend" and "front-end", `next` covers
 * "nextjs", and `web` (sites only) covers "website" and "web page".
 */
const FRONT_END = ['front', 'react', 'vue', 'angular', 'svelte', 'next', 'html', 'css', 'tailwind']

/** Words that point to each item category. */
export const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  voice: ['voz', 'narr', 'locu', 'falar', 'clonar', 'audio', 'podcast', 'elevenlabs', 'voice', 'speech', 'clone'],
  dub: ['dubl', 'traduz', 'idioma', 'outra lingua', 'dubb', ' dub ', 'translat', 'another language', 'other language'],
  captions: ['legenda', 'transcre', 'whisper', 'subtitl', 'caption', 'transcri'],
  video: ['video', 'youtube', 'shorts', 'reels', 'tiktok', 'canal', 'filme', 'channel', 'movie', 'film'],
  img: ['imagem', 'foto', 'arte', 'thumbnail', 'capa', 'desenho', 'ilustra', 'fundo', 'image', 'photo', 'picture', 'drawing', 'illustrat', 'album cover', 'cover art'],
  sites: ['site', 'landing', 'pagina', 'app', 'tela', 'loja', 'sistema', 'saas', 'web', 'online store', 'screen', ...FRONT_END],
  design: ['bonit', 'design', 'visual', 'animad', 'interface', 'elegante', 'beautiful', 'pretty', 'stunning', 'polished', ...FRONT_END, 'ui ', 'ux '],
  anim: ['anima', 'motion'],
  games: ['jogo', 'game', 'roblox', 'godot', 'unity', '3d'],
  music: ['musica', 'beat', 'cantar', 'instrument', 'clipe', 'music', 'song', 'singing'],
  avatar: ['avatar', 'rosto', 'apresentador', ' face ', 'my face', 'presenter'],
  code: ['codigo', 'programar', 'dev', 'bug', 'teste', 'agente', 'refator', 'revis', 'code', 'coding', 'program', ' test', 'agent', 'refactor', 'review'],
  mods: ['mod ', 'tema', 'barra de status', 'visual do claude', 'theme', 'status bar', 'statusline', 'terminal'],
  pixel: ['pixel', 'escritorio', 'bichinho', 'como jogo', 'como num jogo', 'como um jogo', 'agentes como', 'agentes trabalhando', 'ver meus agentes', 'desktop pet', 'like a game', 'agents working', 'watch my agents'],
  local: ['gratis', 'local', 'offline', 'sem pagar', 'ollama', 'privacidade', 'sem internet', 'free', 'private', 'privacy', 'no internet'],
  auto: ['automa', 'n8n', 'zapier', 'fluxo', 'integra', 'workflow'],
  docs: ['documento', 'pdf', 'planilha', 'word', 'excel', 'powerpoint', 'slide', 'document', 'spreadsheet'],
  youtube: ['youtube', 'canal', 'channel'],
  starters: ['modelo de site', 'modelo de app', 'template', 'boilerplate', 'starter', 'site pronto', 'blog'],
}

/** Points per synonym found, by category (the others are worth 1). */
export const CATEGORY_WEIGHT: Readonly<Record<string, number>> = { dub: 2.5, captions: 2, avatar: 2, music: 2, games: 2, pixel: 3, local: 2, auto: 2, docs: 2, voice: 1.5, img: 1.5, anim: 1.5, mods: 1.5 }

/** Words that pull in a pack's theme; a theme also matches by its own name. */
export const THEME_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  games: ['jogo', 'game', 'roblox', 'unity', 'unreal', 'godot', 'phaser', 'sprite', ' 3d', 'personagem', ' rpg', 'character'],
  design: ['site', 'landing', 'pagina', 'design', 'bonit', 'animad', 'interface', 'loja', 'web', ' app ', 'tela', 'screen', 'beautiful', ...FRONT_END, ' ui ', ' ux '],
  media: ['video', 'voz', 'dubl', 'legenda', 'podcast', 'shorts', 'reels', 'musica', 'clipe', 'imagem', 'foto', 'avatar', 'narr', 'voice', ' dub', 'subtitl', 'music', 'image', 'photo', 'youtube', 'canal', 'channel'],
  dev: ['codigo', 'programa', ' dev', ' bug', 'teste', 'refator', ' code', 'coding', 'debug', ' test'],
  terminal: ['terminal', ' mod ', ' mods', 'skin', 'barra', 'statusline', 'status bar', 'token', 'painel', 'dashboard'],
  local: ['gratis', 'local', 'offline', 'privacidade', 'sem internet', 'ollama', 'automa', 'n8n', ' free', 'private', 'privacy', 'no internet', 'sem pagar'],
  reverse: ['engenharia reversa', 'reverse engineer', 'reversa', 'descompil', 'decompil', 'disassembl', 'desmont', 'binario', 'binary', 'ghidra', 'radare', 'frida', ' apk', 'firmware', 'malware'],
  reference: ['referencia', 'reference', 'famos', 'famous', 'inspira', 'inspired', 'setup do ', 'setup da ', 'setup of '],
}

/** Words of the goal that say nothing about it. */
export const STOP_WORDS: ReadonlySet<string> = new Set(['quero', 'queria', 'gostaria', 'preciso', 'fazer', 'criar', 'minha', 'minhas', 'meus', 'seus', 'suas', 'para', 'como', 'pelo', 'pela', 'numa', 'umas', 'mais', 'muito', 'coisa', 'coisas', 'tipo', 'algo', 'isso', 'esse', 'essa', 'tudo', 'todo', 'toda', 'ajuda', 'ajudar', 'comigo', 'sobre', 'want', 'would', 'like', 'need', 'make', 'create', 'with', 'from', 'that', 'this', 'have', 'into', 'some', 'more', 'very', 'thing', 'things', 'something', 'help', 'about', 'using', 'them', 'they', 'what', 'which', 'your', 'mine', 'just'])

/** Short words that say a lot and so count even with 3 letters. */
export const SHORT_WORDS: ReadonlySet<string> = new Set(['apk', 'api', 'ctf'])

export interface FindPackItem {
  id: string
  name: string
  kind: string
  cats: readonly string[]
  sub?: string
  what?: string
  gh: { stars: number }
  en?: { sub?: string; what?: string }
}

export interface FindPackPack {
  id: string
  name: string
  goal?: string
  pitch?: string
  theme?: string
  mods: readonly string[]
  en?: { name?: string; goal?: string; pitch?: string }
}

export interface FindPackOptions<I extends FindPackItem, P extends FindPackPack> {
  packs: readonly P[]
  items: readonly I[]
  /** Category and theme labels of the catalog, in Portuguese and in English. */
  labels: {
    categories?: Readonly<Record<string, string>>
    categoriesEn?: Readonly<Record<string, string>>
    themes: Readonly<Record<string, string>>
    themesEn?: Readonly<Record<string, string>>
  }
  /** Item name in the user's language. */
  nameOf: (m: I) => string
  verdictOf: (m: I) => VerdictKind
  /** True for an item with the `risk` security seal. */
  risky: (m: I) => boolean
  /** Stars an item needs to be suggested outside a pack (types `mod` always can). */
  starThreshold: number
}

export interface FindResult {
  pack: string
  ids: string[]
}

const lower = (s: unknown) => noAccents(String(s ?? '').toLowerCase())
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A table word matches at the start of a word of the text: `arte` in "arte digital", not in "parte".
 * A trailing space in the table also asks for the end of the word (`'mod '` is only "mod").
 */
export function wordStart(w: string): RegExp {
  const end = /\s$/.test(w) ? '(?![a-z0-9])' : ''
  return new RegExp('(?:^|[^a-z0-9])' + escapeRegExp(lower(w).trim()) + end)
}

const tests = (table: Readonly<Record<string, readonly string[]>>) => Object.entries(table).map(([k, ws]) => [k, ws.map(wordStart)] as const)
const SYNONYM_TESTS = tests(SYNONYMS)
const THEME_TESTS = tests(THEME_SYNONYMS)

/** What a search word points to through the tables: item categories and pack themes. */
export interface WordSynonyms {
  cats: Set<string>
  themes: Set<string>
}

/** A word with fewer letters never points to a category: the shortest table words are `ui`, `ux` and `3d`. */
const MIN_SYNONYM_WORD = 2

/**
 * For the catalog search (core/filters-and-search.md R21): the categories (`SYNONYMS`) and pack themes
 * (`THEME_SYNONYMS`) each word of the search points to, with the same rule as above (`wordStart`: a table word at the
 * start of the word, a trailing space asks for the whole word). A word of `STOP_WORDS` or shorter than
 * `MIN_SYNONYM_WORD` points to nothing on its own. Parts joined by "-" or "." ("front-end", "next.js") are also read
 * together ("frontend", "nextjs"), and what the whole points to goes to every part. Keys: the words as the search
 * splits them (without accents, in lowercase, on everything but `a-z`, `0-9`, `+` and `#`); a word that points to
 * nothing has no key.
 */
export function searchSynonyms(q: string): Map<string, WordSynonyms> {
  const out = new Map<string, WordSynonyms>()
  const add = (word: string, cats: readonly string[], themes: readonly string[]) => {
    if (!cats.length && !themes.length) return
    const x = out.get(word) ?? { cats: new Set<string>(), themes: new Set<string>() }
    for (const c of cats) x.cats.add(c)
    for (const t of themes) x.themes.add(t)
    out.set(word, x)
  }
  const pointsTo = (word: string) => {
    const s = ' ' + word + ' '
    const hit = (table: typeof SYNONYM_TESTS) => table.filter(([, ts]) => ts.some((t) => t.test(s))).map(([k]) => k)
    return [hit(SYNONYM_TESTS), hit(THEME_TESTS)] as const
  }
  for (const chunk of lower(q).split(/[^a-z0-9+#.-]+/)) {
    const parts = chunk.split(/[^a-z0-9+#]+/).filter(Boolean)
    for (const p of parts) if (p.length >= MIN_SYNONYM_WORD && !STOP_WORDS.has(p)) add(p, ...pointsTo(p))
    if (parts.length > 1) {
      const [cats, themes] = pointsTo(parts.join(''))
      for (const p of parts) add(p, cats, themes)
    }
  }
  return out
}

/**
 * The table's synonyms plus each category label of the catalog (Portuguese and English) that none of them already
 * covers, so a category the table does not know yet still matches by its own name.
 */
function categoryTests(labels: readonly (Readonly<Record<string, string>> | undefined)[]) {
  const byCategory = new Map<string, RegExp[]>(SYNONYM_TESTS.map(([c, ts]) => [c, [...ts]]))
  for (const table of labels) {
    for (const [c, label] of Object.entries(table || {})) {
      const name = lower(label).trim()
      const own = byCategory.get(c) ?? []
      if (!name || own.some((t) => t.test(' ' + name + ' '))) continue
      byCategory.set(c, [...own, wordStart(name)])
    }
  }
  return [...byCategory]
}

function categoryPoints(g: string, synonyms: readonly (readonly [string, readonly RegExp[]])[]) {
  const score: Record<string, number> = {}
  for (const [c, ts] of synonyms) for (const t of ts) if (t.test(g)) score[c] = (score[c] || 0) + (CATEGORY_WEIGHT[c] || 1)
  const tema: Record<string, number> = {}
  for (const [k, ts] of THEME_TESTS) for (const t of ts) if (t.test(g)) tema[k] = Math.min(3, (tema[k] || 0) + 0.75)
  return { score, tema }
}

export function findPack<I extends FindPackItem, P extends FindPackPack>(goal: string, op: FindPackOptions<I, P>): FindResult {
  const g = ' ' + lower(goal) + ' '
  const { score, tema } = categoryPoints(g, categoryTests([op.labels.categories, op.labels.categoriesEn]))
  const stems = [...new Set(g.split(/[^a-z0-9]+/).filter((w) => (w.length > 3 || SHORT_WORDS.has(w)) && !STOP_WORDS.has(w)).map((w) => w.slice(0, 5)))]
  // a stem counts when a word of the compared text starts with it (stems only have a-z and 0-9)
  const stemTests = stems.map((w) => new RegExp('(?:^|[^a-z0-9])' + w))
  const hits = (s: string) => {
    const t = lower(s)
    return stemTests.reduce((n, r) => n + (r.test(t) ? 1 : 0), 0)
  }
  const byId = new Map(op.items.map((m) => [m.id, m]))
  const packs = op.packs
    .map((p) => {
      const mods = p.mods.flatMap((id) => byId.get(id) ?? [])
      const c = mods.reduce((a, m) => a + m.cats.reduce((b, k) => b + (score[k] || 0), 0), 0)
      const theme = p.theme || ''
      const s =
        hits([p.name, p.goal, p.pitch, p.en?.name, p.en?.goal, p.en?.pitch].join(' ')) * 2 +
        hits((op.labels.themes[theme] || '') + ' ' + (op.labels.themesEn?.[theme] || '')) * 1.5 +
        (tema[theme] || 0) +
        hits(mods.map((m) => m.name + ' ' + op.nameOf(m)).join(' ')) +
        (c / Math.max(1, mods.length)) * 1.5
      return { p, s }
    })
    .filter((x) => x.s >= 1.5)
    .sort((a, b) => b.s - a.s)
  const pack = packs[0]?.p ?? null
  // other items that fit and are not in the pack; the ones that do not run on the PC or have a security risk go down
  const items = op.items
    .filter((m) => (m.gh.stars >= op.starThreshold || m.kind === 'mod') && !(pack && pack.mods.includes(m.id)))
    .map((m) => {
      let s = hits([m.name, op.nameOf(m), m.sub, m.what, m.en?.sub, m.en?.what].join(' ')) * 1.5
      for (const c of m.cats) s += (score[c] || 0) * 1.5
      const k = op.verdictOf(m)
      if (k === 'no') s -= 3
      else if (k === 'ok' || k === 'addon') s += 0.5
      if (op.risky(m)) s -= 5
      return { m, s }
    })
    .filter((x) => x.s > 2)
    .sort((a, b) => b.s - a.s || b.m.gh.stars - a.m.gh.stars)
    .slice(0, pack ? 4 : 6)
  return { pack: pack ? pack.id : '', ids: items.map((x) => x.m.id) }
}
