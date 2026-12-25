// Agent events for the open windows (Server-Sent Events): state, queue, progress, account and update.
import type { ServerResponse } from 'node:http'
import type { SaEvent, SaEvents } from '../shared/api.ts'
import { READY_EVENT } from '../shared/routes.ts'

const PULSE = 25e3

export type Events = ReturnType<typeof createEvents>

export function createEvents() {
  const windows = new Set<ServerResponse>()
  /** The ones that show a profile request (core/profile-requests.md R2). */
  const showProfiles = new Set<ServerResponse>()
  let pulse: ReturnType<typeof setInterval> | null = null
  let noWindows: (() => void) | null = null

  const write = (res: ServerResponse, text: string) => {
    try {
      res.write(text)
    } catch {
      windows.delete(res)
      showProfiles.delete(res)
    }
  }

  const message = <E extends SaEvent>(event: E, data: SaEvents[E]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

  function emit<E extends SaEvent>(event: E, data: SaEvents[E]) {
    const text = message(event, data)
    for (const res of windows) write(res, text)
  }

  /** Sends the profile request to the windows that show it; false when there is none, and then nothing is kept. */
  function sendProfile(request: SaEvents['profileRequest']): boolean {
    const text = message('profileRequest', request)
    for (const res of showProfiles) write(res, text)
    return showProfiles.size > 0
  }

  /**
   * A window connected: it keeps receiving until it closes. The ready event carries the version, so the window reloads after an
   * update.
   */
  function connect(res: ServerResponse, versao: string, { profiles = false }: { profiles?: boolean } = {}) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    windows.add(res)
    if (profiles) showProfiles.add(res)
    write(res, `retry: 2000\nevent: ${READY_EVENT}\ndata: ${JSON.stringify({ version: versao })}\n\n`)
    res.on('close', () => {
      windows.delete(res)
      showProfiles.delete(res)
      if (!windows.size) noWindows?.()
    })
    pulse ||= setInterval(() => {
      for (const r of windows) write(r, ': ping\n\n')
    }, PULSE)
    pulse.unref?.()
  }

  function close() {
    for (const res of windows) res.end()
    windows.clear()
    showProfiles.clear()
    if (pulse) clearInterval(pulse)
    pulse = null
  }

  return {
    emit,
    sendProfile,
    connect,
    close,
    windows: () => windows.size,
    /** Notifies when the last window closes. */
    onNoWindows: (fn: () => void) => {
      noWindows = fn
    },
  }
}
