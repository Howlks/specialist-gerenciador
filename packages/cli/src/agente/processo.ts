// O agente rodando: saber se está no ar, ligar em segundo plano, desligar e mandar pedidos.
import { spawn } from 'node:child_process'
import { lerEstado } from '@specialist-agent/gerenciador/agente/estado'
import { PORTA_PADRAO } from '@specialist-agent/gerenciador/agente/servidor'

export interface Saude {
  app: string
  versao: string
  pid: number
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function portaDoAgente(estadoArquivo: string): number {
  return lerEstado(estadoArquivo)?.porta || PORTA_PADRAO
}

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

export async function esperarNoAr(porta: number, ms = 15000, f: typeof fetch = fetch): Promise<Saude | null> {
  const fim = Date.now() + ms
  while (Date.now() < fim) {
    const s = await saude(porta, f)
    if (s) return s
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
export async function chamarAgente(porta: number, token: string, caminho: string, corpo: unknown, f: typeof fetch = fetch) {
  const r = await f(`http://127.0.0.1:${porta}${caminho}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(5000),
  })
  return r.ok
}

export async function desligar(porta: number, token: string, f: typeof fetch = fetch): Promise<boolean> {
  try {
    await chamarAgente(porta, token, '/api/desligar', {}, f)
  } catch {
    return !(await saude(porta, f))
  }
  for (let i = 0; i < 40; i++) {
    if (!(await saude(porta, f))) return true
    await esperar(250)
  }
  return false
}
