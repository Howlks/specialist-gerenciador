// Tradução: textos fixos do dicionário e textos do catálogo (campo "en" de cada item, pack e bloco).
import { CATALOGO, type Item, type Pack, type TextosEn } from '../catalogo'
import { dataLonga, numeroCurto, tempoRelativo } from '../formato'
import { semAcento } from '../formato'
import type { Idioma } from './detectar'
import { TEXTOS, temChave, type Chave } from './textos'

export type Vars = Record<string, string | number>

type ComEn = { en?: TextosEn } & Record<string, unknown>
type CampoTexto = keyof TextosEn

export interface Tradutor {
  lang: Idioma
  en: boolean
  /** "Agora" usado nas datas relativas: o horário do build até a página hidratar, depois o do navegador. */
  agora: number
  t(k: Chave, v?: Vars): string
  /** Plural: usa a chave ".1" quando n é 1. */
  tn(k: Chave, n: number, v?: Vars): string
  /** Texto de um item ou pack no idioma da página. */
  tx(o: ComEn | Item | Pack | undefined, campo: CampoTexto): string
  nome(m: Item): string
  poderes(m: Item): string[]
  catL(id: string): string
  kindL(id: string): string
  preL(id: string): string
  temaL(id: string): string
  preInfo(id: string): string
  envL(id: string, campo: 'nome' | 'curto' | 'desc'): string
  lvlL(v: string): string
  osN(o: string): string
  num(n: number): string
  rel(iso: string | null | undefined): string
  data(iso: string): string
}

const troca = (s: string, v?: Vars) =>
  v ? s.replace(/\{(\w+)\}/g, (m0, n: string) => (Object.prototype.hasOwnProperty.call(v, n) ? String(v[n]) : m0)) : s

const naoVazio = (x: unknown): x is string => typeof x === 'string' && x.trim() !== ''

export function criarTradutor(lang: Idioma, agora = Date.now()): Tradutor {
  const en = lang === 'en'
  const blocoEn = CATALOGO.en || {}
  const t = (k: Chave, v?: Vars) => {
    const par = TEXTOS[k] as readonly [string, string] | undefined
    return troca(par ? (en && par[1]) || par[0] : String(k), v)
  }
  const rotulo = (pt: Record<string, string>, bloco: Record<string, string> | undefined, id: string) => {
    const v = en ? bloco?.[id] : undefined
    return naoVazio(v) ? v : pt[id] || id
  }
  const tx = (o: ComEn | Item | Pack | undefined, campo: CampoTexto): string => {
    if (!o) return ''
    const e = en && o.en && typeof o.en === 'object' ? (o.en as TextosEn)[campo] : ''
    if (naoVazio(e)) return e
    const pt = (o as Record<string, unknown>)[campo]
    return typeof pt === 'string' ? pt : ''
  }
  return {
    lang,
    en,
    agora,
    t,
    tn: (k, n, v) => {
      const um = `${String(k)}.1`
      return t(n === 1 && temChave(um) ? um : k, { n, ...v })
    },
    tx,
    nome: (m) => tx(m, 'name') || m.name,
    poderes: (m) => {
      const lista = en && Array.isArray(m.en?.poderes) && m.en.poderes.length ? m.en.poderes : m.poderes || []
      return lista.filter(naoVazio)
    },
    catL: (id) => rotulo(CATALOGO.categorias, blocoEn.categorias, id),
    kindL: (id) => rotulo(CATALOGO.tipos, blocoEn.tipos, id),
    preL: (id) => rotulo(CATALOGO.prerequisitos, blocoEn.prerequisitos, id),
    temaL: (id) => rotulo(CATALOGO.temas, blocoEn.temas, id),
    preInfo: (id) => (en && blocoEn.prerequisitosInfo?.[id]) || CATALOGO.prerequisitosInfo[id] || '',
    envL: (id, campo) => {
      const e = en ? blocoEn.ambientes?.[id]?.[campo] : undefined
      if (naoVazio(e)) return e
      return CATALOGO.ambientes[id as keyof typeof CATALOGO.ambientes]?.[campo] || id
    },
    lvlL: (v) => {
      if (!en) return v
      const k = semAcento(String(v || '')).toLowerCase()
      const x = blocoEn.niveis?.[v] || blocoEn.niveis?.[k]
      if (naoVazio(x)) return x
      const chave = `lvl.${k}`
      return temChave(chave) ? t(chave) : v
    },
    osN: (o) => {
      const chave = `os.${o}`
      return temChave(chave) ? t(chave) : o
    },
    num: (n) => numeroCurto(n, lang),
    rel: (iso) => tempoRelativo(iso, lang, t('rel.today'), agora),
    data: (iso) => dataLonga(iso, lang),
  }
}
