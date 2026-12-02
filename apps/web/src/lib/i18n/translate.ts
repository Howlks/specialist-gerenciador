// Translation: fixed dictionary texts and catalog texts (the "en" field of each item, pack and block).
import { CATALOG, type Item, type Pack, type TextsEn } from '../catalog'
import { longDate, shortNumber, relativeTime } from '../format'
import { withoutAccents } from '../format'
import type { Language } from './detect'
import { TEXTS, hasKey, type Key } from './texts'

type Vars = Record<string, string | number>

type WithEn = { en?: TextsEn } & Record<string, unknown>
type TextField = keyof TextsEn

export interface Translator {
  lang: Language
  en: boolean
  /** "Now" used in relative dates: the build time until the page hydrates, then the browser's. */
  agora: number
  t(k: Key, v?: Vars): string
  /** Plural: uses the ".1" key when n is 1. */
  tn(k: Key, n: number, v?: Vars): string
  /** Text of an item or pack in the page language. */
  tx(o: WithEn | Item | Pack | undefined, field: TextField): string
  nome(m: Item): string
  poderes(m: Item): string[]
  catL(id: string): string
  kindL(id: string): string
  preL(id: string): string
  temaL(id: string): string
  preInfo(id: string): string
  envL(id: string, field: 'nome' | 'curto' | 'desc'): string
  lvlL(v: string): string
  osN(o: string): string
  num(n: number): string
  rel(iso: string | null | undefined): string
  data(iso: string): string
}

const fill = (s: string, v?: Vars) =>
  v ? s.replace(/\{(\w+)\}/g, (m0, n: string) => (Object.prototype.hasOwnProperty.call(v, n) ? String(v[n]) : m0)) : s

const nonEmpty = (x: unknown): x is string => typeof x === 'string' && x.trim() !== ''

export function createTranslator(lang: Language, agora = Date.now()): Translator {
  const en = lang === 'en'
  const blockEn = CATALOG.en || {}
  const t = (k: Key, v?: Vars) => {
    const pair = TEXTS[k] as readonly [string, string] | undefined
    return fill(pair ? (en && pair[1]) || pair[0] : String(k), v)
  }
  const label = (pt: Record<string, string>, block: Record<string, string> | undefined, id: string) => {
    const v = en ? block?.[id] : undefined
    return nonEmpty(v) ? v : pt[id] || id
  }
  const tx = (o: WithEn | Item | Pack | undefined, field: TextField): string => {
    if (!o) return ''
    const e = en && o.en && typeof o.en === 'object' ? (o.en as TextsEn)[field] : ''
    if (nonEmpty(e)) return e
    const pt = (o as Record<string, unknown>)[field]
    return typeof pt === 'string' ? pt : ''
  }
  return {
    lang,
    en,
    agora,
    t,
    tn: (k, n, v) => {
      const one = `${String(k)}.1`
      return t(n === 1 && hasKey(one) ? one : k, { n, ...v })
    },
    tx,
    nome: (m) => tx(m, 'name') || m.name,
    poderes: (m) => {
      const list = en && Array.isArray(m.en?.poderes) && m.en.poderes.length ? m.en.poderes : m.poderes || []
      return list.filter(nonEmpty)
    },
    catL: (id) => label(CATALOG.categorias, blockEn.categorias, id),
    kindL: (id) => label(CATALOG.tipos, blockEn.tipos, id),
    preL: (id) => label(CATALOG.prerequisitos, blockEn.prerequisitos, id),
    temaL: (id) => label(CATALOG.temas, blockEn.temas, id),
    preInfo: (id) => (en && blockEn.prerequisitosInfo?.[id]) || CATALOG.prerequisitosInfo[id] || '',
    envL: (id, field) => {
      const e = en ? blockEn.ambientes?.[id]?.[field] : undefined
      if (nonEmpty(e)) return e
      return CATALOG.ambientes[id as keyof typeof CATALOG.ambientes]?.[field] || id
    },
    lvlL: (v) => {
      if (!en) return v
      const k = withoutAccents(String(v || '')).toLowerCase()
      const x = blockEn.niveis?.[v] || blockEn.niveis?.[k]
      if (nonEmpty(x)) return x
      const key = `lvl.${k}`
      return hasKey(key) ? t(key) : v
    },
    osN: (o) => {
      const key = `os.${o}`
      return hasKey(key) ? t(key) : o
    },
    num: (n) => shortNumber(n, lang),
    rel: (iso) => relativeTime(iso, lang, t('rel.today'), agora),
    data: (iso) => longDate(iso, lang),
  }
}
