// Agent self-update. Reads the version in the site's app.json, downloads the package from the GitHub Releases,
// checks the sha256 published by the site (two different sources) and switches version by restarting the agent.
// The previous version is kept; the loader (iniciar.mjs) only points to the new one after it is checked.
import { existsSync, readFileSync, readdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { apagar } from '@specialist-agent/core/node/controlador/apagar'
import type { AppUpdateState } from '../shared/types.ts'
import { writeText } from './files.ts'
import { type Log, textoErro } from './log.ts'
import { extrairTgz, sha256, sha256Valido, urlDoPacote } from './pacote.ts'
import { cmpVersion } from './status.ts'

export const FEED_URL = 'https://specialistagent.com.br/app.json'
const PRIMEIRA = 30e3
const SEMPRE = 6 * 3600e3
/** Size cap of the downloaded package (the agent's is a few MB). */
export const MAX_PACOTE = 150 * 1024 * 1024

export interface NovaVersao {
  versao: string
  url: string
  sha256: string
}

/** Reads the site's app.json: version, package address and sha256. Discards anything that is not from this repository's Releases. */
export function lerFeedAgente(dados: unknown): NovaVersao | null {
  const app = (dados as { app?: { versao?: unknown; agente?: { url?: unknown; sha256?: unknown } } })?.app
  const versao = typeof app?.versao === 'string' && /^\d+\.\d+\.\d+$/.test(app.versao) ? app.versao : null
  const url = app?.agente?.url
  const hash = app?.agente?.sha256
  return versao && urlDoPacote(url) && sha256Valido(hash) ? { versao, url, sha256: hash } : null
}

export interface AtualizacaoDeps {
  versao: string
  /** Install folder (~/.specialist-agent/agente). Without it (npx or source), the update is manual. */
  dir: string | null
  auto: () => boolean
  fetch: typeof fetch
  emit: (s: AppUpdateState) => void
  log: Log
  /** Closes the server and starts the new version. */
  reiniciar: () => void
  /** Can the version be switched now without disturbing anyone (no window open and nothing in the queue)? */
  podeReiniciar?: () => boolean
  /** Is there a job in the queue or running? Restarting would kill npm, pip or git midway. */
  ocupado?: () => boolean
  feedUrl?: string
}

export type Atualizacao = ReturnType<typeof criarAtualizacao>

export function criarAtualizacao(d: AtualizacaoDeps) {
  const manual = !d.dir
  let state: AppUpdateState = { status: 'idle', version: null, percent: null, manual }
  let nova: NovaVersao | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  const set = (patch: Partial<AppUpdateState>) => {
    state = { ...state, ...patch }
    d.emit(state)
    return state
  }

  // One check at a time: the timer and the window button together cannot download the package twice into the same folder.
  let procurando: Promise<AppUpdateState> | null = null

  function check(): Promise<AppUpdateState> {
    if (state.status === 'ready') talvezInstalar()
    if (state.status === 'downloading' || state.status === 'ready') return Promise.resolve(state)
    procurando ||= procurar().finally(() => (procurando = null))
    return procurando
  }

  async function procurar(): Promise<AppUpdateState> {
    // Without network (SA_NO_NET) the button does not go to the internet either.
    if (process.env.SA_NO_NET) return state
    set({ status: 'checking', falha: null })
    try {
      const r = await d.fetch(d.feedUrl || FEED_URL, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json' } })
      // A feed that is down or invalid is not "already up to date": it is a check that failed.
      if (!r.ok) throw new Error(`o feed respondeu ${r.status}`)
      const v = lerFeedAgente(await r.json())
      if (!v) throw new Error('o feed não tem uma versão válida')
      // A version that already failed to start stays marked and is not reinstalled automatically.
      if (cmpVersion(v.versao, d.versao) <= 0) return set({ status: 'latest', version: null, percent: null })
      // The screen says that this version did not open here, instead of "you are on the newest".
      if (d.dir && versaoRuim(d.dir, v.versao)) return set({ status: 'latest', version: v.versao, percent: null, falha: 'ruim' })
      nova = v
      set({ status: 'available', version: v.versao, percent: null })
      if (!manual && d.auto()) void download()
      return state
    } catch (e) {
      d.log.aviso('não consegui procurar versão nova', { erro: textoErro(e) })
      return set({ status: 'error', falha: 'procura', percent: null })
    }
  }

  async function baixar(v: NovaVersao): Promise<Uint8Array> {
    const r = await d.fetch(v.url, { redirect: 'follow', signal: AbortSignal.timeout(10 * 60e3) })
    if (!r.ok || !r.body) throw new Error(`o download respondeu ${r.status}`)
    const total = Number(r.headers.get('content-length')) || 0
    // Size cap: a hostile server does not blow up memory before the sha256 check.
    if (total > MAX_PACOTE) {
      void r.body.cancel().catch(() => undefined)
      throw new Error('o pacote é maior que o limite')
    }
    const partes: Uint8Array[] = []
    let feito = 0
    const leitor = r.body.getReader()
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      feito += value.length
      if (feito > MAX_PACOTE) {
        void leitor.cancel().catch(() => undefined)
        throw new Error('o pacote é maior que o limite')
      }
      partes.push(value)
      if (total) set({ percent: Math.min(99, Math.floor((feito / total) * 100)) })
    }
    return Buffer.concat(partes)
  }

  async function download(): Promise<AppUpdateState> {
    if (manual || !nova || state.status !== 'available') return state
    const v = nova
    set({ status: 'downloading', percent: 0 })
    const dir = d.dir!
    const tmp = join(dir, 'versoes', `${v.versao}.baixando`)
    try {
      const dados = await baixar(v)
      if (sha256(dados) !== v.sha256) throw new Error('o pacote baixado não confere com o sha256 publicado')
      apagar(tmp)
      extrairTgz(dados, tmp)
      if (!existsSync(join(tmp, 'package', 'dist', 'specialist-agent.mjs'))) throw new Error('o pacote não tem o agente')
      const final = join(dir, 'versoes', v.versao)
      apagar(final)
      renameSync(join(tmp, 'package'), final)
      apagar(tmp)
      d.log.info('versão nova pronta', { versao: v.versao })
      const pronto = set({ status: 'ready', percent: 100 })
      talvezInstalar()
      return pronto
    } catch (e) {
      apagar(tmp)
      d.log.erro('a atualização falhou', { versao: v.versao, erro: textoErro(e) })
      return set({ status: 'error', falha: 'download', percent: null })
    }
  }

  /** Points the loader to the new version and restarts. Open windows reload on their own. With a job in the queue, refuses. */
  function install(): boolean {
    if (manual || state.status !== 'ready' || !nova) return false
    if (d.ocupado?.()) {
      set({ falha: 'fila' })
      return false
    }
    const arquivo = join(d.dir!, 'atual.json')
    let antes: string | null = null
    try {
      antes = readFileSync(arquivo, 'utf8')
    } catch {
      // no previous atual.json: nothing to restore
    }
    // The previous one is noted: if the new one does not even open, the loader goes back to it and marks the new one as bad.
    // proof 0: the new one has not yet confirmed that it started (the agent clears this once it is up).
    const ruins = lerAtual(d.dir!).ruins
    writeText(arquivo, JSON.stringify({ versao: nova.versao, anterior: d.versao, prova: 0, ...(ruins?.length ? { ruins } : {}) }) + '\n')
    d.log.info('reiniciando na versão nova', { de: d.versao, para: nova.versao })
    setTimeout(() => {
      // A job started in these 300 ms would be killed by the restart: undoes the switch.
      if (d.ocupado?.()) {
        // Without atual.json before, restores what was in effect: the version in use, with no pending proof.
        writeText(arquivo, antes !== null ? antes : JSON.stringify({ versao: d.versao }) + '\n')
        set({ falha: 'fila' })
        return
      }
      d.reiniciar()
    }, 300)
    return true
  }

  /** With "Atualizar sozinho" on and nobody using the manager, switches version without asking. */
  function talvezInstalar(): boolean {
    return state.status === 'ready' && d.auto() && !!d.podeReiniciar?.() && install()
  }

  return {
    get: () => {
      // The queue emptied: the banner stops saying "there is a job in progress".
      if (state.falha === 'fila' && !d.ocupado?.()) set({ falha: null })
      return state
    },
    check,
    download,
    install,
    talvezInstalar,
    start() {
      if (timer || process.env.SA_NO_NET) return
      setTimeout(() => void check(), PRIMEIRA).unref?.()
      timer = setInterval(() => void check(), SEMPRE)
      timer.unref?.()
    },
    /** "Atualizar sozinho" on with a version waiting: downloads right away. */
    setAuto(on: boolean) {
      if (on && state.status === 'available') void download()
    },
    stop() {
      if (timer) clearInterval(timer)
      timer = null
    },
  }
}

/** Keeps only the version in use and the previous one. */
export function limparVersoes(dir: string, atual: string) {
  const pasta = join(dir, 'versoes')
  if (!existsSync(pasta)) return
  const versoes = readdirSync(pasta)
    .filter((n) => /^\d+\.\d+\.\d+$/.test(n))
    .sort(cmpVersion)
  const manter = new Set([atual, ...versoes.filter((n) => cmpVersion(n, atual) < 0).slice(-1)])
  for (const n of readdirSync(pasta)) if (!manter.has(n)) apagar(join(pasta, n))
}

interface Atual {
  versao?: string
  anterior?: string
  prova?: number
  provaEm?: number
  ruins?: string[]
}

function lerAtual(dir: string): Atual {
  try {
    const j = JSON.parse(readFileSync(join(dir, 'atual.json'), 'utf8'))
    return j && typeof j === 'object' ? { ...j, ruins: Array.isArray(j.ruins) ? j.ruins.filter((v: unknown) => typeof v === 'string') : undefined } : {}
  } catch {
    return {}
  }
}

/** Version the loader points to. */
export function versaoAtual(dir: string): string | null {
  const v = lerAtual(dir).versao
  return typeof v === 'string' ? v : null
}

/** Version the loader already had to abandon (did not start): it is not offered nor reinstalled automatically. */
export function versaoRuim(dir: string, versao: string): boolean {
  return !!lerAtual(dir).ruins?.includes(versao)
}

/** The version in use really started: removes the "proof" from atual.json so the loader does not go back to the previous one. */
export function confirmarVersao(dir: string, versao: string) {
  const a = lerAtual(dir)
  if (a.versao !== versao || a.prova === undefined) return
  const { prova: _prova, provaEm: _provaEm, ...resto } = a
  writeText(join(dir, 'atual.json'), JSON.stringify(resto) + '\n')
}

/** Whoever already had the agent installed still uses the old loader (iniciar.mjs): the new version rewrites it on start. Returns whether it changed. */
export function atualizarCarregador(dir: string, texto: string): boolean {
  const arquivo = join(dir, 'iniciar.mjs')
  // Without iniciar.mjs it is not an installer install: creates nothing.
  if (!existsSync(arquivo)) return false
  if (readFileSync(arquivo, 'utf8') === texto) return false
  writeText(arquivo, texto)
  return true
}
