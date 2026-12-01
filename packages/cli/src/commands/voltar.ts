// specialist-agent voltar <id or key>: rolls an item back to the version saved before the last update.
// The terminal shows which version it goes to, from when and the plan code, and opens the manager at the confirmation:
// like every change, it only runs after the user clicks in the window.
import type { BootData, Entry, PreviousInfo } from '@specialist-agent/gerenciador/shared/types'
import { currentOS } from '@specialist-agent/core/hardware'
import { type Flags, UsageError } from '../args.ts'
import { caminhos } from '../agente/caminhos.ts'
import { agenteDoEstado } from '../agente/processo.ts'
import { CLI, c, fail, say } from '../ui.ts'
import { abrirEm } from './abrir.ts'

type ChamarRpc = (metodo: string, args: unknown[]) => Promise<unknown>

const SEM_RESPOSTA = 'o agente não respondeu em 30 s'

/** The error is from the call deadline (AbortSignal.timeout), in the connection or in reading the response. */
const esgotou = (err: unknown) => {
  const nome = (err as Error | null)?.name
  return nome === 'TimeoutError' || nome === 'AbortError'
}

/**
 * Read call to the agent API with the session code (only the user can read the agent file).
 * Timeout, network, a response that is not JSON and an error response become an error with the sentence for the user.
 */
export function rpcDoAgente(porta: number, token: string, f: typeof fetch = fetch): ChamarRpc {
  return async (metodo, args) => {
    let r: Response
    try {
      r = await f(`http://127.0.0.1:${porta}/api/chamar/${metodo}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(30000),
      })
    } catch (err) {
      throw new Error(esgotou(err) ? SEM_RESPOSTA : 'não consegui falar com o agente')
    }
    let j: { ok?: boolean; valor?: unknown; erro?: string } | null
    try {
      j = (await r.json()) as typeof j
    } catch (err) {
      // The 30 s deadline also covers reading the response: the agent may send the 200 and hang before the data.
      throw new Error(esgotou(err) ? SEM_RESPOSTA : `o agente respondeu ${r.status} sem dados que eu entenda`)
    }
    if (!r.ok || !j?.ok) throw new Error(j?.erro || `o agente respondeu ${r.status}`)
    return j.valor
  }
}

/** Finds what to roll back: by the exact key or by the catalog id (the first of its entries that has a saved version). */
export function acharVolta(boot: Pick<BootData, 'state'>, alvo: string): { entry: Entry; prev: PreviousInfo } | null {
  const prev = boot.state.previous || {}
  const entries = boot.state.entries
  const porChave = entries.find((e) => e.key === alvo && prev[e.key])
  const e = porChave || entries.find((x) => x.itemId === alvo.toLowerCase() && prev[x.key])
  return e ? { entry: e, prev: prev[e.key]! } : null
}

export interface Volta {
  alvo: string
  chamar: ChamarRpc
  /** Opens the manager at the given path (the confirmation). */
  abrir: (ir: string) => Promise<number>
  dizer: (l?: string) => void
  /** Error message (in the terminal, in red on stderr); without it, goes to dizer. */
  falhar?: (l: string) => void
}

export async function voltar(o: Volta): Promise<number> {
  let boot: BootData
  try {
    boot = (await o.chamar('boot', [])) as BootData
  } catch (err) {
    const falhar = o.falhar || o.dizer
    falhar(`  Não consegui ler o estado do agente: ${err instanceof Error ? err.message : String(err)}. Veja se ele está no ar: ${CLI} agente status`)
    return 1
  }
  const achado = acharVolta(boot, o.alvo)
  if (!achado) {
    o.dizer(`  Não há versão anterior guardada para "${o.alvo}". Ela é guardada a cada atualização feita pelo gerenciador.`)
    return 1
  }
  const { entry: e, prev } = achado
  const para = prev.version || prev.commit?.slice(0, 7) || '?'
  const agora = e.version || e.commit?.slice(0, 7) || '?'
  o.dizer(`  ${c.bold(e.name)}: ${agora} → ${para} (guardada em ${prev.at.slice(0, 10)})`)
  if (prev.code) o.dizer(c.dim(`  Código do plano: ${prev.code}`))
  if (prev.how === 'pagina') o.dizer(c.yellow('  Este tipo não volta sozinho: o gerenciador abre a página da versão para você baixar.'))
  // The sentence only comes out after the window opened: if it does not open, abrirEm already explained why.
  const aberto = await o.abrir('/?voltar=' + encodeURIComponent(e.key))
  if (aberto === 0) o.dizer('  Confirme a volta no gerenciador.')
  return aberto
}

export async function cmdVoltar(rest: string[], flags: Flags): Promise<number> {
  if (rest.length !== 1) throw new UsageError(`Diga o que voltar: ${CLI} voltar <id do catálogo ou chave>`)
  const cam = caminhos(currentOS(process.platform))
  const ag = await agenteDoEstado(cam.estado)
  if (!ag) {
    fail(`  O agente está desligado. Ligue com: ${CLI} agente iniciar`)
    return 1
  }
  say()
  return voltar({ alvo: rest[0]!, chamar: rpcDoAgente(ag.porta, ag.token), abrir: (ir) => abrirEm(ir, flags), dizer: say, falhar: fail })
}
