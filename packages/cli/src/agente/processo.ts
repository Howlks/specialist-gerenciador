// The running agent: knowing whether it is up, starting it in the background, stopping it and sending requests.
import { spawn } from 'node:child_process'
import { donoDaTrava, lerEstado } from '@specialist-agent/gerenciador/agente/estado'
import { PORTA_PADRAO } from '@specialist-agent/gerenciador/agente/servidor'

export interface Saude {
  app: string
  versao: string
  pid: number
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Asks the local address whether it is the agent. Another program on the port does not count. */
export async function saude(porta: number, f: typeof fetch = fetch): Promise<Saude | null> {
  try {
    const r = await f(`http://127.0.0.1:${porta}/saude`, { signal: AbortSignal.timeout(1500) })
    if (!r.ok) return null
    const j = (await r.json()) as Saude
    return j?.app === 'specialist-agent' ? j : null
  } catch {
    return null
  }
}

/** This user's agent: the process the state file names (pid) and that answers on the port written in it. */
export interface AgenteDoEstado {
  porta: number
  token: string
  pid: number
  saude: Saude
}

/**
 * Finds the user's own agent. It only counts if whoever answers on the port has the same pid as the state: another program
 * on the port (or another user's agent) does not count, and never gets the secret code.
 */
export async function agenteDoEstado(estadoArquivo: string, f: typeof fetch = fetch): Promise<AgenteDoEstado | null> {
  const est = lerEstado(estadoArquivo)
  if (!est || typeof est.pid !== 'number') return null
  const porta = est.porta || PORTA_PADRAO
  const s = await saude(porta, f)
  return s && s.pid === est.pid ? { porta, token: est.token, pid: est.pid, saude: s } : null
}

/**
 * Like `agenteDoEstado`, with patience for a busy agent. Right after starting, the first read of the computer
 * can hold the agent longer than the /saude limit, and it looked stopped: `agente status` said "desligado" and
 * `agente remover` refused because it found an agent the state does not name. If the lock belongs to a live process and the state
 * names that same process, asks again for up to `ms`. The secret code still goes only to whoever answers with the
 * state's pid.
 */
export async function agenteDoEstadoComPaciencia(estadoArquivo: string, ms = 10000, f: typeof fetch = fetch): Promise<AgenteDoEstado | null> {
  const agora = await agenteDoEstado(estadoArquivo, f)
  if (agora) return agora
  const est = lerEstado(estadoArquivo)
  const dono = donoDaTrava(estadoArquivo)
  if (!est || dono === null || dono !== est.pid) return null
  return esperarAgente(estadoArquivo, ms, f)
}

/**
 * When the state does not find the agent, there may still be one of the user's own that cannot be stopped through it:
 * the agent lock has a live process, or agente.json is unreadable and an agent answers on the default port.
 * Returns the reason (to refuse stop and remove, otherwise the agent is orphaned), or null if there is no doubt.
 */
export async function agenteSemEstado(estadoArquivo: string, f: typeof fetch = fetch): Promise<string | null> {
  const dono = donoDaTrava(estadoArquivo)
  if (dono !== null) return `há um agente deste usuário rodando (pid ${dono}) que o arquivo de estado não nomeia`
  if (lerEstado(estadoArquivo)) return null
  const s = await saude(PORTA_PADRAO, f)
  return s ? `o arquivo de estado está ilegível e um agente responde na porta ${PORTA_PADRAO} (pid ${s.pid}); não sei se é o seu` : null
}

/** Waits for the state's agent to answer (the port may change when the default one is taken: the state is read again on each loop). */
export async function esperarAgente(estadoArquivo: string, ms = 15000, f: typeof fetch = fetch): Promise<AgenteDoEstado | null> {
  const fim = Date.now() + ms
  while (Date.now() < fim) {
    const a = await agenteDoEstado(estadoArquivo, f)
    if (a) return a
    await esperar(250)
  }
  return null
}

/** Starts the agent without a terminal window and without holding the terminal. */
export function ligarEmSegundoPlano(entrada: string, env: NodeJS.ProcessEnv = process.env, cwd?: string) {
  const p = spawn(process.execPath, [entrada, 'agente', 'iniciar'], { detached: true, stdio: 'ignore', windowsHide: true, env, cwd })
  p.on('error', () => undefined)
  p.unref()
}

/** Request with the session code (the terminal and the MCP connector read the agent file, which only the user can read). */
export async function chamarAgente(a: Pick<AgenteDoEstado, 'porta' | 'token' | 'pid'>, caminho: string, corpo: unknown, f: typeof fetch = fetch) {
  // The secret code only goes to whoever has the state's pid.
  const s = await saude(a.porta, f)
  if (!s || s.pid !== a.pid) throw new Error('a porta não é do agente deste usuário')
  const r = await f(`http://127.0.0.1:${a.porta}${caminho}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${a.token}` },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(5000),
  })
  return r.ok
}

export async function desligar(a: Pick<AgenteDoEstado, 'porta' | 'token' | 'pid'>, f: typeof fetch = fetch): Promise<boolean> {
  // Is it still the same process answering? Another one on the port is not the agent, and stopping it is not our job.
  const mesmo = async () => (await saude(a.porta, f))?.pid === a.pid
  try {
    await chamarAgente(a, '/api/desligar', {}, f)
  } catch {
    return !(await mesmo())
  }
  for (let i = 0; i < 40; i++) {
    if (!(await mesmo())) return true
    await esperar(250)
  }
  return false
}
