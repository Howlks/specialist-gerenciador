'use client'
// State saved in this browser (setup, PC, preferences), with the same key as the old site,
// so existing users do not lose their setup. Read with useSyncExternalStore: on the server and during hydration
// the initial state applies; afterwards, the saved one.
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
  /** GB of video memory; "0" = integrated; "" = unknown. */
  vram: string
  ram: string
  /** Free GB on disk; "" or missing = unknown. */
  disco?: string
  /** Only the model, the same in both languages. */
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
  /** Explore filters, checked by the screen itself. */
  f: Record<string, unknown> | null
  lang: Idioma | ''
  tema: string
  incl: boolean
}

const PC_VAZIO: PC = { os: '', brand: '', vram: '', ram: '', gpu: '', lap: 0, note: '', src: '' }

const ESTADO_INICIAL: Estado = {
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
}

const ehObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const texto = (x: unknown) => (typeof x === 'string' ? x : '')

/** List of catalog ids, without repeats. */
const listaIds = (a: unknown): string[] =>
  Array.isArray(a) ? a.filter((id, ix) => existeItem(id) && a.indexOf(id) === ix) : []

const SISTEMAS_PC: readonly SistemaPC[] = ['', 'win', 'mac', 'linux', 'mobile']
const MARCAS: readonly MarcaGPU[] = ['', 'nvidia', 'amd', 'intel', 'apple', 'none']

function limparPC(x: unknown): PC {
  if (!ehObjeto(x)) return PC_VAZIO
  const os = SISTEMAS_PC.includes(x.os as SistemaPC) ? (x.os as SistemaPC) : ''
  const brand = MARCAS.includes(x.brand as MarcaGPU) ? (x.brand as MarcaGPU) : ''
  const src = (['auto', 'manual', 'ia'] as const).find((s) => s === x.src) || ''
  const note = ehObjeto(x.note) && typeof x.note.k === 'string' ? (x.note as unknown as NotaPC) : ''
  const pc: PC = { os, brand, vram: texto(x.vram), ram: texto(x.ram), gpu: texto(x.gpu), lap: x.lap ? 1 : 0, note, src }
  if (/^[0-9]{1,5}$/.test(texto(x.disco))) pc.disco = texto(x.disco)
  // GPU names saved by old versions, in Portuguese
  if (/^(Chip Apple|Intel integrada|Radeon integrada)$/.test(pc.gpu)) pc.gpu = ''
  else if (/\s*\(notebook\)$/.test(pc.gpu)) {
    pc.gpu = pc.gpu.replace(/\s*\(notebook\)$/, '')
    pc.lap = 1
  }
  return pc
}

/** Checks what came from localStorage. What does not fit goes back to the default. */
function limparEstado(bruto: unknown): Estado {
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
  }
}

let atual: Estado | null = null
/** Fields from old versions that this site does not use, stored back untouched. */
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

/** For the tests: forgets the in-memory state and rereads localStorage. */
export function _recarregarEstado(): void {
  atual = null
  extras = {}
}
