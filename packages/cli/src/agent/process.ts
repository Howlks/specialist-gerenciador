// The running agent: knowing whether it is up, starting it in the background, stopping it and sending requests.
import { spawn } from 'node:child_process'
import { fromLegacy, legacyPath } from '@specialist-agent/manager/agent/legacy-api'
import { lockOwner, readState } from '@specialist-agent/manager/agent/state'
import { DEFAULT_PORT } from '@specialist-agent/manager/agent/server'
import { ROUTES } from '@specialist-agent/manager/shared/routes'

export interface Health {
  app: string
  version: string
  pid: number
  /** The agent is older than the English API paths (3.2.0): it answered only on the old health path. */
  legacy?: boolean
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The health JSON of the agent (with the English keys), or null for any other answer. */
async function agentHealth(r: Response): Promise<Health | null> {
  if (!r.ok) return null
  try {
    const j = fromLegacy(await r.json()) as Partial<Health> | null
    return j?.app === 'specialist-agent' ? { app: j.app, version: String(j.version), pid: Number(j.pid) } : null
  } catch {
    return null
  }
}

/**
 * Asks the local address whether it is the agent. Another program on the port does not count. A 3.2.0 agent does not know
 * the English path (it answers it with its window page or a 404): only then the old path is asked, and the answer says `legacy`.
 */
export async function health(port: number, f: typeof fetch = fetch): Promise<Health | null> {
  const ask = (path: string) => f(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(1500) })
  try {
    const now = await agentHealth(await ask(ROUTES.health))
    if (now) return now
    const old = await agentHealth(await ask(legacyPath(ROUTES.health)!))
    return old && { ...old, legacy: true }
  } catch {
    return null
  }
}

/** This user's agent: the process the state file names (pid) and that answers on the port written in it. */
export interface StateAgent {
  porta: number
  token: string
  pid: number
  health: Health
}

/**
 * Finds the user's own agent. It only counts if whoever answers on the port has the same pid as the state: another program
 * on the port (or another user's agent) does not count, and never gets the secret code.
 */
export async function agentFromState(stateFile: string, f: typeof fetch = fetch): Promise<StateAgent | null> {
  const state = readState(stateFile)
  if (!state || typeof state.pid !== 'number') return null
  const porta = state.porta || DEFAULT_PORT
  const s = await health(porta, f)
  return s && s.pid === state.pid ? { porta, token: state.token, pid: state.pid, health: s } : null
}

/**
 * Like `agentFromState`, with patience for a busy agent. Right after starting, the first read of the computer
 * can hold the agent longer than the health check limit, and it looked stopped: `agent status` said "desligado" and
 * `agent uninstall` refused because it found an agent the state does not name. If the lock belongs to a live process and the state
 * names that same process, asks again for up to `ms`. The secret code still goes only to whoever answers with the
 * state's pid.
 */
export async function agentFromStatePatiently(stateFile: string, ms = 10000, f: typeof fetch = fetch): Promise<StateAgent | null> {
  const now = await agentFromState(stateFile, f)
  if (now) return now
  const state = readState(stateFile)
  const owner = lockOwner(stateFile)
  if (!state || owner === null || owner !== state.pid) return null
  return waitForAgent(stateFile, ms, f)
}

/**
 * When the state does not find the agent, there may still be one of the user's own that cannot be stopped through it:
 * the agent lock has a live process, or agente.json is unreadable and an agent answers on the default port.
 * Returns the reason (to refuse stop and remove, otherwise the agent is orphaned), or null if there is no doubt.
 */
export async function agentWithoutState(stateFile: string, f: typeof fetch = fetch): Promise<string | null> {
  const owner = lockOwner(stateFile)
  if (owner !== null) return `há um agente deste usuário rodando (pid ${owner}) que o arquivo de estado não nomeia`
  if (readState(stateFile)) return null
  const s = await health(DEFAULT_PORT, f)
  return s ? `o arquivo de estado está ilegível e um agente responde na porta ${DEFAULT_PORT} (pid ${s.pid}); não sei se é o seu` : null
}

/** Waits for the state's agent to answer (the port may change when the default one is taken: the state is read again on each loop). */
export async function waitForAgent(stateFile: string, ms = 15000, f: typeof fetch = fetch): Promise<StateAgent | null> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const a = await agentFromState(stateFile, f)
    if (a) return a
    await wait(250)
  }
  return null
}

/** Starts the agent without a terminal window and without holding the terminal. */
export function startInBackground(entry: string, env: NodeJS.ProcessEnv = process.env, cwd?: string) {
  const p = spawn(process.execPath, [entry, 'agent', 'start'], { detached: true, stdio: 'ignore', windowsHide: true, env, cwd })
  p.on('error', () => undefined)
  p.unref()
}

export interface AgentReply {
  status: number
  ok: boolean
  /** The JSON reply, with the English keys and error codes whatever the agent's version; null when it was not JSON. */
  json: Record<string, unknown> | null
  /** The agent answered on the old path: it is older than the English paths (3.2.0). */
  legacy: boolean
}

/**
 * POST with the session code (the terminal and the MCP connector read the agent file, which only the user can read). An agent
 * older than the English paths answers them with 404: the same request then goes to the old path.
 */
export async function postAgent(port: number, token: string, route: string, body: unknown, { f = fetch, ms = 5000 }: { f?: typeof fetch; ms?: number } = {}): Promise<AgentReply> {
  const send = (path: string) =>
    f(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ms),
    })
  let r = await send(route)
  const old = legacyPath(route)
  const legacy = r.status === 404 && old !== null
  if (legacy) {
    await r.body?.cancel().catch(() => undefined)
    r = await send(old)
  }
  const json = (await r.json().then(fromLegacy, () => null)) as Record<string, unknown> | null
  return { status: r.status, ok: r.ok, json: json && typeof json === 'object' ? json : null, legacy }
}

/** Request with the session code, only to the state's agent. */
export async function callAgent(a: Pick<StateAgent, 'porta' | 'token' | 'pid'>, route: string, body: unknown, f: typeof fetch = fetch) {
  // The secret code only goes to whoever has the state's pid.
  const s = await health(a.porta, f)
  if (!s || s.pid !== a.pid) throw new Error('a porta não é do agente deste usuário')
  return (await postAgent(a.porta, a.token, route, body, { f })).ok
}

export async function shutDown(a: Pick<StateAgent, 'porta' | 'token' | 'pid'>, f: typeof fetch = fetch): Promise<boolean> {
  // Is it still the same process answering? Another one on the port is not the agent, and stopping it is not our job.
  const same = async () => (await health(a.porta, f))?.pid === a.pid
  try {
    await callAgent(a, ROUTES.shutdown, {}, f)
  } catch {
    return !(await same())
  }
  for (let i = 0; i < 40; i++) {
    if (!(await same())) return true
    await wait(250)
  }
  return false
}
