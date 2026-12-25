// Calls to the local agent with the session code: only the user can read the agent's file.
import { ROUTES } from '@specialist-agent/manager/shared/routes'
import { say as tx } from '../lang.ts'

export type CallRpc = (method: string, args: unknown[]) => Promise<unknown>

const noAnswer = () => tx('o agente não respondeu em 30 s', 'the agent did not answer in 30 s')

/** The error is from the call deadline (AbortSignal.timeout), in the connection or in reading the response. */
const timedOut = (err: unknown) => {
  const name = (err as Error | null)?.name
  return name === 'TimeoutError' || name === 'AbortError'
}

/**
 * Read call to the agent API with the session code (only the user can read the agent file).
 * Timeout, network, a response that is not JSON and an error response become an error with the sentence for the user.
 */
export function agentRpc(port: number, token: string, f: typeof fetch = fetch): CallRpc {
  return async (method, args) => {
    let r: Response
    try {
      r = await f(`http://127.0.0.1:${port}${ROUTES.call}${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(30000),
      })
    } catch (err) {
      throw new Error(timedOut(err) ? noAnswer() : tx('não consegui falar com o agente', 'could not talk to the agent'))
    }
    let j: { ok?: boolean; value?: unknown; error?: string } | null
    try {
      j = (await r.json()) as typeof j
    } catch (err) {
      // The 30 s deadline also covers reading the response: the agent may send the 200 and hang before the data.
      throw new Error(timedOut(err) ? noAnswer() : tx(`o agente respondeu ${r.status} sem dados que eu entenda`, `the agent answered ${r.status} with data that could not be read`))
    }
    if (!r.ok || !j?.ok) throw new Error(j?.error || tx(`o agente respondeu ${r.status}`, `the agent answered ${r.status}`))
    return j.value
  }
}
