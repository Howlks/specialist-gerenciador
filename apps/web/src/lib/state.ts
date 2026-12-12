'use client'
// State saved in this browser (setup, PC, preferences), with the same key as the old site,
// so existing users do not lose their setup. Read with useSyncExternalStore: on the server and during hydration
// the initial state applies; afterwards, the saved one.
import { useSyncExternalStore } from 'react'
import { STATE_KEY, readJSON, writeJSON } from './storage'
import { itemExists } from './catalog'
import { normLang, type Language } from './i18n/detect'
import { readAI, type WebAI } from '@specialist-agent/core/web-install'

export type PCSystem = '' | 'win' | 'mac' | 'linux' | 'mobile'
export type GpuBrand = '' | 'nvidia' | 'amd' | 'intel' | 'apple' | 'none'
export interface PCNote {
  k: string
  v?: Record<string, string | number>
}

export interface PC {
  os: PCSystem
  brand: GpuBrand
  /** GB of video memory; "0" = integrated; "" = unknown. */
  vram: string
  ram: string
  /** Free GB on disk; "" or missing = unknown. */
  disk?: string
  /** Only the model, the same in both languages. */
  gpu: string
  lap: 0 | 1
  note: PCNote | ''
  src: '' | 'auto' | 'manual' | 'ia'
}

export interface State {
  setup: string[]
  have: string[]
  pc: PC
  disclaimerAccepted: boolean
  notice: boolean
  os: '' | 'win' | 'mac'
  /** Explore filters, checked by the screen itself. */
  f: Record<string, unknown> | null
  lang: Language | ''
  theme: string
  incl: boolean
  /** The items marked to compare side by side, at most 3 (site/compare-items.md R2). */
  compare: string[]
  /** The AI the install path is for (site/install-with-ai.md R1); '' until the user picks one. */
  ia: WebAI | ''
}

const EMPTY_PC: PC = { os: '', brand: '', vram: '', ram: '', gpu: '', lap: 0, note: '', src: '' }

const INITIAL_STATE: State = {
  setup: [],
  have: [],
  pc: EMPTY_PC,
  disclaimerAccepted: false,
  notice: false,
  os: '',
  f: null,
  lang: '',
  theme: '',
  incl: false,
  compare: [],
  ia: '',
}

const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const text = (x: unknown) => (typeof x === 'string' ? x : '')

/** List of catalog ids, without repeats. */
const idList = (a: unknown): string[] =>
  Array.isArray(a) ? a.filter((id, ix) => itemExists(id) && a.indexOf(id) === ix) : []

/** How many items can be compared side by side (site/compare-items.md R2). */
export const COMPARE_MAX = 3

const PC_SYSTEMS: readonly PCSystem[] = ['', 'win', 'mac', 'linux', 'mobile']
const BRANDS: readonly GpuBrand[] = ['', 'nvidia', 'amd', 'intel', 'apple', 'none']

function clearPC(x: unknown): PC {
  if (!isObject(x)) return EMPTY_PC
  const os = PC_SYSTEMS.includes(x.os as PCSystem) ? (x.os as PCSystem) : ''
  const brand = BRANDS.includes(x.brand as GpuBrand) ? (x.brand as GpuBrand) : ''
  const src = (['auto', 'manual', 'ia'] as const).find((s) => s === x.src) || ''
  const note = isObject(x.note) && typeof x.note.k === 'string' ? (x.note as unknown as PCNote) : ''
  const pc: PC = { os, brand, vram: text(x.vram), ram: text(x.ram), gpu: text(x.gpu), lap: x.lap ? 1 : 0, note, src }
  if (/^[0-9]{1,5}$/.test(text(x.disk))) pc.disk = text(x.disk)
  // GPU names saved by old versions, in Portuguese
  if (/^(Chip Apple|Intel integrada|Radeon integrada)$/.test(pc.gpu)) pc.gpu = ''
  else if (/\s*\(notebook\)$/.test(pc.gpu)) {
    pc.gpu = pc.gpu.replace(/\s*\(notebook\)$/, '')
    pc.lap = 1
  }
  return pc
}

/** Checks what came from localStorage. What does not fit goes back to the default. */
function clearState(raw: unknown): State {
  const o = isObject(raw) ? raw : {}
  return {
    setup: idList(o.setup),
    have: idList(o.have),
    pc: clearPC(o.pc),
    disclaimerAccepted: !!o.disclaimerAccepted,
    notice: !!o.notice,
    os: o.os === 'mac' || o.os === 'win' ? o.os : '',
    f: isObject(o.f) ? o.f : null,
    lang: normLang(o.lang),
    theme: text(o.theme),
    incl: !!o.incl,
    compare: idList(o.compare).slice(0, COMPARE_MAX),
    ia: readAI(o.ia),
  }
}

let current: State | null = null
/** Fields from old versions that this site does not use, stored back untouched. */
let extras: Record<string, unknown> = {}
const listeners = new Set<() => void>()

function load(): State {
  if (current) return current
  const raw = readJSON(STATE_KEY)
  extras = isObject(raw) ? raw : {}
  current = clearState(raw)
  return current
}

export function readState(): State {
  return typeof window === 'undefined' ? INITIAL_STATE : load()
}

export function changeState(fn: (e: State) => State): void {
  const before = load()
  const after = fn(before)
  if (after === before) return
  current = after
  writeJSON(STATE_KEY, { ...extras, ...after })
  for (const f of listeners) f()
}

/** Another tab wrote the key (or cleared the storage): forget the copy in memory, so the next read and write start from it. */
function onStorage(e: StorageEvent) {
  if (e.key !== STATE_KEY && e.key !== null) return
  current = null
  for (const f of listeners) f()
}

function listen(f: () => void) {
  if (!listeners.size && typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  listeners.add(f)
  return () => {
    listeners.delete(f)
    if (!listeners.size && typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}

export function useAppState(): State {
  return useSyncExternalStore(listen, readState, () => INITIAL_STATE)
}

/** For the tests: forgets the in-memory state and rereads localStorage. */
export function _reloadState(): void {
  current = null
  extras = {}
}
