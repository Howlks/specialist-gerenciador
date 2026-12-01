// The busy agent: right after starting it may be slow to answer /saude, and it must not look stopped.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { agentFromStatePatiently } from '../src/agent/process.ts'

const TOKEN = 'x'.repeat(40)

/** State and lock in a temporary folder. The lock belongs to the given pid; the state names `statePid`. */
function fakeHome(lockPid: number | null, statePid = process.pid) {
  const folder = mkdtempSync(join(tmpdir(), 'sa-cli-ocupado-'))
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
    return new Response(JSON.stringify({ app: 'specialist-agent', versao: '3.2.0', pid }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as typeof fetch
  return { f, chamadas: () => n }
}

describe('busy agent', () => {
  it('the agent that is slow to answer, with the lock and the state on the same live process, is found', async () => {
    const state = fakeHome(process.pid)
    const { f, chamadas } = busyFetch(3)
    const a = await agentFromStatePatiently(state, 5000, f)
    expect(a).toMatchObject({ porta: 47999, token: TOKEN, pid: process.pid })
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
