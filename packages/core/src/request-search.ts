// Search by a natural request ("I want an app with a database for my workshop's orders"), for the MCP connector
// (core/mcp-connector.md R22). Explore's search asks for every typed word (filters.ts); a sentence has words the catalog
// does not know, so here each word adds points, a rare word more than a common one, and what covers too little of the
// request is left out. No AI and nothing sent: word matches in both languages plus the synonym tables of find-pack.ts.
import { recipeAis } from './ai-recipe.ts'
import { aisNamedIn, OTHER_AIS } from './ais.ts'
import { byStars } from './catalog.ts'
import { distance, isBlockedItem, wordsOf } from './filters.ts'
import { searchSynonyms, STOP_WORDS, type WordSynonyms } from './find-pack.ts'
import { noAccents } from './text.ts'
import type { Catalog, CatalogItem, Pack } from './types.ts'

/** Words of a request that say how it is asked, not what is wanted (without accents), besides `STOP_WORDS`. */
const REQUEST_WORDS: ReadonlySet<string> = new Set(
  (
    // Portuguese
    'a o e as os um uma uns umas de do da dos das no na nos nas em ao aos ou que com sem por pra pro pras pros se eu me meu minha voce ele ela eles elas ' +
    'qual quais quando onde quem ter tem tenho ser sou e esta estou sao vai vou ir posso pode poder consigo devo deve deveria seria melhor melhores bom boa ' +
    'instalar instalo instala usar uso usa precisa precisando procuro procurando busco achar encontrar recomenda recomendar sugere sugerir indica mostrar mostra ' +
    'favor obrigado ola oi ai ia ias entre ate depois antes agora hoje ja so tambem nao sim num dum neste nesta este esta desse dessa dele dela ' +
    'tempo vez vezes virtual adicionar colocar alguma algum alguns algumas outro outra outros outras novo nova meio jeito forma maneira cara usando fazendo criando faz faco faca feito gera gerar ' +
    'projeto projetos ferramenta ferramentas programa rodar rode roda rodando ' +
    // English
    'an the and or of to in on at by for is are am be been i we you he she it its my me our us their his her do does did can could should shall will may might ' +
    'must if then so as but not no yes any all there here how when where who why best better good great get got find looking look recommend suggest show give ' +
    'install installing use used uses please thanks hello hi ai ais new old other another way own really also only now today build building making creating ' +
    'made time times add put virtual generate project projects tool tools run runs running let lets able s t d m re ve ll'
  ).split(' '),
)

/** Expressions that ask for something the catalog calls by another word (texts without accents, in lowercase). */
const EXPRESSIONS: readonly (readonly [RegExp, string])[] = [
  [/\b(?:(?:online|web|virtual) ?(?:store|shop)|loj(?:a|inha) (?:virtual|online)|e-?commerce)\b/g, 'website'],
  // A 3D website is a website with a strong look, not a game.
  [/\b(?:3d (?:web ?)?(?:site|page)|(?:site|website|pagina) (?:em )?3d)\b/g, 'agency website 3d'],
]

const FIELD = { name: 1, summary: 0.85, tags: 0.6, text: 0.45, members: 0.45 } as const
/** A word that is the whole name of the project ("unity") says it is the one. */
const WHOLE_NAME = 1.4
/** Points of a word that only points to a category (or a pack's theme) through the synonym tables. */
const SYNONYM = 0.4
/** Least share of the request, by weight, an answer has to cover. */
const MIN_COVER = 0.24
/** An answer below this share of the best one is noise next to it. */
const NEAR_BEST = 0.65
/** What an item gets of the points of the best pack it belongs to. */
const PACK_SHARE = 0.3

interface Doc {
  /** The whole names: id and name, as a request would write them. */
  names: readonly string[]
  fields: [keyof typeof FIELD, string[]][]
  cats: readonly (readonly string[])[]
  theme?: string
}

/** The words of a request that say what is wanted, in order and once each. */
export function requestWords(request: string): string[] {
  return wordsOf(request).filter((w) => !REQUEST_WORDS.has(w) && !STOP_WORDS.has(w) && (w.length > 1 || w === 'c'))
}

const commonStart = (a: string, b: string) => {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  return i
}

/** How much a word of the request matches a word of the catalog, without typos: the same, its start, a part or the same stem. */
function wordMatch(term: string, word: string): number {
  if (term === word) return 1
  if (word.startsWith(term) && (term.length >= 5 || (term.length >= 3 && word.length - term.length <= 2))) return 0.9
  if (term.startsWith(word) && word.length >= 4 && term.length - word.length <= 2) return 0.9
  if (term.length >= 4 && word.endsWith(term)) return 0.7
  const same = commonStart(term, word)
  if (same >= 5 && same >= Math.max(term.length, word.length) - 2) return 0.85
  if (same >= 5 && same / Math.min(term.length, word.length) >= 0.6) return 0.5
  return term.length >= 3 && same === term.length ? 0.5 : 0
}

/** A typo: the same first letter, so "flight" is never "light". */
function typoMatch(term: string, word: string): number {
  if (term.length < 5 || word[0] !== term[0]) return 0
  const limit = term.length >= 10 ? 2 : 1
  return distance(term, word, limit) <= limit ? 0.6 : 0
}

function synonymMatch(to: WordSynonyms | undefined, doc: Doc): number {
  if (!to) return 0
  const share = doc.cats.length ? doc.cats.filter((cs) => cs.some((c) => to.cats.has(c))).length / doc.cats.length : 0
  if (doc.theme === undefined) return SYNONYM * share
  return SYNONYM * ((share + (to.themes.has(doc.theme) ? 1 : 0)) / 2)
}

/** Scores of every document for the request, from 0 to about 1: the share of the request it covers. `known` gets the words something matched. */
function scores(words: readonly string[], request: string, docs: readonly Doc[], known = new Set<string>()): number[] {
  const synonyms = searchSynonyms(request)
  const vocabulary = new Set(docs.flatMap((d) => d.fields.flatMap(([, ws]) => ws)))
  const total = new Array<number>(docs.length).fill(0)
  let weights = 0
  for (const term of words) {
    const matches = new Map<string, number>()
    for (const match of [wordMatch, typoMatch]) {
      if (matches.size) break
      for (const w of vocabulary) {
        const v = match(term, w)
        if (v) matches.set(w, v)
      }
    }
    const points = docs.map((doc) => {
      let best = synonymMatch(synonyms.get(term), doc)
      if (doc.names.includes(term)) best = WHOLE_NAME
      for (const [field, ws] of doc.fields) for (const w of ws) best = Math.max(best, (matches.get(w) ?? 0) * FIELD[field])
      return best
    })
    const found = points.filter(Boolean).length
    if (found) known.add(term)
    // A rare word says more than a common one. One the catalog does not know weighs like a rare one, so it lowers every answer.
    const weight = Math.log(1 + docs.length / (1 + found))
    weights += weight
    points.forEach((p, i) => (total[i]! += p * weight))
  }
  return weights ? total.map((t) => t / weights) : total
}

type En = Record<string, unknown> | undefined
const enOf = (x: object): En => (x as { en?: Record<string, unknown> }).en
const labelsOf = (cat: Catalog, group: 'categories' | 'kinds' | 'themes', id: string) => {
  const en = (cat as { en?: Partial<Record<string, Record<string, string>>> }).en
  return [(cat[group] as Record<string, string> | undefined)?.[id], en?.[group]?.[id]].map((x) => x ?? '')
}

function itemDoc(m: CatalogItem, cat: Catalog): Doc {
  const en = enOf(m)
  return {
    names: [m.id, m.name.toLowerCase()],
    fields: [
      ['name', wordsOf(m.name, en?.name ?? '', m.id)],
      ['summary', wordsOf(m.sub ?? '', en?.sub ?? '')],
      ['tags', wordsOf(m.cats.map((c) => labelsOf(cat, 'categories', c)).flat(), labelsOf(cat, 'kinds', m.kind))],
      ['text', wordsOf(m.what ?? '', en?.what ?? '')],
    ],
    cats: [m.cats],
  }
}

function packDoc(p: Pack, cat: Catalog, byId: ReadonlyMap<string, CatalogItem>): Doc {
  const en = enOf(p)
  const x = p as Pack & { goal?: string; pitch?: string }
  const members = p.mods.flatMap((id) => byId.get(id) ?? [])
  return {
    names: [p.id],
    fields: [
      ['name', wordsOf(p.name, en?.name ?? '', p.id)],
      ['summary', wordsOf(x.goal ?? '', x.pitch ?? '', en?.goal ?? '', en?.pitch ?? '')],
      ['tags', wordsOf(labelsOf(cat, 'themes', String(p.theme ?? '')))],
      ['members', wordsOf(members.map((m) => m.name))],
    ],
    cats: members.map((m) => m.cats),
    theme: String(p.theme ?? ''),
  }
}

/** The answers that cover enough of the request and are near the best one, best first; the stars only break a tie. */
function best<T>(list: readonly T[], points: readonly number[], tie: (a: T, b: T) => number): T[] {
  const least = Math.max(MIN_COVER, Math.max(0, ...points) * NEAR_BEST)
  return list
    .map((x, i) => ({ x, p: points[i]! }))
    .filter((r) => r.p >= least)
    .sort((a, b) => b.p - a.p || tie(a.x, b.x))
    .map((r) => r.x)
}

export interface RequestAnswer {
  packs: Pack[]
  items: CatalogItem[]
  /** Words of the request that nothing in the catalog matches: the answer does not cover them. */
  unmatched: string[]
}

/**
 * The packs and items of the catalog that answer a natural request in Portuguese or English, best first; none when nothing
 * does. `allowed` is the part of the catalog that may answer (`withoutRefused` in policy.ts): the words still weigh as in
 * the whole one, so a short list of allowed items does not change what a word is worth.
 */
export function searchRequest(request: string, cat: Catalog, { kind, allowed = cat }: { kind?: string; allowed?: Pick<Catalog, 'items' | 'packs'> } = {}): RequestAnswer {
  const may = new Set<Pack | CatalogItem>([...allowed.items, ...allowed.packs])
  const text = EXPRESSIONS.reduce((s, [from, to]) => s.replace(from, to), noAccents(String(request ?? '')).toLowerCase().slice(0, 500))
  // The name of an AI says where to install, not what is wanted: it only counts when it is the whole request.
  const named = aisNamedIn(text)
  const asked = requestWords(text).slice(0, 40)
  const words = asked.filter((w) => !named.some((a) => a.words.includes(w)))
  if (!words.length) {
    const ids = named.map((a) => a.id)
    const works = (m: CatalogItem) => (m.kind === 'mcp' ? ids.some((id) => OTHER_AIS.includes(id)) : m.kind === 'skill' && recipeAis(m).some((id) => ids.includes(id)))
    const items = cat.items.filter((m) => may.has(m) && works(m) && (!kind || m.kind === kind) && !isBlockedItem(m)).sort(byStars)
    return { packs: [], items, unmatched: items.length ? [] : asked }
  }
  const byId = new Map(cat.items.map((m) => [m.id, m]))
  const known = new Set<string>()
  const packPoints = scores(words, text, cat.packs.map((p) => packDoc(p, cat, byId)), known).map((p, i) => (may.has(cat.packs[i]!) ? p : 0))
  const packs = best(cat.packs, packPoints, () => 0)
  const topPack = new Set(packs[0]?.mods)
  const topPoints = Math.max(0, ...packPoints)
  // The weight of a word comes from the whole catalog, also when only one kind is asked for. An item of the best pack
  // that also answers on its own goes up: the pack says which job it does.
  const itemPoints = scores(words, text, cat.items.map((m) => itemDoc(m, cat)), known)
  const wanted = cat.items.map((m, i) => ({ m, p: itemPoints[i]! && itemPoints[i]! + (topPack.has(m.id) ? topPoints * PACK_SHARE : 0) })).filter((r) => may.has(r.m) && (!kind || r.m.kind === kind))
  return {
    packs: kind ? [] : packs,
    items: best(wanted.map((r) => r.m), wanted.map((r) => r.p), byStars).sort((a, b) => Number(isBlockedItem(a)) - Number(isBlockedItem(b))),
    unmatched: words.filter((w) => !known.has(w)),
  }
}
