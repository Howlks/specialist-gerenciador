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
/** Teto do pacote baixado (o do agente tem poucos MB). */
export const MAX_PACOTE = 150 * 1024 * 1024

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
  /** Há tarefa na fila ou rodando? Reiniciar mataria npm, pip ou git no meio. */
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

  // Uma procura por vez: o relógio e o botão da janela juntos não podem baixar o pacote duas vezes na mesma pasta.
  let procurando: Promise<AppUpdateState> | null = null

  function check(): Promise<AppUpdateState> {
    if (state.status === 'ready') talvezInstalar()
    if (state.status === 'downloading' || state.status === 'ready') return Promise.resolve(state)
    procurando ||= procurar().finally(() => (procurando = null))
    return procurando
  }

  async function procurar(): Promise<AppUpdateState> {
    // Sem rede (SA_NO_NET) o botão também não vai à internet.
    if (process.env.SA_NO_NET) return state
    set({ status: 'checking', falha: null })
    try {
      const r = await d.fetch(d.feedUrl || FEED_URL, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json' } })
      // Feed fora do ar ou inválido não é "já está atualizado": é procura que falhou.
      if (!r.ok) throw new Error(`o feed respondeu ${r.status}`)
      const v = lerFeedAgente(await r.json())
      if (!v) throw new Error('o feed não tem uma versão válida')
      // Versão que já falhou ao subir fica marcada e não é reinstalada sozinha.
      if (cmpVersion(v.versao, d.versao) <= 0) return set({ status: 'latest', version: null, percent: null })
      // A tela diz que essa versão não abriu aqui, em vez de "você está na mais nova".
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
    // Teto de tamanho: um servidor hostil não estoura a memória antes da conferência do sha256.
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
      return set({ status: 'error', falha: 'download', percent: null })
    }
  }

  /** Aponta o carregador para a versão nova e reinicia. As janelas abertas recarregam sozinhas. Com tarefa na fila, recusa. */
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
      // sem atual.json anterior: nada a restaurar
    }
    // A anterior fica anotada: se a nova nem abrir, o carregador volta para ela e marca a nova como ruim.
    // prova 0: a nova ainda não confirmou que subiu (o agente apaga isso ao ficar no ar).
    const ruins = lerAtual(d.dir!).ruins
    writeFileSync(arquivo, JSON.stringify({ versao: nova.versao, anterior: d.versao, prova: 0, ...(ruins?.length ? { ruins } : {}) }) + '\n')
    d.log.info('reiniciando na versão nova', { de: d.versao, para: nova.versao })
    setTimeout(() => {
      // Uma tarefa iniciada nesses 300 ms seria morta pelo reinício: desfaz a troca.
      if (d.ocupado?.()) {
        // Sem atual.json antes, devolve o que valia: a versão em uso, sem prova pendente.
        writeFileSync(arquivo, antes !== null ? antes : JSON.stringify({ versao: d.versao }) + '\n')
        set({ falha: 'fila' })
        return
      }
      d.reiniciar()
    }, 300)
    return true
  }

  /** Com "Atualizar sozinho" ligado e ninguém usando o gerenciador, troca de versão sem perguntar. */
  function talvezInstalar(): boolean {
    return state.status === 'ready' && d.auto() && !!d.podeReiniciar?.() && install()
  }

  return {
    get: () => {
      // A fila esvaziou: a faixa deixa de dizer "há tarefa em andamento".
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

/** Versão para onde o carregador aponta. */
export function versaoAtual(dir: string): string | null {
  const v = lerAtual(dir).versao
  return typeof v === 'string' ? v : null
}

/** Versão que o carregador já teve de abandonar (não subiu): não é oferecida nem reinstalada sozinha. */
export function versaoRuim(dir: string, versao: string): boolean {
  return !!lerAtual(dir).ruins?.includes(versao)
}

/** A versão em uso subiu de verdade: tira a "prova" do atual.json para o carregador não voltar para a anterior. */
export function confirmarVersao(dir: string, versao: string) {
  const a = lerAtual(dir)
  if (a.versao !== versao || a.prova === undefined) return
  const { prova: _prova, provaEm: _provaEm, ...resto } = a
  writeFileSync(join(dir, 'atual.json'), JSON.stringify(resto) + '\n')
}

/** Quem já tinha o agente instalado ainda usa o carregador (iniciar.mjs) antigo: a versão nova o regrava ao subir. Devolve se mudou. */
export function atualizarCarregador(dir: string, texto: string): boolean {
  const arquivo = join(dir, 'iniciar.mjs')
  // Sem iniciar.mjs não é uma instalação do instalador: não cria nada.
  if (!existsSync(arquivo)) return false
  if (readFileSync(arquivo, 'utf8') === texto) return false
  writeFileSync(arquivo, texto)
  return true
}
