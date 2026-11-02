// Eventos do agente para as janelas abertas (Server-Sent Events): estado, fila, progresso, conta e atualização.
import type { ServerResponse } from 'node:http'
import type { SaEvent, SaEvents } from '../shared/api.ts'

const PULSO = 25e3

export type Eventos = ReturnType<typeof criarEventos>

export function criarEventos() {
  const janelas = new Set<ServerResponse>()
  let pulso: ReturnType<typeof setInterval> | null = null
  let semJanelas: (() => void) | null = null

  const escrever = (res: ServerResponse, texto: string) => {
    try {
      res.write(texto)
    } catch {
      janelas.delete(res)
    }
  }

  function emitir<E extends SaEvent>(evento: E, dados: SaEvents[E]) {
    const texto = `event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`
    for (const res of janelas) escrever(res, texto)
  }

  /** Uma janela se conectou: fica recebendo até fechar. O "pronto" leva a versão, para a janela recarregar depois de uma atualização. */
  function conectar(res: ServerResponse, versao: string) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    janelas.add(res)
    escrever(res, `retry: 2000\nevent: pronto\ndata: ${JSON.stringify({ versao })}\n\n`)
    res.on('close', () => {
      janelas.delete(res)
      if (!janelas.size) semJanelas?.()
    })
    pulso ||= setInterval(() => {
      for (const r of janelas) escrever(r, ': pulso\n\n')
    }, PULSO)
    pulso.unref?.()
  }

  function fechar() {
    for (const res of janelas) res.end()
    janelas.clear()
    if (pulso) clearInterval(pulso)
    pulso = null
  }

  return {
    emitir,
    conectar,
    fechar,
    janelas: () => janelas.size,
    /** Avisa quando a última janela fecha. */
    aoFicarSemJanelas: (fn: () => void) => {
      semJanelas = fn
    },
  }
}
