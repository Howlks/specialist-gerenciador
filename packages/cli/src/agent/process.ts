// The running agent: knowing whether it is up, starting it in the background, stopping it and sending requests.
import { spawn } from 'node:child_process'
import { donoDaTrava, lerEstado } from '@specialist-agent/gerenciador/agente/estado'
import { PORTA_PADRAO } from '@specialist-agent/gerenciador/agente/servidor'

export interface Health {
  app: string
  versao: string
  pid: number
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Asks the local address whether it is the agent. Another program on the port does not count. */
export async function health(port: number, f: typeof fetch = fetch): Promise<Health | null> {
  try {
    const r = await f(`http://127.0.0.1:${port}/saude`, { signal: AbortSignal.timeout(1500) })
    if (!r.ok) return null
    const j = (await r.json()) as Health
    return j?.app === 'specialist-agent' ? j : null
  } catch {
    return null
  }
}

/** This user's agent: the process the state file names (pid) and that answers on the port written in it. */
export interface StateAgent {
  porta: number
  token: string
  pid: number
  saude: Health
}

/**
 * Finds the user's own agent. It only counts if whoever answers on the port has the same pid as the state: another program
 * on the port (or another user's agent) does not count, and never gets the secret code.
 */
export async function agentFromState(stateFile: string, f: typeof fetch = fetch): Promise<StateAgent | null> {
  const state = lerEstado(stateFile)
  if (!state || typeof state.pid !== 'number') return null
  const porta = state.porta || PORTA_PADRAO
  const s = await health(porta, f)
  return s && s.pid === state.pid ? { porta, token: state.token, pid: state.pid, saude: s } : null
}

/**
 * Like `agentFromState`, with patience for a busy agent. Right after starting, the first read of the computer
 * can hold the agent longer than the /saude limit, and it looked stopped: `agente status` said "desligado" and
 * `agente remover` refused because it found an agent the state does not name. If the lock belongs to a live process and the state
 * names that same process, asks again for up to `ms`. The secret code still goes only to whoever answers with the
 * state's pid.
 */
export async function agentFromStatePatiently(stateFile: string, ms = 10000, f: typeof fetch = fetch): Promise<StateAgent | null> {
  const now = await agentFromState(stateFile, f)
  if (now) return now
  const state = lerEstado(stateFile)
  const owner = donoDaTrava(stateFile)
  if (!state || owner === null || owner !== state.pid) return null
  return waitForAgent(stateFile, ms, f)
}

/**
 * When the state does not find the agent, there may still be one of the user's own that cannot be stopped through it:
 * the agent lock has a live process, or agente.json is unreadable and an agent answers on the default port.
 * Returns the reason (to refuse stop and remove, otherwise the agent is orphaned), or null if there is no doubt.
 */
export async function agentWithoutState(stateFile: string, f: typeof fetch = fetch): Promise<string | null> {
  const owner = donoDaTrava(stateFile)
  if (owner !== null) return `há um agente deste usuário rodando (pid ${owner}) que o arquivo de estado não nomeia`
  if (lerEstado(stateFile)) return null
  const s = await health(PORTA_PADRAO, f)
  return s ? `o arquivo de estado está ilegível e um agente responde na porta ${PORTA_PADRAO} (pid ${s.pid}); não sei se é o seu` : null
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
  const p = spawn(process.execPath, [entry, 'agente', 'iniciar'], { detached: true, stdio: 'ignore', windowsHide: true, env, cwd })
  p.on('error', () => undefined)
  p.unref()
}

/** Request with the session code (the terminal and the MCP connector read the agent file, which only the user can read). */
export async function callAgent(a: Pick<StateAgent, 'porta' | 'token' | 'pid'>, filePath: string, body: unknown, f: typeof fetch = fetch) {
  // The secret code only goes to whoever has the state's pid.
  const s = await health(a.porta, f)
  if (!s || s.pid !== a.pid) throw new Error('a porta não é do agente deste usuário')
  const r = await f(`http://127.0.0.1:${a.porta}${filePath}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${a.token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  })
  return r.ok
}

export async function shutDown(a: Pick<StateAgent, 'porta' | 'token' | 'pid'>, f: typeof fetch = fetch): Promise<boolean> {
  // Is it still the same process answering? Another one on the port is not the agent, and stopping it is not our job.
  const same = async () => (await health(a.porta, f))?.pid === a.pid
  try {
    await callAgent(a, '/api/desligar', {}, f)
  } catch {
    return !(await same())
  }
  for (let i = 0; i < 40; i++) {
    if (!(await same())) return true
    await wait(250)
  }
  return false
}
