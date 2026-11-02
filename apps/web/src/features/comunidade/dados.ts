// Packs da comunidade aprovados pela curadoria (data/comunidade.json, gerado por scripts/comunidade.mjs).
import dados from '../../../../../data/comunidade.json'
import { existeItem } from '@/lib/catalogo'

export interface PackComunidade {
  numero: number
  titulo: string
  autor: { login: string; avatar: string }
  url: string
  criadoEm: string
  itens: string[]
}

const ehTexto = (x: unknown): x is string => typeof x === 'string'

/** Confere de novo no navegador: só itens do catálogo e links do GitHub. */
export function lerComunidade(bruto: unknown): PackComunidade[] {
  const lista = bruto && typeof bruto === 'object' && Array.isArray((bruto as { packs?: unknown }).packs) ? (bruto as { packs: unknown[] }).packs : []
  return lista.flatMap((x) => {
    const p = x as Partial<PackComunidade>
    const itens = Array.isArray(p.itens) ? p.itens.filter(existeItem) : []
    if (!ehTexto(p.titulo) || !ehTexto(p.url) || !/^https:\/\/github\.com\//.test(p.url) || !itens.length) return []
    const login = ehTexto(p.autor?.login) ? p.autor.login : ''
    const avatar = ehTexto(p.autor?.avatar) && /^https:\/\/avatars\.githubusercontent\.com\//.test(p.autor.avatar) ? p.autor.avatar : ''
    return [{ numero: Number(p.numero) || 0, titulo: p.titulo.slice(0, 80), autor: { login, avatar }, url: p.url, criadoEm: ehTexto(p.criadoEm) ? p.criadoEm : '', itens }]
  })
}

export const PACKS_COMUNIDADE = lerComunidade(dados)
