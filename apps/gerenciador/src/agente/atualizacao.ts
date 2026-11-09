// Atualização do próprio agente. Lê a versão no app.json do site, baixa o pacote das Releases do GitHub,
// confere o sha256 publicado pelo site (duas origens diferentes) e troca de versão reiniciando o agente.
// A versão anterior fica guardada; o carregador (iniciar.mjs) só aponta para a nova depois de conferida.
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppUpdateState } from '../shared/types.ts'
import type { Log } from './log.ts'
import { textoErro } from './log.ts'
import { extrairTgz, sha256, sha256Valido, urlDoPacote } from './pacote.ts'
import { cmpVersion } from './status.ts'

export const FEED_URL = 'https://specialistagent.com.br/app.json'
const PRIMEIRA = 30e3
const SEMPRE = 6 * 3600e3

export interface NovaVersao {
  versao: string
  url: string
  sha256: string
}

/** Lê o app.json do site: versão, endereço do pacote e sha256. Descarta o que não for das Releases deste repositório. */
export function lerFeedAgente(dados: unknown): NovaVersao | null {
  const app = (dados as { app?: { versao?: unknown; agente?: { url?: unknown; sha256?: unknown } } })?.app
  const versao = typeof app?.versao === 'string' && /^\d+\.\d+\.\d+$/.test(app.versao) ? app.versao : null
  const url = app?.agente?.url
  const hash = app?.agente?.sha256
  return versao && urlDoPacote(url) && sha256Valido(hash) ? { versao, url, sha256: hash } : null
}

export interface AtualizacaoDeps {
  versao: string
  /** Pasta da instalação (~/.specialist-agent/agente). Sem ela (npx ou código), a atualização é manual. */
  dir: string | null
  auto: () => boolean
  fetch: typeof fetch
  emit: (s: AppUpdateState) => void
  log: Log
  /** Fecha o servidor e sobe a versão nova. */
  reiniciar: () => void
  /** Dá para trocar de versão agora sem atrapalhar ninguém (nenhuma janela aberta e nada na fila)? */
  podeReiniciar?: () => boolean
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

  // Uma procura por vez: o relógio e o botão da janela juntos não podem baixar o pacote duas vezes na mesma pasta.
  let procurando: Promise<AppUpdateState> | null = null

  function check(): Promise<AppUpdateState> {
    if (state.status === 'ready') talvezInstalar()
    if (state.status === 'downloading' || state.status === 'ready') return Promise.resolve(state)
    procurando ||= procurar().finally(() => (procurando = null))
    return procurando
  }

  async function procurar(): Promise<AppUpdateState> {
    set({ status: 'checking' })
    try {
      const r = await d.fetch(d.feedUrl || FEED_URL, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json' } })
      const v = r.ok ? lerFeedAgente(await r.json()) : null
      if (!v || cmpVersion(v.versao, d.versao) <= 0) return set({ status: 'latest', version: null, percent: null })
      nova = v
      set({ status: 'available', version: v.versao, percent: null })
      if (!manual && d.auto()) void download()
      return state
    } catch (e) {
      d.log.aviso('não consegui procurar versão nova', { erro: textoErro(e) })
      return set({ status: 'idle' })
    }
  }

  async function baixar(v: NovaVersao): Promise<Uint8Array> {
    const r = await d.fetch(v.url, { redirect: 'follow', signal: AbortSignal.timeout(10 * 60e3) })
    if (!r.ok || !r.body) throw new Error(`o download respondeu ${r.status}`)
    const total = Number(r.headers.get('content-length')) || 0
    const partes: Uint8Array[] = []
    let feito = 0
    const leitor = r.body.getReader()
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      partes.push(value)
      feito += value.length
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
      rmSync(tmp, { recursive: true, force: true })
      extrairTgz(dados, tmp)
      if (!existsSync(join(tmp, 'package', 'dist', 'specialist-agent.mjs'))) throw new Error('o pacote não tem o agente')
      const final = join(dir, 'versoes', v.versao)
      rmSync(final, { recursive: true, force: true })
      renameSync(join(tmp, 'package'), final)
      rmSync(tmp, { recursive: true, force: true })
      d.log.info('versão nova pronta', { versao: v.versao })
      const pronto = set({ status: 'ready', percent: 100 })
      talvezInstalar()
      return pronto
    } catch (e) {
      rmSync(tmp, { recursive: true, force: true })
      d.log.erro('a atualização falhou', { versao: v.versao, erro: textoErro(e) })
      return set({ status: 'error', percent: null })
    }
  }

  /** Aponta o carregador para a versão nova e reinicia. As janelas abertas recarregam sozinhas. */
  function install(): boolean {
    if (manual || state.status !== 'ready' || !nova) return false
    // A anterior fica anotada: se a nova nem abrir, o carregador volta para ela.
    writeFileSync(join(d.dir!, 'atual.json'), JSON.stringify({ versao: nova.versao, anterior: d.versao }) + '\n')
    d.log.info('reiniciando na versão nova', { de: d.versao, para: nova.versao })
    setTimeout(() => d.reiniciar(), 300)
    return true
  }

  /** Com "Atualizar sozinho" ligado e ninguém usando o gerenciador, troca de versão sem perguntar. */
  function talvezInstalar(): boolean {
    return state.status === 'ready' && d.auto() && !!d.podeReiniciar?.() && install()
  }

  return {
    get: () => state,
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
    /** "Atualizar sozinho" ligado com versão esperando: baixa já. */
    setAuto(on: boolean) {
      if (on && state.status === 'available') void download()
    },
    stop() {
      if (timer) clearInterval(timer)
      timer = null
    },
  }
}

/** Guarda só a versão em uso e a anterior. */
export function limparVersoes(dir: string, atual: string) {
  const pasta = join(dir, 'versoes')
  if (!existsSync(pasta)) return
  const versoes = readdirSync(pasta)
    .filter((n) => /^\d+\.\d+\.\d+$/.test(n))
    .sort(cmpVersion)
  const manter = new Set([atual, ...versoes.filter((n) => cmpVersion(n, atual) < 0).slice(-1)])
  for (const n of readdirSync(pasta)) if (!manter.has(n)) rmSync(join(pasta, n), { recursive: true, force: true })
}

/** Versão para onde o carregador aponta. */
export function versaoAtual(dir: string): string | null {
  try {
    const v = JSON.parse(readFileSync(join(dir, 'atual.json'), 'utf8')).versao
    return typeof v === 'string' ? v : null
  } catch {
    return null
  }
}
