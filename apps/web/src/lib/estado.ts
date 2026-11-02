'use client'
// Estado salvo neste navegador (setup, PC, preferências), com a mesma chave do site antigo,
// para quem já usava não perder o setup. Lido com useSyncExternalStore: no servidor e na hidratação
// vale o estado inicial; depois, o salvo.
import { useSyncExternalStore } from 'react'
import { CHAVE_ESTADO, lerJSON, gravarJSON } from './armazenamento'
import { existeItem } from './catalogo'
import { normLang, type Idioma } from './i18n/detectar'

export type SistemaPC = '' | 'win' | 'mac' | 'linux' | 'mobile'
export type MarcaGPU = '' | 'nvidia' | 'amd' | 'intel' | 'apple' | 'none'
export interface NotaPC {
  k: string
  v?: Record<string, string | number>
}

export interface PC {
  os: SistemaPC
  brand: MarcaGPU
  /** GB de memória de vídeo; "0" = integrada; "" = não sei. */
  vram: string
  ram: string
  /** Só o modelo, igual nos dois idiomas. */
  gpu: string
  lap: 0 | 1
  note: NotaPC | ''
  src: '' | 'auto' | 'manual' | 'ia'
}

export interface Estado {
  setup: string[]
  have: string[]
  pc: PC
  termo: boolean
  notice: boolean
  os: '' | 'win' | 'mac'
  /** Filtros do Explorar, conferidos pela própria tela. */
  f: Record<string, unknown> | null
  lang: Idioma | ''
  tema: string
  incl: boolean
  app: boolean
  appPort: number
}

export const PC_VAZIO: PC = { os: '', brand: '', vram: '', ram: '', gpu: '', lap: 0, note: '', src: '' }

export const ESTADO_INICIAL: Estado = {
  setup: [],
  have: [],
  pc: PC_VAZIO,
  termo: false,
  notice: false,
  os: '',
  f: null,
  lang: '',
  tema: '',
  incl: false,
  app: false,
  appPort: 0,
}

const ehObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const texto = (x: unknown) => (typeof x === 'string' ? x : '')

/** Lista de ids do catálogo, sem repetição. */
export const listaIds = (a: unknown): string[] =>
  Array.isArray(a) ? a.filter((id, ix) => existeItem(id) && a.indexOf(id) === ix) : []

const SISTEMAS_PC: readonly SistemaPC[] = ['', 'win', 'mac', 'linux', 'mobile']
const MARCAS: readonly MarcaGPU[] = ['', 'nvidia', 'amd', 'intel', 'apple', 'none']

export function limparPC(x: unknown): PC {
  if (!ehObjeto(x)) return PC_VAZIO
  const os = SISTEMAS_PC.includes(x.os as SistemaPC) ? (x.os as SistemaPC) : ''
  const brand = MARCAS.includes(x.brand as MarcaGPU) ? (x.brand as MarcaGPU) : ''
  const src = (['auto', 'manual', 'ia'] as const).find((s) => s === x.src) || ''
  const note = ehObjeto(x.note) && typeof x.note.k === 'string' ? (x.note as unknown as NotaPC) : ''
  const pc: PC = { os, brand, vram: texto(x.vram), ram: texto(x.ram), gpu: texto(x.gpu), lap: x.lap ? 1 : 0, note, src }
  // nomes de placa salvos por versões antigas, em português
  if (/^(Chip Apple|Intel integrada|Radeon integrada)$/.test(pc.gpu)) pc.gpu = ''
  else if (/\s*\(notebook\)$/.test(pc.gpu)) {
    pc.gpu = pc.gpu.replace(/\s*\(notebook\)$/, '')
    pc.lap = 1
  }
  return pc
}

/** Confere o que veio do localStorage. O que não serve volta ao padrão. */
export function limparEstado(bruto: unknown): Estado {
  const o = ehObjeto(bruto) ? bruto : {}
  return {
    setup: listaIds(o.setup),
    have: listaIds(o.have),
    pc: limparPC(o.pc),
    termo: !!o.termo,
    notice: !!o.notice,
    os: o.os === 'mac' || o.os === 'win' ? o.os : '',
    f: ehObjeto(o.f) ? o.f : null,
    lang: normLang(o.lang),
    tema: texto(o.tema),
    incl: !!o.incl,
    app: !!o.app,
    appPort: Number(o.appPort) || 0,
  }
}

let atual: Estado | null = null
/** Campos de versões antigas que este site não usa, guardados de volta sem mexer. */
let extras: Record<string, unknown> = {}
const ouvintes = new Set<() => void>()

function carregar(): Estado {
  if (atual) return atual
  const bruto = lerJSON(CHAVE_ESTADO)
  extras = ehObjeto(bruto) ? bruto : {}
  atual = limparEstado(bruto)
  return atual
}

export function lerEstado(): Estado {
  return typeof window === 'undefined' ? ESTADO_INICIAL : carregar()
}

export function mudarEstado(fn: (e: Estado) => Estado): void {
  const antes = carregar()
  const depois = fn(antes)
  if (depois === antes) return
  atual = depois
  gravarJSON(CHAVE_ESTADO, { ...extras, ...depois })
  for (const f of ouvintes) f()
}

function ouvir(f: () => void) {
  ouvintes.add(f)
  return () => {
    ouvintes.delete(f)
  }
}

export function useEstado(): Estado {
  return useSyncExternalStore(ouvir, lerEstado, () => ESTADO_INICIAL)
}

/** Para os testes: esquece o estado em memória e relê o localStorage. */
export function _recarregarEstado(): void {
  atual = null
  extras = {}
}
