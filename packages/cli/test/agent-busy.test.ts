// The busy agent: right after starting it may be slow to answer /health, and it must not look stopped.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { agentFromStatePatiently, shutDown } from '../src/agent/process.ts'
import { tempFolder } from './temp-folder.ts'

const TOKEN = 'x'.repeat(40)

/** State and lock in a temporary folder. The lock belongs to the given pid; the state names `statePid`. */
function fakeHome(lockPid: number | null, statePid = process.pid) {
  const folder = tempFolder('sa-cli-ocupado-')
  mkdirSync(folder, { recursive: true })
  const state = join(folder, 'agente.json')
  writeFileSync(state, JSON.stringify({ porta: 47999, pid: statePid, token: TOKEN, versao: '3.2.0' }))
  if (lockPid !== null) writeFileSync(state + '.lock', String(lockPid))
  return state
}

/** Fake fetch: the first `failures` requests time out, the following ones answer with the given pid. */
function busyFetch(failures: number, pid = process.pid) {
  let n = 0
  const f = (async () => {
    n++
    if (n <= failures) throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
    return new Response(JSON.stringify({ app: 'specialist-agent', version: '3.3.0', pid }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  return { f, chamadas: () => n }
}

describe('busy agent', () => {
  it('the agent that is slow to answer, with the lock and the state on the same live process, is found', async () => {
    const state = fakeHome(process.pid)
    const { f, chamadas } = busyFetch(3)
    const a = await agentFromStatePatiently(state, 5000, f)
    expect(a).toMatchObject({ port: 47999, token: TOKEN, pid: process.pid })
    expect(chamadas()).toBe(4)
  })

  it('whoever answers with another pid is never found, not even with patience', async () => {
    const state = fakeHome(process.pid)
    const { f } = busyFetch(0, process.pid + 1)
    expect(await agentFromStatePatiently(state, 600, f)).toBeNull()
  })

  it('without a lock, or with another process\'s lock, it does not wait: the agent is stopped', async () => {
    for (const state of [fakeHome(null), fakeHome(process.pid, process.pid + 1)]) {
      const { f, chamadas } = busyFetch(100)
      const t0 = Date.now()
      expect(await agentFromStatePatiently(state, 5000, f)).toBeNull()
      expect(chamadas()).toBe(1)
      expect(Date.now() - t0).toBeLessThan(1000)
    }
  })
})

/** What a request to the fake agent gets: its answer, no answer in time, or the port closed. */
type Reply = 'ok' | 'timeout' | 'closed'

/** Fake agent behind fetch: each request to /health or /api/shutdown gets the next reply of its list (the last one repeats). */
function scriptedAgent(health: Reply[], shutdown: Reply[]) {
  const asked: string[] = []
  const counts = { health: 0, shutdown: 0 }
  const f = (async (url: string | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname
    asked.push(`${init?.method || 'GET'} ${path}`)
    const kind = path === '/health' ? 'health' : 'shutdown'
    const list = kind === 'health' ? health : shutdown
    const r = list[Math.min(counts[kind]++, list.length - 1)]
    if (r === 'timeout') throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
    if (r === 'closed') throw new TypeError('fetch failed')
    const body = kind === 'health' ? { app: 'specialist-agent', version: '3.3.0', pid: process.pid } : { ok: true }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  return { f, asked }
}

const target = { port: 47999, token: TOKEN, pid: process.pid }
const GET = 'GET /health'
const POST = 'POST /api/shutdown'

// The Windows CI flake: one /health past its limit, or the port closing, was taken for "stopped" and the removal deleted the
// folder of an agent that was still running (or whose Node was still locked). Only the end of the process counts (R28).
describe('stopping waits for the process to end', () => {
  it('a busy agent is not taken as stopped: the request goes again when it answers, and only the end of the process counts', async () => {
    const { f, asked } = scriptedAgent(['timeout', 'timeout', 'ok', 'ok', 'closed'], ['timeout', 'ok'])
    let rounds = 0
    // The process lives for 6 rounds: through the timeouts, the lost request and the port already closed.
    expect(await shutDown(target, f, { alive: () => ++rounds < 7, pause: async () => undefined })).toBe(true)
    expect(rounds).toBe(7)
    // The secret code only went right after the port answered with the state's pid.
    expect(asked).toEqual([GET, GET, GET, POST, GET, POST, GET, GET])
  })

  it('the port closed but the process did not end within the limit: not stopped', async () => {
    const { f, asked } = scriptedAgent(['ok', 'closed'], ['ok'])
    const t0 = Date.now()
    expect(await shutDown(target, f, { alive: () => true, ms: 300, pause: (ms) => new Promise((r) => setTimeout(r, ms / 25)) })).toBe(false)
    expect(Date.now() - t0).toBeGreaterThanOrEqual(300)
    expect(asked.filter((a) => a === POST)).toHaveLength(1)
  })

  it('an agent that answered the request and keeps answering is not stopping, and the request is not sent twice', async () => {
    const { f, asked } = scriptedAgent(['ok'], ['ok'])
    const t0 = Date.now()
    expect(await shutDown(target, f, { alive: () => true, answeringMs: 100, ms: 20000, pause: (ms) => new Promise((r) => setTimeout(r, ms / 25)) })).toBe(false)
    expect(Date.now() - t0).toBeLessThan(5000)
    expect(asked.filter((a) => a === POST)).toHaveLength(1)
  })

  it('with the process already gone, nothing is sent', async () => {
    const { f, asked } = scriptedAgent(['ok'], ['ok'])
    expect(await shutDown(target, f, { alive: () => false })).toBe(true)
    expect(asked).toEqual([])
  })
})
