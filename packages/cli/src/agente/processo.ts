// O agente rodando: saber se está no ar, ligar em segundo plano, desligar e mandar pedidos.
import { spawn } from 'node:child_process'
import { donoDaTrava, lerEstado } from '@specialist-agent/gerenciador/agente/estado'
import { PORTA_PADRAO } from '@specialist-agent/gerenciador/agente/servidor'

export interface Saude {
  app: string
  versao: string
  pid: number
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Pergunta ao endereço local se é o agente. Outro programa na porta não conta. */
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

/** O agente deste usuário: o processo que o arquivo de estado nomeia (pid) e que responde na porta gravada nele. */
export interface AgenteDoEstado {
  porta: number
  token: string
  pid: number
  saude: Saude
}

/**
 * Acha o agente do próprio usuário. Só vale se quem responde na porta tem o mesmo pid do estado: outro programa
 * na porta (ou o agente de outro usuário) não conta, e nunca recebe o código secreto.
 */
export async function agenteDoEstado(estadoArquivo: string, f: typeof fetch = fetch): Promise<AgenteDoEstado | null> {
  const est = lerEstado(estadoArquivo)
  if (!est || typeof est.pid !== 'number') return null
  const porta = est.porta || PORTA_PADRAO
  const s = await saude(porta, f)
  return s && s.pid === est.pid ? { porta, token: est.token, pid: est.pid, saude: s } : null
}

/**
 * Como `agenteDoEstado`, com paciência para o agente ocupado. Logo depois de ligar, a primeira leitura do computador
 * pode segurar o agente por mais que o limite do /saude, e ele parecia desligado: `agente status` dizia "desligado" e
 * `agente remover` recusava por achar um agente que o estado não nomeia. Se a trava é de um processo vivo e o estado
 * nomeia esse mesmo processo, pergunta de novo por até `ms`. O código secreto continua indo só a quem responde com o
 * pid do estado.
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
 * Quando o estado não acha o agente, ainda pode haver um do próprio usuário que não dá para desligar por ele:
 * a trava do agente tem um processo vivo, ou o agente.json está ilegível e um agente responde na porta padrão.
 * Devolve o motivo (para recusar parar e remover, senão o agente fica órfão), ou null se não há dúvida.
 */
export async function agenteSemEstado(estadoArquivo: string, f: typeof fetch = fetch): Promise<string | null> {
  const dono = donoDaTrava(estadoArquivo)
  if (dono !== null) return `há um agente deste usuário rodando (pid ${dono}) que o arquivo de estado não nomeia`
  if (lerEstado(estadoArquivo)) return null
  const s = await saude(PORTA_PADRAO, f)
  return s ? `o arquivo de estado está ilegível e um agente responde na porta ${PORTA_PADRAO} (pid ${s.pid}); não sei se é o seu` : null
}

/** Espera o agente do estado responder (a porta pode mudar quando a padrão está ocupada: o estado é lido de novo a cada volta). */
export async function esperarAgente(estadoArquivo: string, ms = 15000, f: typeof fetch = fetch): Promise<AgenteDoEstado | null> {
  const fim = Date.now() + ms
  while (Date.now() < fim) {
    const a = await agenteDoEstado(estadoArquivo, f)
    if (a) return a
    await esperar(250)
  }
  return null
}

/** Liga o agente sem janela de terminal e sem prender o terminal. */
export function ligarEmSegundoPlano(entrada: string, env: NodeJS.ProcessEnv = process.env, cwd?: string) {
  const p = spawn(process.execPath, [entrada, 'agente', 'iniciar'], { detached: true, stdio: 'ignore', windowsHide: true, env, cwd })
  p.on('error', () => undefined)
  p.unref()
}

/** Pedido com o código da sessão (o terminal e o conector MCP leem o arquivo do agente, que é só do usuário). */
export async function chamarAgente(a: Pick<AgenteDoEstado, 'porta' | 'token' | 'pid'>, caminho: string, corpo: unknown, f: typeof fetch = fetch) {
  // O código secreto só vai a quem tem o pid do estado.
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
  // Ainda é o mesmo processo respondendo? Outro na porta não é o agente, e desligá-lo não é trabalho nosso.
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
