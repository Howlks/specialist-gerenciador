// Fila de tarefas: uma por vez, com passos, log ao vivo, cancelar e pedir aprovação.
import { existsSync, mkdirSync } from 'node:fs'
import { conferirClone } from '@specialist-agent/core/node/clone'
import type { Approval, Job, JobKind, JobResult, JobStep } from '../shared/types.ts'
import type { ExecLike } from './exec.ts'
import { emOperacao } from './files.ts'

const MAX_LOG = 3000
/** Limites de cada passo exec e shell: sem nenhuma saída e no total. O campo `timeout` do passo vale no lugar dos dois. */
export const SEM_SAIDA_MS = 15 * 60e3
export const TOTAL_MS = 2 * 3600e3

function textoDoLimite(ms: number): string {
  if (ms >= 3600e3 && ms % 3600e3 === 0) return `${ms / 3600e3} h`
  if (ms >= 60e3) return `${Math.round(ms / 60e3)} min`
  return `${Math.max(1, Math.round(ms / 1000))} s`
}
/** Quanto a tarefa espera a pessoa aprovar antes de ser negada (senão a fila inteira para). */
export const APROVACAO_MS = 30 * 60e3
/** Tarefas guardadas na lista. As que ainda vão rodar nunca saem: só as terminadas mais antigas. */
export const MAX_JOBS = 60
let seq = 0

export type Log = (text: string) => void
export type StepOutcome = { ok?: boolean; approval?: Approval } | null | undefined

/** Passo com função: roda no processo principal e nunca vai para a janela. */
export interface RunStep extends JobStep {
  run?: (log: Log, job: Job, answer?: string) => Promise<StepOutcome> | StepOutcome
}

interface InternalJob extends Omit<Job, 'steps'> {
  steps: RunStep[]
  meta: Record<string, unknown>
  answer?: ((value: string | null) => void) | null
}

/** Tira códigos de cor e de cursor do terminal (ficam ilegíveis na janela). */
export const stripAnsi = (s: string) =>
  s
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b[@-_]/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')

type StepReturn = boolean | 'manual' | { approval: Approval }

const LIVE: readonly string[] = ['queued', 'running', 'waiting']

export interface JobsOptions {
  exec: ExecLike
  emit?: (job: Job) => void
  onDone?: (job: Job) => unknown
  openUrl?: (url: string) => void
}


export function createJobs({ exec, emit = () => {}, onDone = () => {}, openUrl = () => {} }: JobsOptions) {
  const jobs: InternalJob[] = []
  let running: InternalJob | null = null
  let flushTimer: ReturnType<typeof setTimeout> | null = null

  const pub = (j: InternalJob): Job => ({
    id: j.id, kind: j.kind, title: j.title, targets: j.targets, state: j.state, createdAt: j.createdAt, startedAt: j.startedAt, endedAt: j.endedAt,
    steps: j.steps.map(({ run: _run, ...s }) => s), log: j.log.slice(-400), approval: j.approval || null, results: j.results,
  })
  const send = (j: InternalJob) => emit(pub(j))
  // Junta várias linhas de log antes de mandar para a janela.
  const sendSoon = (j: InternalJob) => {
    if (flushTimer) return
    flushTimer = setTimeout(() => {
      flushTimer = null
      send(j)
    }, 120)
  }

  function log(j: InternalJob, text: string) {
    for (const line of stripAnsi(String(text)).replace(/\r(?!\n)/g, '\n').split('\n')) {
      if (line.trim()) j.log.push(line.slice(0, 2000))
    }
    if (j.log.length > MAX_LOG) j.log.splice(0, j.log.length - MAX_LOG)
    sendSoon(j)
  }

  async function runStep(j: InternalJob, s: RunStep): Promise<StepReturn> {
    const out = (chunk: string) => log(j, chunk)
    if (s.k === 'header') return true
    if (s.k === 'mkdir') {
      mkdirSync(s.path || '', { recursive: true })
      return true
    }
    if (s.k === 'note' || s.k === 'copy') return 'manual'
    // Página para baixar ou terminar: vira passo da pessoa, com o botão "Abrir página" na fila.
    // Nada abre o navegador sozinho; só os ajustes do sistema (auto) abrem direto, como em remover um programa.
    if (s.k === 'open') {
      if (s.auto && s.url) openUrl(s.url)
      return 'manual'
    }
    if (s.unlessExists && existsSync(s.unlessExists)) {
      // Pasta que já existe só é reaproveitada se for um clone do mesmo endereço; nada nela é mudado.
      if (s.cloneOf && conferirClone(s.unlessExists, s.cloneOf) !== 'mesmo') {
        log(j, `! A pasta ${s.unlessExists} já existe e não é um clone de ${s.cloneOf}. Não mexi nela: mova ou apague a pasta e instale de novo. / The folder ${s.unlessExists} already exists and is not a clone of ${s.cloneOf}. I left it alone: move or delete it and install again.`)
        return false
      }
      if (s.cloneOf) log(j, `A pasta ${s.unlessExists} já existe, com o clone de ${s.cloneOf}. Usei como está, sem atualizar. / The folder ${s.unlessExists} already exists with the clone of ${s.cloneOf}. Used as is, not updated.`)
      s.skipped = true
      return true
    }
    if (s.cwd && !existsSync(s.cwd)) mkdirSync(s.cwd, { recursive: true })
    if (s.k === 'fn') {
      const r = await s.run?.(out, pub(j))
      if (r?.approval) return { approval: r.approval }
      return r?.ok ? true : !!s.lenient
    }
    log(j, '$ ' + (s.k === 'shell' ? s.cmd : [s.file, ...(s.args || [])].join(' ')))
    // Dois limites por passo: sem nenhuma saída e no total. Ao estourar, os processos da tarefa morrem e o passo
    // fica com erro, como numa exceção.
    const estado: { parou: string | null } = { parou: null }
    let ocioso: ReturnType<typeof setTimeout> | null = null
    const matar = (motivo: string) => {
      if (estado.parou) return
      estado.parou = motivo
      if (exec.matarGrupo) exec.matarGrupo(j.id)
      else exec.killAll()
    }
    const armarOcioso = () => {
      if (s.timeout) return
      if (ocioso) clearTimeout(ocioso)
      ocioso = setTimeout(() => matar(`Passo parado: ${textoDoLimite(SEM_SAIDA_MS)} sem nenhuma saída. / Step stopped: no output for ${textoDoLimite(SEM_SAIDA_MS)}.`), SEM_SAIDA_MS)
    }
    const limite = s.timeout || TOTAL_MS
    const total = setTimeout(() => matar(`Passo parado: passou do limite de ${textoDoLimite(limite)}. / Step stopped: over the ${textoDoLimite(limite)} limit.`), limite)
    armarOcioso()
    const quandoSaida = (chunk: string) => {
      out(chunk)
      armarOcioso()
    }
    let r: Awaited<ReturnType<ExecLike['shell']>>
    try {
      r = s.k === 'shell' ? await exec.shell(s.cmd || '', { cwd: s.cwd, onData: quandoSaida }) : await exec.tool(s.file || '', s.args || [], { cwd: s.cwd, onData: quandoSaida })
    } finally {
      clearTimeout(total)
      if (ocioso) clearTimeout(ocioso)
    }
    if (estado.parou) throw new Error(estado.parou)
    if (r.missing) log(j, r.err ? `! ${s.file || 'shell'}: ${r.err}` : `! ${s.file || 'shell'}: not found`)
    if (s.refreshPath && exec.refreshPath) await exec.refreshPath().catch(() => undefined)
    return r.code === 0 || !!s.lenient
  }

  // Espera a pessoa aprovar (ou não) o comando pedido pelo marketplace.
  async function approve(j: InternalJob, s: RunStep, first: StepReturn): Promise<StepReturn> {
    let r = first
    while (typeof r === 'object' && r.approval) {
      j.state = 'waiting'
      j.approval = r.approval
      send(j)
      let espera: ReturnType<typeof setTimeout> | null = null
      const answer = await new Promise<string | null>((res) => {
        j.answer = res
        espera = setTimeout(() => {
          log(j, '! Sem resposta em ' + textoDoLimite(APROVACAO_MS) + ': negado. / No answer in ' + textoDoLimite(APROVACAO_MS) + ': denied.')
          res(null)
        }, APROVACAO_MS)
      })
      if (espera) clearTimeout(espera)
      j.answer = null
      j.approval = null
      // Cancelar durante a espera mantém a tarefa cancelada.
      if ((j.state as string) === 'canceled') return false
      j.state = 'running'
      if (!answer) return false
      const next = await s.run?.((c) => log(j, c), pub(j), answer)
      r = next?.approval ? { approval: next.approval } : !!next?.ok
    }
    return r
  }

  function finishState(j: InternalJob) {
    const vals = Object.values(j.results)
    const anyErr = j.steps.some((s) => s.state === 'error') || vals.includes('error')
    return anyErr ? 'error' : vals.includes('manual') || j.steps.some((s) => s.state === 'manual') ? 'manual' : 'done'
  }

  async function runJob(j: InternalJob) {
    j.state = 'running'
    j.startedAt = new Date().toISOString()
    send(j)
    let item: string | null = null
    for (const s of j.steps) {
      if ((j.state as string) === 'canceled') break
      if (s.k === 'header') {
        item = s.itemId || s.key || null
        if (item) j.results[item] = j.results[item] || 'ok'
        s.state = 'ok'
        continue
      }
      if (item && j.results[item] === 'error') {
        s.state = 'skipped'
        continue
      }
      s.state = 'running'
      send(j)
      let r: StepReturn
      try {
        r = await approve(j, s, await runStep(j, s))
      } catch (e) {
        log(j, '! ' + ((e as Error).message || e))
        r = false
      }
      if ((j.state as string) === 'canceled') {
        s.state = 'canceled'
        break
      }
      s.state = r === 'manual' ? 'manual' : r ? (s.skipped ? 'skipped' : 'ok') : 'error'
      if (item && s.state === 'manual' && j.results[item] === 'ok') j.results[item] = 'manual'
      if (item && s.state === 'error') j.results[item] = 'error'
      if (!item && s.state === 'error' && !s.lenient) break
      send(j)
    }
    if ((j.state as string) !== 'canceled') j.state = finishState(j)
    j.endedAt = new Date().toISOString()
    send(j)
    try {
      await onDone(pub(j))
    } catch {
      // o que vem depois (rescan, aviso) não pode travar a fila
    }
  }

  async function pump() {
    if (running) return
    // A lista vem da mais nova para a mais antiga: a fila roda na ordem em que as tarefas chegaram.
    const next = jobs.findLast((j) => j.state === 'queued')
    if (!next) return
    running = next
    try {
      // Cada tarefa é uma operação: os arquivos de configuração ganham a cópia .sa-bak uma vez por tarefa.
      await emOperacao(() => (exec.comGrupo ? exec.comGrupo(next.id, () => runJob(next)) : runJob(next)))
    } finally {
      running = null
      setImmediate(pump)
    }
  }

  /** steps: [{k, label, ...}]. targets: ids ou chaves envolvidas (para a janela mostrar). */
  function add({ kind, title, steps, targets = [], meta = {} }: { kind: JobKind; title: string; steps: RunStep[]; targets?: string[]; meta?: Record<string, unknown> }): Job {
    const j: InternalJob = {
      id: `j${Date.now().toString(36)}${(++seq).toString(36)}`, kind, title, targets, meta, steps: steps.map((s) => ({ ...s, state: 'queued' })),
      state: 'queued', log: [], results: {} as Record<string, JobResult>, approval: null, createdAt: new Date().toISOString(),
    }
    jobs.unshift(j)
    for (let i = jobs.length - 1; i >= 0 && jobs.length > MAX_JOBS; i--) if (!LIVE.includes(jobs[i]!.state)) jobs.splice(i, 1)
    send(j)
    setImmediate(pump)
    return pub(j)
  }

  function cancel(id: string) {
    const j = jobs.find((x) => x.id === id)
    if (!j) return false
    if (j.state === 'queued') {
      j.state = 'canceled'
      send(j)
      // Saiu da fila sem rodar: o que vem depois de toda tarefa (o rescan, que tira a versão guardada da atualização
      // que não aconteceu) roda também.
      Promise.resolve()
        .then(() => onDone(pub(j)))
        .catch(() => undefined)
      return true
    }
    if (j.state === 'running' || j.state === 'waiting') {
      j.state = 'canceled'
      j.answer?.(null)
      // Só os processos desta tarefa: o que abriu fora da fila (o scan, a verificação de atualizações) segue.
      if (exec.matarGrupo) exec.matarGrupo(j.id)
      else exec.killAll()
      send(j)
      return true
    }
    return false
  }

  function answer(id: string, value: string | null) {
    const j = jobs.find((x) => x.id === id)
    if (!j || !j.answer) return false
    const fn = j.answer
    j.answer = null
    fn(value)
    return true
  }

  /** Nega o que espera aprovação (ninguém está olhando). */
  function negarAprovacoes() {
    for (const j of jobs) {
      if (j.state !== 'waiting' || !j.answer) continue
      log(j, '! Nenhuma janela aberta para aprovar: negado. / No window open to approve: denied.')
      j.answer(null)
    }
  }

  function clearFinished() {
    for (let i = jobs.length - 1; i >= 0; i--) if (!LIVE.includes(jobs[i]!.state)) jobs.splice(i, 1)
  }

  return { add, cancel, answer, list: () => jobs.map(pub), busy: () => !!running, clearFinished, negarAprovacoes }
}
