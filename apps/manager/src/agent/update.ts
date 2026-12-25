// Agent self-update. Reads the version in the site's app.json, downloads the package from the GitHub Releases,
// checks the sha256 published by the site and the signature of the release run (signing.ts), and switches version by
// restarting the agent.
// The previous version is kept; the loader (start.mjs) only points to the new one after it is checked.
import { existsSync, readFileSync, readdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { NoAnswerError, askAgain, type Get } from '@specialist-agent/core/ask-again'
import { remove } from 'specialist-context'
import type { AppUpdateState } from '../shared/types.ts'
import { writeText } from './files.ts'
import { type Log, errorTextWithoutPath } from './log.ts'
import { extractTgz, sha256, isValidSha256, isPackageUrl } from './agent-package.ts'
import { checkSignature, SignatureError } from './signing.ts'
import { cmpVersion } from './status.ts'

export const FEED_URL = 'https://specialistagent.com.br/app.json'
const FIRST = 30e3
const ALWAYS = 6 * 3600e3
/** All the tries of the package, together. */
const PACKAGE_MS = 10 * 60e3
/** Size cap of the downloaded package (the agent's is a few MB). */
export const MAX_PACKAGE = 150 * 1024 * 1024

export interface NewVersion {
  version: string
  url: string
  sha256: string
}

/** Reads the site's app.json: version, package address and sha256. Discards anything that is not from this repository's Releases. */
export function readAgentFeed(data: unknown): NewVersion | null {
  const app = (data as { app?: { version?: unknown; agent?: { url?: unknown; sha256?: unknown } } })?.app
  const version = typeof app?.version === 'string' && /^\d+\.\d+\.\d+$/.test(app.version) ? app.version : null
  const url = app?.agent?.url
  const hash = app?.agent?.sha256
  return version && isPackageUrl(url) && isValidSha256(hash) ? { version, url, sha256: hash } : null
}

export interface SelfUpdateDeps {
  version: string
  /** Install folder (~/.specialist-agent/agent). Without it (npx or source), the update is manual. */
  dir: string | null
  auto: () => boolean
  fetch: typeof fetch
  emit: (s: AppUpdateState) => void
  log: Log
  /** Closes the server and starts the new version. */
  restart: () => void
  /** Can the version be switched now without disturbing anyone (no window open and nothing in the queue)? */
  canRestart?: () => boolean
  /** Is there a job in the queue or running? Restarting would kill npm, pip or git midway. */
  busy?: () => boolean
  feedUrl?: string
  /** The signature check; the tests pass their own. */
  signature?: typeof checkSignature
}

export type SelfUpdate = ReturnType<typeof createSelfUpdate>

export function createSelfUpdate(d: SelfUpdateDeps) {
  const manual = !d.dir
  let state: AppUpdateState = { status: 'idle', version: null, percent: null, manual }
  let newVersion: NewVersion | null = null
  let timer: ReturnType<typeof setInterval> | null = null
  const set = (patch: Partial<AppUpdateState>) => {
    state = { ...state, ...patch }
    d.emit(state)
    return state
  }

  // One check at a time: the timer and the window button together cannot download the package twice into the same folder.
  let searching: Promise<AppUpdateState> | null = null

  function check(): Promise<AppUpdateState> {
    if (state.status === 'ready') maybeInstall()
    if (state.status === 'downloading' || state.status === 'ready') return Promise.resolve(state)
    searching ||= search().finally(() => (searching = null))
    return searching
  }

  async function search(): Promise<AppUpdateState> {
    // Without network (SA_NO_NET) the button does not go to the internet either.
    if (process.env.SA_NO_NET) return state
    set({ status: 'checking', failure: null })
    try {
      const attempt = async (get: Get): Promise<unknown> => {
        const r = await get(d.feedUrl || FEED_URL, { headers: { accept: 'application/json' } })
        // A feed that is down or invalid is not "already up to date": it is a check that failed.
        if (!r.ok) throw new Error(`the feed answered ${r.status}`)
        return r.json()
      }
      const v = readAgentFeed(await askAgain(attempt, { fetch: d.fetch as Get, tryMs: 15_000, totalMs: 30_000 }))
      if (!v) throw new Error('the feed has no valid version')
      // A version that already failed to start stays marked and is not reinstalled automatically.
      if (cmpVersion(v.version, d.version) <= 0) return set({ status: 'latest', version: null, percent: null })
      // The screen says that this version did not open here, instead of "you are on the newest".
      if (d.dir && isBadVersion(d.dir, v.version)) return set({ status: 'latest', version: v.version, percent: null, failure: 'bad' })
      newVersion = v
      set({ status: 'available', version: v.version, percent: null })
      if (!manual && d.auto()) void download()
      return state
    } catch (e) {
      d.log.warn('could not check for a new version', { error: errorTextWithoutPath(e) })
      return set({ status: 'error', failure: e instanceof NoAnswerError ? 'no-answer' : 'check', version: null, percent: null })
    }
  }

  /** One try: it starts from the first byte, and what a failed one had read is dropped. */
  async function downloadPackage(v: NewVersion, get: Get): Promise<Uint8Array> {
    set({ percent: 0 })
    const r = await get(v.url, { redirect: 'follow' })
    if (!r.ok || !r.body) throw new Error(`o download respondeu ${r.status}`)
    const total = Number(r.headers.get('content-length')) || 0
    // Size cap: a hostile server does not blow up memory before the sha256 check.
    if (total > MAX_PACKAGE) {
      void r.body.cancel().catch(() => undefined)
      throw new Error('the package is over the size limit')
    }
    const parts: Uint8Array[] = []
    let finished = 0
    const reader = r.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      finished += value.length
      if (finished > MAX_PACKAGE) {
        void reader.cancel().catch(() => undefined)
        throw new Error('the package is over the size limit')
      }
      parts.push(value)
      if (total) set({ percent: Math.min(99, Math.floor((finished / total) * 100)) })
    }
    return Buffer.concat(parts)
  }

  async function download(): Promise<AppUpdateState> {
    if (manual || !newVersion || state.status !== 'available') return state
    const v = newVersion
    set({ status: 'downloading', percent: 0 })
    const dir = d.dir!
    const tmp = join(dir, 'versions', `${v.version}.downloading`)
    try {
      const data = await askAgain((get) => downloadPackage(v, get), { fetch: d.fetch as Get, tryMs: PACKAGE_MS, totalMs: PACKAGE_MS })
      if (sha256(data) !== v.sha256) throw new Error('the downloaded package does not match the published sha256')
      await (d.signature ?? checkSignature)({ url: v.url, sha256: v.sha256, dir: join(dir, 'trust'), fetch: d.fetch })
      remove(tmp)
      extractTgz(data, tmp)
      if (!existsSync(join(tmp, 'package', 'dist', 'specialist-agent.mjs'))) throw new Error('the package has no agent')
      const final = join(dir, 'versions', v.version)
      remove(final)
      renameSync(join(tmp, 'package'), final)
      remove(tmp)
      d.log.info('new version ready', { version: v.version, signature: 'verified' })
      const ready = set({ status: 'ready', percent: 100 })
      maybeInstall()
      return ready
    } catch (e) {
      remove(tmp)
      d.log.error('update failed', { version: v.version, error: errorTextWithoutPath(e) })
      const failure = e instanceof SignatureError ? (e.code === 'invalid' ? 'signature' : 'signature-unchecked') : e instanceof NoAnswerError ? 'no-answer' : 'download'
      return set({ status: 'error', failure, percent: null })
    }
  }

  /** Points the loader to the new version and restarts. Open windows reload on their own. With a job in the queue, refuses. */
  function install(): boolean {
    if (manual || state.status !== 'ready' || !newVersion) return false
    if (d.busy?.()) {
      set({ failure: 'queue' })
      return false
    }
    // The downloaded version left the disk (the user, an antivirus): switching to it would not open, and the loader would
    // mark a good version as bad for good. Back to "available", so the banner offers the download again.
    if (!existsSync(join(d.dir!, 'versions', newVersion.version, 'dist', 'specialist-agent.mjs'))) {
      d.log.warn('the downloaded version left the disk', { version: newVersion.version })
      set({ status: 'available', percent: null, failure: null })
      return false
    }
    const file = join(d.dir!, 'current.json')
    let before: string | null = null
    try {
      before = readFileSync(file, 'utf8')
    } catch {
      // no previous current.json: nothing to restore
    }
    // The previous one is noted: if the new one does not even open, the loader goes back to it and marks the new one as bad.
    // proof 0: the new one has not yet confirmed that it started (the agent clears this once it is up).
    const failed = readCurrent(d.dir!).failed
    writeText(file, JSON.stringify({ version: newVersion.version, previous: d.version, proof: 0, ...(failed?.length ? { failed } : {}) }) + '\n')
    d.log.info('restarting on the new version', { from: d.version, to: newVersion.version })
    setTimeout(() => {
      // A job started in these 300 ms would be killed by the restart: undoes the switch.
      if (d.busy?.()) {
        // Without current.json before, restores what was in effect: the version in use, with no pending proof.
        writeText(file, before !== null ? before : JSON.stringify({ version: d.version }) + '\n')
        set({ failure: 'queue' })
        return
      }
      d.restart()
    }, 300)
    return true
  }

  /** With "Atualizar sozinho" on and nobody using the manager, switches version without asking. */
  function maybeInstall(): boolean {
    return state.status === 'ready' && d.auto() && !!d.canRestart?.() && install()
  }

  return {
    get: () => {
      // The queue emptied: the banner stops saying "there is a job in progress".
      if (state.failure === 'queue' && !d.busy?.()) set({ failure: null })
      return state
    },
    check,
    download,
    install,
    maybeInstall,
    start() {
      if (timer || process.env.SA_NO_NET) return
      setTimeout(() => void check(), FIRST).unref?.()
      timer = setInterval(() => void check(), ALWAYS)
      timer.unref?.()
    },
    /** "Atualizar sozinho" on with a version waiting: downloads right away. */
    setAuto(on: boolean) {
      if (on && state.status === 'available') void download()
    },
    stop() {
      if (timer) clearInterval(timer)
      timer = null
    },
  }
}

/** Keeps only the version in use and the previous one. */
export function cleanVersions(dir: string, current: string) {
  const folder = join(dir, 'versions')
  if (!existsSync(folder)) return
  const versions = readdirSync(folder)
    .filter((n) => /^\d+\.\d+\.\d+$/.test(n))
    .sort(cmpVersion)
  const keep = new Set([current, ...versions.filter((n) => cmpVersion(n, current) < 0).slice(-1)])
  for (const n of readdirSync(folder)) if (!keep.has(n)) remove(join(folder, n))
}

/** current.json: the version in use, the previous one, the pending proof and the versions that did not start. */
interface Current {
  version?: string
  previous?: string
  proof?: number
  proofAt?: number
  failed?: string[]
}

function readCurrent(dir: string): Current {
  try {
    const j = JSON.parse(readFileSync(join(dir, 'current.json'), 'utf8'))
    return j && typeof j === 'object' ? { ...j, failed: Array.isArray(j.failed) ? j.failed.filter((v: unknown) => typeof v === 'string') : undefined } : {}
  } catch {
    return {}
  }
}

/** Version the loader points to. */
export function currentVersion(dir: string): string | null {
  const v = readCurrent(dir).version
  return typeof v === 'string' ? v : null
}

/** Version the loader already had to abandon (did not start): it is not offered nor reinstalled automatically. */
export function isBadVersion(dir: string, version: string): boolean {
  return !!readCurrent(dir).failed?.includes(version)
}

/** The version in use really started: removes the "proof" from current.json so the loader does not go back to the previous one. */
export function confirmVersion(dir: string, version: string) {
  const a = readCurrent(dir)
  if (a.version !== version || a.proof === undefined) return
  const { proof: _proof, proofAt: _provedAt, ...rest } = a
  writeText(join(dir, 'current.json'), JSON.stringify(rest) + '\n')
}

/** Whoever already had the agent installed still uses the old loader (start.mjs): the new version rewrites it on start. Returns whether it changed. */
export function updateLoader(dir: string, text: string): boolean {
  const file = join(dir, 'start.mjs')
  // Without start.mjs it is not an installer install: creates nothing.
  if (!existsSync(file)) return false
  if (readFileSync(file, 'utf8') === text) return false
  writeText(file, text)
  return true
}
