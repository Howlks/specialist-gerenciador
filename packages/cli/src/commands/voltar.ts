// specialist-agent voltar <id ou chave> [--sim]: volta um item para a versão guardada antes da última atualização.
// Quem faz é o agente (a mesma tarefa do botão "Voltar versão" do gerenciador); o terminal mostra para qual versão
// vai, de quando e o código do plano, e só pede ao agente depois da confirmação (ou com --sim).
import type { BootData, Entry, Job, PreviousInfo } from '@specialist-agent/gerenciador/shared/types'
import { currentOS } from '@specialist-agent/core/hardware'
import { lerEstado } from '@specialist-agent/gerenciador/agente/estado'
import { type Flags, UsageError } from '../args.ts'
import { caminhos } from '../agente/caminhos.ts'
import { portaDoAgente, saude } from '../agente/processo.ts'
import { CLI, ask, c, fail, isInteractive, isYes, say } from '../ui.ts'

export type ChamarRpc = (metodo: string, args: unknown[]) => Promise<unknown>

/** Chamada à API do agente com o código da sessão (só o usuário lê o arquivo do agente). */
export function rpcDoAgente(porta: number, token: string, f: typeof fetch = fetch): ChamarRpc {
  return async (metodo, args) => {
    const r = await f(`http://127.0.0.1:${porta}/api/chamar/${metodo}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(30000),
    })
    const j = (await r.json()) as { ok?: boolean; valor?: unknown; erro?: string }
    if (!r.ok || !j.ok) throw new Error(j.erro || `o agente respondeu ${r.status}`)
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
  sim: boolean
  chamar: ChamarRpc
  perguntar: (q: string) => Promise<string>
  interativo: boolean
  dizer: (l?: string) => void
}

export async function voltar(o: Volta): Promise<number> {
  const boot = (await o.chamar('boot', [])) as BootData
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
  if (!o.sim) {
    if (!o.interativo) {
      o.dizer(`  Para confirmar sem perguntar: ${CLI} voltar ${o.alvo} --sim`)
      return 1
    }
    if (!isYes(await o.perguntar('  Voltar para essa versão? [s/N] '))) {
      o.dizer('  Nada mudou.')
      return 0
    }
  }
  const job = (await o.chamar('rollback', [e.key])) as Job | null
  if (!job) {
    o.dizer('  O agente não aceitou voltar esta versão.')
    return 1
  }
  o.dizer(c.green(`  ✓ Na fila: ${job.title}. Acompanhe na Fila do gerenciador.`))
  return 0
}

export async function cmdVoltar(rest: string[], flags: Flags): Promise<number> {
  if (rest.length !== 1) throw new UsageError(`Diga o que voltar: ${CLI} voltar <id do catálogo>`)
  const cam = caminhos(currentOS(process.platform))
  const porta = portaDoAgente(cam.estado)
  const est = lerEstado(cam.estado)
  if (!est || !(await saude(porta))) {
    fail(`  O agente está desligado. Ligue com: ${CLI} agente iniciar`)
    return 1
  }
  say()
  return voltar({ alvo: rest[0]!, sim: !!flags.sim, chamar: rpcDoAgente(porta, est.token), perguntar: ask, interativo: isInteractive(), dizer: say })
}
