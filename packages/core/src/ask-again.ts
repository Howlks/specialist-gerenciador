// A download that asks again when the server had a hiccup (docs/specs/core/download-retry.md): the one place that decides
// what is worth another try. Only for what the app itself downloads; git, npm and the AIs' commands have rules of their own.
// Browser and Node.

/** Too many requests, and the three answers of a server that is up but cannot answer now. */
const HICCUP = new Set([429, 502, 503, 504])
/** Of Node's fetch: the connection dropped, or did not answer in time. Not a name that does not exist, a refused connection or a bad certificate. */
const DROPPED = new Set(['ECONNRESET', 'ECONNABORTED', 'EPIPE', 'ETIMEDOUT', 'EAI_AGAIN', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'])

/** The wait before each new try. */
export const WAITS_MS: readonly number[] = [500, 2000]
/** A server that asks for a longer wait than this is not asked again now. */
export const RETRY_AFTER_MAX_MS = 10_000

export type Get = (url: string, init?: RequestInit) => Promise<Response>

/** The server did not answer, in any of the tries: nothing is wrong with what was asked, and later is enough. */
export class NoAnswerError extends Error {
  /** The answer it gave, when it gave one. */
  readonly status: number | null
  /** The wait it asked for. */
  readonly retryAfterMs: number
  constructor(why: string, { status = null, retryAfterMs = 0, cause }: { status?: number | null; retryAfterMs?: number; cause?: unknown } = {}) {
    super(why, cause === undefined ? undefined : { cause })
    this.name = 'NoAnswerError'
    this.status = status
    this.retryAfterMs = retryAfterMs
  }
}

export interface AskOptions {
  fetch: Get
  /** The longest one try may take, reading the body included. */
  tryMs: number
  /** The longest everything may take, waits included. */
  totalMs: number
  /** The caller gave up: no other try, and the reason of the signal is thrown. */
  signal?: AbortSignal | null
  /** For the tests. */
  waits?: readonly number[]
}

/** `Retry-After`: seconds or a date. 0 without one that can be read. */
export function retryAfterMs(value: string | null | undefined, now = Date.now()): number {
  const text = value?.trim() ?? ''
  if (/^\d+$/.test(text)) return Number(text) * 1000
  const at = /[a-z]/i.test(text) ? Date.parse(text) : NaN
  return Number.isNaN(at) ? 0 : Math.max(0, at - now)
}

const codeOf = (e: unknown): string => {
  const { cause, code } = (e ?? {}) as { cause?: { code?: unknown }; code?: unknown }
  return String(cause?.code ?? code ?? '')
}
const stopped = (e: unknown) => ['AbortError', 'TimeoutError'].includes((e as Error | null)?.name ?? '')

function wait(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((done, stop) => {
    const giveUp = () => {
      clearTimeout(timer)
      stop(signal!.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', giveUp)
      done()
    }, ms)
    signal?.addEventListener('abort', giveUp, { once: true })
  })
}

/**
 * Runs `attempt`, and runs it again from the start, at most twice, only when the server did not answer: 429, 502, 503, 504,
 * a time out or a dropped connection, in the request or while the body is read. `attempt` makes every request with the `get`
 * it receives, does its own checks (address, redirects, status, size) in each try and keeps nothing outside. Whatever else it
 * throws goes up at once. After the last try, or when the time is over: `NoAnswerError`.
 */
export async function askAgain<T>(attempt: (get: Get) => Promise<T>, { fetch, tryMs, totalMs, signal, waits = WAITS_MS }: AskOptions): Promise<T> {
  const end = Date.now() + totalMs
  for (let n = 0; ; n++) {
    signal?.throwIfAborted()
    const time = AbortSignal.timeout(Math.max(1, Math.min(tryMs, end - Date.now())))
    const get: Get = async (url, init = {}) => {
      const signals = [time, signal, init.signal].filter((s): s is AbortSignal => !!s)
      const res = await fetch(url, { ...init, signal: AbortSignal.any(signals) })
      if (!HICCUP.has(res.status)) return res
      void res.body?.cancel().catch(() => undefined)
      throw new NoAnswerError(String(res.status), { status: res.status, retryAfterMs: retryAfterMs(res.headers?.get?.('retry-after')) })
    }
    let failure: NoAnswerError
    try {
      return await attempt(get)
    } catch (e) {
      signal?.throwIfAborted()
      if (e instanceof NoAnswerError) failure = e
      else if (time.aborted && (stopped(e) || e instanceof TypeError)) failure = new NoAnswerError('timeout', { cause: e })
      else if (DROPPED.has(codeOf(e))) failure = new NoAnswerError(codeOf(e), { cause: e })
      else throw e
    }
    const next = waits[n]
    const pause = Math.max(next ?? 0, failure.retryAfterMs)
    if (next === undefined || failure.retryAfterMs > RETRY_AFTER_MAX_MS || Date.now() + pause >= end) throw failure
    await wait(pause, signal)
  }
}

/** The same as a `fetch`, for a reader that has its own time limit in `init.signal`: the tries fit in it. The body is not covered. */
export const fetchAgain =
  (fetch: Get, { signal, totalMs = 15_000, waits }: { signal?: AbortSignal | null; totalMs?: number; waits?: readonly number[] } = {}): Get =>
  (url, init = {}) => {
    const signals = [signal, init.signal].filter((s): s is AbortSignal => !!s)
    return askAgain((get) => get(url, init), { fetch, tryMs: totalMs, totalMs, signal: signals.length ? AbortSignal.any(signals) : null, ...(waits ? { waits } : {}) })
  }
