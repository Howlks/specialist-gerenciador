// specialist-agent rollback <id or key>: rolls an item back to the version saved before the last update.
// The terminal shows which version it goes to, from when and the plan code, and opens the manager at the confirmation:
// like every change, it only runs after the user clicks in the window.
import type { BootData, Entry, PreviousInfo } from '@specialist-agent/manager/shared/types'
import { fromLegacy, legacyPath } from '@specialist-agent/manager/agent/legacy-api'
import { isRollbackKey } from '@specialist-agent/manager/shared/rollback-key'
import { ROUTES } from '@specialist-agent/manager/shared/routes'
import { currentOS } from '@specialist-agent/core/hardware'
import { windowParameter } from '@specialist-agent/core/window-parameters'
import { type Flags, UsageError } from '../args.ts'
import { agentPaths } from '../agent/paths.ts'
import { agentFromState } from '../agent/process.ts'
import { CLI, c, fail, say } from '../ui.ts'
import { openAt } from './open.ts'

type CallRpc = (method: string, args: unknown[]) => Promise<unknown>

const NO_ANSWER = 'o agente não respondeu em 30 s'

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
    const send = (path: string) =>
      f(`http://127.0.0.1:${port}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(30000),
      })
    let r: Response
    try {
      r = await send(ROUTES.call + method)
      // An agent older than the English paths (3.2.0) answers 404: the same call goes to its old path.
      if (r.status === 404) {
        await r.body?.cancel().catch(() => undefined)
        r = await send(legacyPath(ROUTES.call + method)!)
      }
    } catch (err) {
      throw new Error(timedOut(err) ? NO_ANSWER : 'não consegui falar com o agente')
    }
    let j: { ok?: boolean; value?: unknown; error?: string } | null
    try {
      j = fromLegacy(await r.json()) as typeof j
    } catch (err) {
      // The 30 s deadline also covers reading the response: the agent may send the 200 and hang before the data.
      throw new Error(timedOut(err) ? NO_ANSWER : `o agente respondeu ${r.status} sem dados que eu entenda`)
    }
    if (!r.ok || !j?.ok) throw new Error(j?.error || `o agente respondeu ${r.status}`)
    return j.value
  }
}

/** Finds what to roll back: by the exact key or by the catalog id (the first of its entries that has a saved version). */
export function findRollback(boot: Pick<BootData, 'state'>, target: string): { entry: Entry; prev: PreviousInfo } | null {
  const prev = boot.state.previous || {}
  const entries = boot.state.entries
  const byKey = entries.find((e) => e.key === target && prev[e.key])
  const e = byKey || entries.find((x) => x.itemId === target.toLowerCase() && prev[x.key])
  return e ? { entry: e, prev: prev[e.key]! } : null
}

export interface Rollback {
  alvo: string
  chamar: CallRpc
  /** Opens the manager at the given path (the confirmation). */
  abrir: (goTo: string) => Promise<number>
  dizer: (l?: string) => void
  /** Error message (in the terminal, in red on stderr); without it, goes to dizer. */
  falhar?: (l: string) => void
}

export async function rollback(o: Rollback): Promise<number> {
  let boot: BootData
  try {
    boot = (await o.chamar('boot', [])) as BootData
  } catch (err) {
    const fail = o.falhar || o.dizer
    fail(`  Não consegui ler o estado do agente: ${err instanceof Error ? err.message : String(err)}. Veja se ele está no ar: ${CLI} agent status`)
    return 1
  }
  const finding = findRollback(boot, o.alvo)
  if (!finding) {
    o.dizer(`  Não há versão anterior guardada para "${o.alvo}". Ela é guardada a cada atualização feita pelo gerenciador.`)
    return 1
  }
  const { entry: e, prev } = finding
  // The window reads the rollback parameter with the same check: a key it would ignore does not open the window to say "confirme lá".
  if (!isRollbackKey(e.key)) {
    const fail = o.falhar || o.dizer
    // JSON quotes and escapes the key: a control character never reaches the terminal as is.
    fail(`  A chave ${JSON.stringify(e.key)} tem caracteres que a janela não aceita. Volte a versão pelo gerenciador.`)
    return 1
  }
  const to = prev.version || prev.commit?.slice(0, 7) || '?'
  const now = e.version || e.commit?.slice(0, 7) || '?'
  o.dizer(`  ${c.bold(e.name)}: ${now} → ${to} (guardada em ${prev.at.slice(0, 10)})`)
  if (prev.code) o.dizer(c.dim(`  Código do plano: ${prev.code}`))
  if (prev.how === 'pagina') o.dizer(c.yellow('  Este tipo não volta sozinho: o gerenciador abre a página da versão para você baixar.'))
  // The sentence only comes out after the window opened: if it does not open, openAt already explained why.
  const isOpen = await o.abrir(`/?${windowParameter('rollback')}=${encodeURIComponent(e.key)}`)
  if (isOpen === 0) o.dizer('  Confirme a volta no gerenciador.')
  return isOpen
}

export async function cmdRollback(rest: string[], flags: Flags): Promise<number> {
  if (rest.length !== 1) throw new UsageError(`Diga o que voltar: ${CLI} rollback <id do catálogo ou chave>`)
  const paths = agentPaths(currentOS(process.platform))
  const ag = await agentFromState(paths.estado)
  if (!ag) {
    fail(`  O agente está desligado. Ligue com: ${CLI} agent start`)
    return 1
  }
  say()
  return rollback({ alvo: rest[0]!, chamar: agentRpc(ag.porta, ag.token), abrir: (goTo) => openAt(goTo, flags), dizer: say, falhar: fail })
}
