// Job queue: one at a time, with steps, live log, cancel and approval requests.
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { checkClone } from '@specialist-agent/core/node/clone'
import type { Approval, Job, JobKind, JobResult, JobStep } from '../shared/types.ts'
import type { ExecLike } from './exec.ts'
import { inOperation } from './files.ts'

const MAX_LOG = 3000
/** Limits of each exec and shell step: with no output at all and in total. The step's `timeout` field replaces both. */
export const NO_OUTPUT_MS = 15 * 60e3
export const TOTAL_MS = 2 * 3600e3

function limitText(ms: number): string {
  if (ms >= 3600e3 && ms % 3600e3 === 0) return `${ms / 3600e3} h`
  if (ms >= 60e3) return `${Math.round(ms / 60e3)} min`
  return `${Math.max(1, Math.round(ms / 1000))} s`
}
/** How long the job waits for the user to approve before being denied (otherwise the whole queue stops). */
export const APPROVAL_MS = 30 * 60e3
/** Jobs kept in the list. The ones still to run never leave: only the oldest finished ones. */
export const MAX_JOBS = 60
let seq = 0

export type Log = (text: string) => void
export type StepOutcome = { ok?: boolean; approval?: Approval } | null | undefined

/** Step with a function: runs in the main process and never goes to the window. */
export interface RunStep extends JobStep {
  /** `signal` aborts when the job is cancelled: a step that is still deciding what to do stops there. */
  run?: (log: Log, job: Job, answer?: string, signal?: AbortSignal) => Promise<StepOutcome> | StepOutcome
  /** Asked right before the step, whatever its kind: false, and the step fails without starting. */
  before?: (log: Log) => boolean
}

interface InternalJob extends Omit<Job, 'steps'> {
  steps: RunStep[]
  meta: Record<string, unknown>
  answer?: ((value: string | null) => void) | null
  /** Aborted by the cancel (R13). */
  abort: AbortController
}

/** Strips terminal color and cursor codes (they are unreadable in the window). */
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
  /** After each job, with the meta it was created with (the request source, for the log). */
  onDone?: (job: Job, meta: Record<string, unknown>) => unknown
  openUrl?: (url: string) => void
}


export function createJobs({ exec, emit = () => {}, onDone = () => {}, openUrl = () => {} }: JobsOptions) {
  const jobs: InternalJob[] = []
  let running: InternalJob | null = null
  /** Something outside the queue is writing: nothing leaves the queue until it ends. */
  let held = 0
  let flushTimer: ReturnType<typeof setTimeout> | null = null

  const pub = (j: InternalJob): Job => ({
    id: j.id, kind: j.kind, title: j.title, targets: j.targets, state: j.state, createdAt: j.createdAt, startedAt: j.startedAt, endedAt: j.endedAt,
    steps: j.steps.map(({ run: _run, before: _before, ...s }) => s), log: j.log.slice(-400), approval: j.approval || null, results: j.results,
  })
  const send = (j: InternalJob) => emit(pub(j))
  // Groups several log lines before sending them to the window.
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
    if (s.before && !s.before(out)) return false
    if (s.k === 'mkdir') {
      mkdirSync(s.path || '', { recursive: true })
      return true
    }
    if (s.k === 'note' || s.k === 'copy') return 'manual'
    // A page to download or finish: becomes a manual step, with the "Abrir página" button in the queue.
    // Nothing opens the browser on its own; only the system settings (auto) open directly, as when removing a program.
    if (s.k === 'open') {
      if (s.auto && s.url) openUrl(s.url)
      return 'manual'
    }
    // Taking a clone to the analyzed commit only happens right after cloning: a folder that already existed does not change.
    if (s.afterClone && !j.steps.some((x) => x.unlessExists === s.afterClone && x.state === 'ok')) {
      s.skipped = true
      return true
    }
    if (s.unlessExists && existsSync(s.unlessExists)) {
      // A folder that already exists is only reused if it is a clone of the same address; nothing in it is changed.
      if (s.cloneOf && checkClone(s.unlessExists, s.cloneOf) !== 'mesmo') {
        log(j, `! A pasta ${s.unlessExists} já existe e não é um clone de ${s.cloneOf}. Não mexi nela: mova ou apague a pasta e instale de novo. / The folder ${s.unlessExists} already exists and is not a clone of ${s.cloneOf}. I left it alone: move or delete it and install again.`)
        return false
      }
      if (s.cloneOf) log(j, `A pasta ${s.unlessExists} já existe, com o clone de ${s.cloneOf}. Usei como está, sem atualizar. / The folder ${s.unlessExists} already exists with the clone of ${s.cloneOf}. Used as is, not updated.`)
      s.skipped = true
      return true
    }
    if (s.cwd && !existsSync(s.cwd)) mkdirSync(s.cwd, { recursive: true })
    if (s.k === 'fn') {
      const r = await s.run?.(out, pub(j), undefined, j.abort.signal)
      if (r?.approval) return { approval: r.approval }
      return r?.ok ? true : !!s.lenient
    }
    log(j, '$ ' + (s.k === 'shell' ? s.cmd : [s.file, ...(s.args || [])].join(' ')))
    // Two limits per step: with no output at all and in total. When one is exceeded, the job's processes die and the step
    // ends with an error, as in an exception.
    const state: { stopped: string | null } = { stopped: null }
    let idle: ReturnType<typeof setTimeout> | null = null
    const killJob = (reason: string) => {
      if (state.stopped) return
      state.stopped = reason
      if (exec.killGroup) exec.killGroup(j.id)
      else exec.killAll()
    }
    const armIdle = () => {
      if (s.timeout) return
      if (idle) clearTimeout(idle)
      idle = setTimeout(() => killJob(`Passo parado: ${limitText(NO_OUTPUT_MS)} sem nenhuma saída. / Step stopped: no output for ${limitText(NO_OUTPUT_MS)}.`), NO_OUTPUT_MS)
    }
    const limit = s.timeout || TOTAL_MS
    const total = setTimeout(() => killJob(`Passo parado: passou do limite de ${limitText(limit)}. / Step stopped: over the ${limitText(limit)} limit.`), limit)
    armIdle()
    const whenOutput = (chunk: string) => {
      out(chunk)
      armIdle()
    }
    let r: Awaited<ReturnType<ExecLike['shell']>>
    try {
      r = s.k === 'shell' ? await exec.shell(s.cmd || '', { cwd: s.cwd, onData: whenOutput }) : await exec.tool(s.file || '', s.args || [], { cwd: s.cwd, onData: whenOutput })
    } finally {
      clearTimeout(total)
      if (idle) clearTimeout(idle)
    }
    if (state.stopped) throw new Error(state.stopped)
    if (r.missing) log(j, r.err ? `! ${s.file || 'shell'}: ${r.err}` : `! ${s.file || 'shell'}: not found`)
    if (s.refreshPath && exec.refreshPath) await exec.refreshPath().catch(() => undefined)
    return r.code === 0 || !!s.lenient
  }

  // Waits for the user to approve (or not) the command requested by the marketplace.
  async function approve(j: InternalJob, s: RunStep, first: StepReturn): Promise<StepReturn> {
    let r = first
    while (typeof r === 'object' && r.approval) {
      j.state = 'waiting'
      j.approval = r.approval
      send(j)
      let wait: ReturnType<typeof setTimeout> | null = null
      const answer = await new Promise<string | null>((res) => {
        j.answer = res
        wait = setTimeout(() => {
          log(j, '! Sem resposta em ' + limitText(APPROVAL_MS) + ': negado. / No answer in ' + limitText(APPROVAL_MS) + ': denied.')
          res(null)
        }, APPROVAL_MS)
      })
      if (wait) clearTimeout(wait)
      // Only the sha256 the window showed is an acceptance: any other text goes nowhere near `--accept-command`.
      const shown = j.approval?.sha256
      j.answer = null
      j.approval = null
      // Cancelling during the wait keeps the job cancelled.
      if ((j.state as string) === 'canceled') return false
      j.state = 'running'
      if (!answer) return false
      if (answer !== shown) {
        log(j, '! Aprovação com outro código: negado. / Approval with a different code: denied.')
        return false
      }
      const next = await s.run?.((c) => log(j, c), pub(j), answer, j.abort.signal)
      r = next?.approval ? { approval: next.approval } : !!next?.ok
    }
    return r
  }

  // The fetch or checkout of the analyzed commit did not finish: the folder this job just cloned is removed, so no clone stays
  // at a commit that was not analyzed and a later install clones again instead of reusing it (R8).
  function removeClone(j: InternalJob, s: RunStep) {
    if (!s.afterClone) return
    try {
      rmSync(s.afterClone, { recursive: true, force: true, maxRetries: 3 })
      log(j, `A pasta ${s.afterClone}, que acabei de clonar, não chegou ao commit analisado: apaguei. / The folder ${s.afterClone}, which I had just cloned, did not reach the analyzed commit: deleted.`)
    } catch (e) {
      log(j, `! Não consegui apagar a pasta ${s.afterClone} (${(e as Error).message}). Ela não está no commit analisado: apague antes de instalar de novo. / Could not delete the folder ${s.afterClone}. It is not at the analyzed commit: delete it before installing again.`)
    }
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
        if (!s.skipped) removeClone(j, s)
        break
      }
      s.state = r === 'manual' ? 'manual' : r ? (s.skipped ? 'skipped' : 'ok') : 'error'
      if (s.state === 'error') removeClone(j, s)
      if (item && s.state === 'manual' && j.results[item] === 'ok') j.results[item] = 'manual'
      if (item && s.state === 'error') j.results[item] = 'error'
      if (!item && s.state === 'error' && !s.lenient) break
      send(j)
    }
    if ((j.state as string) !== 'canceled') j.state = finishState(j)
    j.endedAt = new Date().toISOString()
    send(j)
    try {
      await onDone(pub(j), j.meta)
    } catch {
      // what comes after (rescan, warning) cannot block the queue
    }
  }

  async function pump() {
    if (running || held) return
    // The list goes from newest to oldest: the queue runs in the order the jobs arrived.
    const next = jobs.findLast((j) => j.state === 'queued')
    if (!next) return
    running = next
    try {
      // Each job is one operation: the configuration files get the .sa-bak copy once per job.
      await inOperation(() => (exec.withGroup ? exec.withGroup(next.id, () => runJob(next)) : runJob(next)))
    } finally {
      running = null
      setImmediate(pump)
    }
  }

  /** steps: [{k, label, ...}]. targets: ids or keys involved (for the window to show). */
  function add({ kind, title, steps, targets = [], meta = {} }: { kind: JobKind; title: string; steps: RunStep[]; targets?: string[]; meta?: Record<string, unknown> }): Job {
    // The same action confirmed twice (a modal left open in another window, a double click): a job still to run, or running,
    // of the same kind, for the same AI, that already covers every item is the one returned. A second removal of the same folder never queues.
    const same = targets.length ? jobs.find((x) => LIVE.includes(x.state) && x.kind === kind && (x.meta.ai ?? 'claude') === (meta.ai ?? 'claude') && targets.every((t) => x.targets.includes(t))) : undefined
    if (same) return pub(same)
    const j: InternalJob = {
      id: `j${Date.now().toString(36)}${(++seq).toString(36)}`, kind, title, targets, meta, steps: steps.map((s) => ({ ...s, state: 'queued' })),
      state: 'queued', log: [], results: {} as Record<string, JobResult>, approval: null, createdAt: new Date().toISOString(), abort: new AbortController(),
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
      // Left the queue without running: what comes after every job (the rescan, which removes the stored version of the update
      // that did not happen) runs too.
      Promise.resolve()
        .then(() => onDone(pub(j), j.meta))
        .catch(() => undefined)
      return true
    }
    if (j.state === 'running' || j.state === 'waiting') {
      j.state = 'canceled'
      j.abort.abort()
      j.answer?.(null)
      // Only this job's processes: what was opened outside the queue (the scan, the update check) goes on.
      if (exec.killGroup) exec.killGroup(j.id)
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

  /** Denies whatever waits for approval (nobody is watching). */
  function denyApprovals() {
    for (const j of jobs) {
      if (j.state !== 'waiting' || !j.answer) continue
      log(j, '! Nenhuma janela aberta para aprovar: negado. / No window open to approve: denied.')
      j.answer(null)
    }
  }

  function clearFinished() {
    for (let i = jobs.length - 1; i >= 0; i--) if (!LIVE.includes(jobs[i]!.state)) jobs.splice(i, 1)
  }

  /** Runs a change that is not a job: the ones asked for meanwhile wait in the queue, and `busy` says yes. */
  async function hold<T>(fn: () => Promise<T>): Promise<T> {
    held++
    try {
      return await fn()
    } finally {
      held--
      setImmediate(pump)
    }
  }

  return { add, cancel, answer, hold, list: () => jobs.map(pub), busy: () => !!running || held > 0, clearFinished, denyApprovals }
}
