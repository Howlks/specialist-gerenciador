// Fila de tarefas: uma por vez, com passos, log ao vivo, cancelar e pedir aprovação.
import { existsSync, mkdirSync } from 'node:fs'

const MAX_LOG = 3000
let seq = 0

// Tira códigos de cor e de cursor do terminal (ficam ilegíveis na janela).
export const stripAnsi = (s) => s.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '').replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b[@-_]/g, '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')

export function createJobs({ exec, emit = () => {}, onDone = () => {}, openUrl = () => {} }) {
  const jobs = []
  let running = null
  let flushTimer = null

  const pub = (j) => ({
    id: j.id, kind: j.kind, title: j.title, targets: j.targets, state: j.state, createdAt: j.createdAt, startedAt: j.startedAt, endedAt: j.endedAt,
    steps: j.steps.map(({ run, ...s }) => s), log: j.log.slice(-400), approval: j.approval || null, results: j.results,
  })
  const send = (j) => emit(pub(j))
  // Junta várias linhas de log antes de mandar para a janela.
  const sendSoon = (j) => {
    if (flushTimer) return
    flushTimer = setTimeout(() => {
      flushTimer = null
      send(j)
    }, 120)
  }

  function log(j, text) {
    for (const line of stripAnsi(String(text)).replace(/\r(?!\n)/g, '\n').split('\n')) {
      if (!line.trim()) continue
      j.log.push(line.slice(0, 2000))
    }
    if (j.log.length > MAX_LOG) j.log.splice(0, j.log.length - MAX_LOG)
    sendSoon(j)
  }

  async function runStep(j, s) {
    const out = (chunk) => log(j, chunk)
    if (s.k === 'header') return true
    if (s.k === 'mkdir') {
      mkdirSync(s.path, { recursive: true })
      return true
    }
    if (s.k === 'note' || s.k === 'copy') return 'manual'
    // Página para baixar ou terminar: vira passo da pessoa, com o botão "Abrir página" na fila.
    // Nada abre o navegador sozinho; só os ajustes do sistema (auto) abrem direto, como em remover um programa.
    if (s.k === 'open') {
      if (s.auto) openUrl(s.url)
      return 'manual'
    }
    if (s.unlessExists && existsSync(s.unlessExists)) {
      s.skipped = true
      return true
    }
    if (s.cwd && !existsSync(s.cwd)) mkdirSync(s.cwd, { recursive: true })
    if (s.k === 'fn') {
      const r = await s.run(out, j)
      if (r?.approval) return r
      return r?.ok ? true : s.lenient ? true : false
    }
    log(j, '$ ' + (s.k === 'shell' ? s.cmd : [s.file, ...s.args].join(' ')))
    const r = s.k === 'shell' ? await exec.shell(s.cmd, { cwd: s.cwd, onData: out }) : await exec.tool(s.file, s.args, { cwd: s.cwd, onData: out })
    if (r.missing) log(j, `! ${s.file || 'shell'}: not found`)
    if (s.refreshPath && exec.refreshPath) await exec.refreshPath().catch(() => {})
    return r.code === 0 || !!s.lenient
  }

  async function runJob(j) {
    j.state = 'running'
    j.startedAt = new Date().toISOString()
    send(j)
    let item = null
    for (const s of j.steps) {
      if (j.state === 'canceled') break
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
      let r
      try {
        r = await runStep(j, s)
        while (r && r.approval) {
          j.state = 'waiting'
          j.approval = r.approval
          send(j)
          const answer = await new Promise((res) => (j.answer = res))
          j.approval = null
          j.state = 'running'
          if (!answer) {
            r = false
            break
          }
          r = await s.run((c) => log(j, c), j, answer)
        }
      } catch (e) {
        log(j, '! ' + (e.message || e))
        r = false
      }
      if (j.state === 'canceled') {
        s.state = 'canceled'
        break
      }
      s.state = r === 'manual' ? 'manual' : r ? (s.skipped ? 'skipped' : 'ok') : 'error'
      if (item && s.state === 'manual' && j.results[item] === 'ok') j.results[item] = 'manual'
      if (item && s.state === 'error') j.results[item] = 'error'
      if (!item && s.state === 'error' && !s.lenient) break
      send(j)
    }
    if (j.state !== 'canceled') {
      const vals = Object.values(j.results)
      const anyErr = j.steps.some((s) => s.state === 'error') || vals.includes('error')
      j.state = anyErr ? 'error' : vals.includes('manual') || j.steps.some((s) => s.state === 'manual') ? 'manual' : 'done'
    }
    j.endedAt = new Date().toISOString()
    send(j)
    try {
      await onDone(j)
    } catch {}
  }

  async function pump() {
    if (running) return
    const next = jobs.find((j) => j.state === 'queued')
    if (!next) return
    running = next
    try {
      await runJob(next)
    } finally {
      running = null
      setImmediate(pump)
    }
  }

  // steps: [{k, label, ...}]. targets: ids ou chaves envolvidas (para a janela mostrar).
  function add({ kind, title, steps, targets = [], meta = {} }) {
    const j = { id: `j${Date.now().toString(36)}${(++seq).toString(36)}`, kind, title, targets, meta, steps: steps.map((s) => ({ ...s, state: 'queued' })), state: 'queued', log: [], results: {}, createdAt: new Date().toISOString() }
    jobs.unshift(j)
    if (jobs.length > 60) jobs.splice(60)
    send(j)
    setImmediate(pump)
    return pub(j)
  }

  function cancel(id) {
    const j = jobs.find((x) => x.id === id)
    if (!j) return false
    if (j.state === 'queued') {
      j.state = 'canceled'
      send(j)
      return true
    }
    if (j.state === 'running' || j.state === 'waiting') {
      j.state = 'canceled'
      if (j.answer) j.answer(null)
      exec.killAll()
      send(j)
      return true
    }
    return false
  }

  function answer(id, value) {
    const j = jobs.find((x) => x.id === id)
    if (!j || !j.answer) return false
    const fn = j.answer
    j.answer = null
    fn(value)
    return true
  }

  function clearFinished() {
    for (let i = jobs.length - 1; i >= 0; i--) if (!['queued', 'running', 'waiting'].includes(jobs[i].state)) jobs.splice(i, 1)
  }

  return { add, cancel, answer, list: () => jobs.map(pub), busy: () => !!running, clearFinished }
}
