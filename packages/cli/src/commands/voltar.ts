// specialist-agent voltar <id ou chave>: volta um item para a versão guardada antes da última atualização.
// O terminal mostra para qual versão vai, de quando e o código do plano, e abre o gerenciador na confirmação:
// como toda mudança, ela só roda depois do clique da pessoa na janela.
import type { BootData, Entry, PreviousInfo } from '@specialist-agent/gerenciador/shared/types'
import { currentOS } from '@specialist-agent/core/hardware'
import { type Flags, UsageError } from '../args.ts'
import { caminhos } from '../agente/caminhos.ts'
import { agenteDoEstado } from '../agente/processo.ts'
import { CLI, c, fail, say } from '../ui.ts'
import { abrirEm } from './abrir.ts'

type ChamarRpc = (metodo: string, args: unknown[]) => Promise<unknown>

const SEM_RESPOSTA = 'o agente não respondeu em 30 s'

/** O erro é do prazo da chamada (AbortSignal.timeout), na conexão ou na leitura da resposta. */
const esgotou = (err: unknown) => {
  const nome = (err as Error | null)?.name
  return nome === 'TimeoutError' || nome === 'AbortError'
}

/**
 * Chamada de leitura à API do agente com o código da sessão (só o usuário lê o arquivo do agente).
 * Tempo esgotado, rede, resposta que não é JSON e resposta com erro viram um erro com a frase para a pessoa.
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
      // O prazo de 30 s vale também para a leitura da resposta: o agente pode mandar o 200 e travar antes dos dados.
      throw new Error(esgotou(err) ? SEM_RESPOSTA : `o agente respondeu ${r.status} sem dados que eu entenda`)
    }
    if (!r.ok || !j?.ok) throw new Error(j?.erro || `o agente respondeu ${r.status}`)
    return j.valor
  }
}

/** Acha o que voltar: pela chave exata ou pelo id do catálogo (a primeira coisa dele que tem versão guardada). */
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
  /** Abre o gerenciador no caminho dado (a confirmação). */
  abrir: (ir: string) => Promise<number>
  dizer: (l?: string) => void
  /** Mensagem de erro (no terminal, em vermelho na saída de erro); sem ela, vai para dizer. */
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
  // A frase só sai depois que a janela abriu: se não abrir, abrirEm já explicou o motivo.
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
