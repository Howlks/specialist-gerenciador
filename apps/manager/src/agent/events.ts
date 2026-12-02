// Agent events for the open windows (Server-Sent Events): state, queue, progress, account and update.
import type { ServerResponse } from 'node:http'
import type { SaEvent, SaEvents } from '../shared/api.ts'

const PULSE = 25e3

export type Events = ReturnType<typeof createEvents>

export function createEvents() {
  const windows = new Set<ServerResponse>()
  let pulse: ReturnType<typeof setInterval> | null = null
  let noWindows: (() => void) | null = null

  const write = (res: ServerResponse, text: string) => {
    try {
      res.write(text)
    } catch {
      windows.delete(res)
    }
  }

  function emitir<E extends SaEvent>(event: E, data: SaEvents[E]) {
    const text = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
    for (const res of windows) write(res, text)
  }

  /** A window connected: it keeps receiving until it closes. The "pronto" carries the version, so the window reloads after an update. */
  function conectar(res: ServerResponse, versao: string) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    windows.add(res)
    write(res, `retry: 2000\nevent: pronto\ndata: ${JSON.stringify({ versao })}\n\n`)
    res.on('close', () => {
      windows.delete(res)
      if (!windows.size) noWindows?.()
    })
    pulse ||= setInterval(() => {
      for (const r of windows) write(r, ': pulso\n\n')
    }, PULSE)
    pulse.unref?.()
  }

  function fechar() {
    for (const res of windows) res.end()
    windows.clear()
    if (pulse) clearInterval(pulse)
    pulse = null
  }

  return {
    emitir,
    conectar,
    fechar,
    janelas: () => windows.size,
    /** Notifies when the last window closes. */
    aoFicarSemJanelas: (fn: () => void) => {
      noWindows = fn
    },
  }
}
