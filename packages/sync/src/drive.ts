// The profile in the user's Google Drive, in the app's hidden folder (appDataFolder).
// Only this app sees that folder; the user can delete everything at drive.google.com > Settings > Manage apps.
import { emptyProfile, merge, sameContent, normalizeProfile, type Profile } from './profile.ts'
import { AccountError, URLS, request } from './google.ts'

export const PROFILE_FILE = 'specialist-agent.json'
const CORRUPTED = Symbol('corrupted')

export interface DriveOptions {
  /** Returns a valid access token. With `true`, asks for a new one (after a 401). */
  token: (forceNew?: boolean) => Promise<string>
  fetch?: typeof fetch
}

/** A copy of the profile file as Drive lists it: its id and when it last changed. */
export interface FileStamp {
  id: string
  /** Empty when Drive did not send it: such a stamp never matches. */
  modifiedTime: string
}

export interface ProfileFile {
  id: string
  profile: Profile
  /** The file's modifiedTime after the read (empty when Drive did not send it). */
  modifiedTime?: string
  /** Every copy in Drive is unreadable (invalid JSON): profile is empty and the next write goes over id. */
  corrupted?: true
}

export interface Drive {
  /** The profile copies, newest first (at most 10). One request. */
  list(): Promise<FileStamp[]>
  /**
   * Reads the profile. If there are duplicate copies (two devices creating at the same time), merges them all into the
   * newest one and deletes the others, corrupted ones included. With `listed`, uses that listing instead of listing again.
   */
  read(listed?: FileStamp[]): Promise<ProfileFile | null>
  /** Writes and returns the file id and its new modifiedTime. Without an id, creates it. */
  write(profile: Profile, id?: string | null): Promise<FileStamp>
  /** Deletes the profile from Drive ("Apagar meus dados" button). */
  erase(): Promise<void>
}

interface ListItem {
  id: string
  modifiedTime?: string
}

const stampOf = (x: { id?: unknown; modifiedTime?: unknown }): FileStamp => ({ id: String(x.id), modifiedTime: typeof x.modifiedTime === 'string' ? x.modifiedTime : '' })

/** A Drive request with the token: one new token after a 401, then `signed-out`; 403 `denied` or `google`; 404 passes. */
function createCaller(op: DriveOptions) {
  const f = op.fetch || globalThis.fetch
  return async function call(url: string, init: RequestInit = {}, attempt = 0): Promise<Response> {
    const token = await op.token(attempt > 0)
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${token}`)
    const r = await request(f, url, { ...init, headers })
    if (r.status === 401 && attempt === 0) return call(url, init, 1)
    if (r.status === 401) throw new AccountError('signed-out', 'Google refused the access', 401)
    if (r.status === 403) {
      const reason = await r.text().catch(() => '')
      if (/insufficient|scope|permission/i.test(reason)) throw new AccountError('denied', 'no permission for the app folder on Drive', 403)
      throw new AccountError('google', 'Drive rate-limited the access, try again in a moment', 403)
    }
    if (!r.ok && r.status !== 404) throw new AccountError('google', `Drive answered ${r.status}`, r.status)
    return r
  }
}

export function createDrive(op: DriveOptions): Drive {
  const call = createCaller(op)

  // Without a name: every file of the app's folder (the profile copies and the library backups), for `erase`.
  async function list(name: string | null = PROFILE_FILE): Promise<ListItem[]> {
    const q = new URLSearchParams({
      spaces: 'appDataFolder',
      q: name ? `name = '${name}' and trashed = false` : 'trashed = false',
      fields: 'files(id,modifiedTime)',
      orderBy: 'modifiedTime desc',
      pageSize: '10',
    })
    const r = await call(`${URLS.files}?${q}`)
    const d = (await r.json()) as { files?: ListItem[] }
    return (d.files || []).filter((x) => x && typeof x.id === 'string')
  }

  // null: the file is gone (404). CORRUPTED: the file is there, but it is not JSON.
  async function download(id: string): Promise<Profile | typeof CORRUPTED | null> {
    const r = await call(`${URLS.files}/${encodeURIComponent(id)}?alt=media`)
    if (r.status === 404) return null
    const text = await r.text()
    try {
      return normalizeProfile(JSON.parse(text))
    } catch {
      return CORRUPTED
    }
  }

  async function remove(id: string) {
    await call(`${URLS.files}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  }

  async function write(profile: Profile, id?: string | null): Promise<FileStamp> {
    const body = JSON.stringify(profile)
    if (id) {
      const r = await call(`${URLS.upload}/${encodeURIComponent(id)}?uploadType=media&fields=id,modifiedTime`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: body,
      })
      if (r.status !== 404) return stampOf((await r.json()) as ListItem)
    }
    const boundary = 'sa' + Math.random().toString(36).slice(2)
    const meta = JSON.stringify({ name: PROFILE_FILE, parents: ['appDataFolder'], mimeType: 'application/json' })
    const multipart =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n--${boundary}--`
    const r = await call(`${URLS.upload}?uploadType=multipart&fields=id,modifiedTime`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipart,
    })
    return stampOf((await r.json()) as ListItem)
  }

  async function read(listed?: FileStamp[]): Promise<ProfileFile | null> {
    const files: ListItem[] = listed ?? (await list())
    let profile: Profile | null = null
    // Copies that still exist, from the newest: the ones read and the corrupted ones.
    const found: string[] = []
    for (const item of files) {
      const got = await download(item.id)
      if (got === null) continue
      found.push(item.id)
      if (got !== CORRUPTED) profile = profile ? merge(profile, got) : got
    }
    const newest = found[0]
    if (!newest) return null
    if (!profile) {
      // Nothing readable: keeps the newest copy for the next write to go over it, instead of creating another file.
      for (const id of found.slice(1)) await remove(id).catch(() => undefined)
      return { id: newest, profile: emptyProfile(), corrupted: true }
    }
    if (found.length === 1) return { id: newest, profile, modifiedTime: files.find((x) => x.id === newest)?.modifiedTime || '' }
    // Duplicate or corrupted copies: writes the merge to the newest one and deletes the others.
    const written = await write(profile, newest)
    for (const other of found.slice(1)) await remove(other).catch(() => undefined)
    return { id: written.id, profile, modifiedTime: written.modifiedTime }
  }

  async function erase() {
    // Every file of the app's folder, the library backups included. The listing comes in pages of 10: lists again
    // until nothing is left (bounded, in case Drive keeps answering).
    for (let round = 0; round < 20; round++) {
      const files = await list(null)
      if (!files.length) return
      for (const item of files) await remove(item.id)
    }
  }

  return { list: () => list().then((files) => files.map(stampOf)), read, write, erase }
}

export interface SyncResult {
  /** The merged profile, which site and app start using. */
  profile: Profile
  id: string
  /** The file's id and modifiedTime after this sync: pass it as `last` to the next one. */
  stamp: FileStamp
  /** Drive received changes from this device. */
  sent: boolean
  /** Changes arrived from another device. */
  received: boolean
  /** The listing matched `last`: nothing was downloaded or written, and `profile` is the local one. */
  unchanged?: true
}

/**
 * Lists Drive, reads it, merges with the local profile and writes if something changed. With `last` (the stamp of the
 * caller's previous sync, passed only when nothing changed locally since then) and the same single file with the same
 * modifiedTime in the listing, it stops after that one request (core/synced-profile-and-drive.md R13).
 */
export async function syncProfile(drive: Drive, local: Profile, last?: FileStamp | null): Promise<SyncResult> {
  const listed = await drive.list()
  const only = listed.length === 1 ? listed[0] : undefined
  if (last && last.modifiedTime && only && only.id === last.id && only.modifiedTime === last.modifiedTime) {
    return { profile: local, id: last.id, stamp: last, sent: false, received: false, unchanged: true }
  }
  const remote = await drive.read(listed)
  if (!remote || remote.corrupted) {
    const stamp = await drive.write(local, remote?.id)
    return { profile: local, id: stamp.id, stamp, sent: true, received: false }
  }
  const merged = merge(local, remote.profile)
  const sent = !sameContent(merged, remote.profile)
  const stamp = sent ? await drive.write(merged, remote.id) : { id: remote.id, modifiedTime: remote.modifiedTime || '' }
  return { profile: merged, id: stamp.id, stamp, sent, received: !sameContent(merged, local) }
}

/** The manager's library backups, in the same app folder as the profile (manager/drive-backup-and-export.md R2). */
export const BACKUP_FILE = 'specialist-agent-backup.json'

/** A library backup as Drive lists it: the computer and the date come from the file's appProperties. */
export interface BackupEntry {
  id: string
  device: string
  computer: string
  at: string
  size: number
}

export interface BackupStore {
  /** Every copy in the folder, of every computer, in the order Drive gives. */
  list(): Promise<BackupEntry[]>
  /** Creates a new copy and returns its id. */
  upload(text: string, props: { device: string; computer: string; at: string }): Promise<string>
  /** The copy's text; null when it is gone (404). */
  download(id: string): Promise<string | null>
  remove(id: string): Promise<void>
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')

/** The largest copy sent in a single multipart request (Drive's limit for that upload type); above it, resumable. */
export const MULTIPART_MAX = 5 * 1024 * 1024

/** Drive takes up to 124 bytes per appProperty, key and value together: the value is cut at a whole character. */
function fitBytes(s: string, max: number): string {
  let out = ''
  for (const ch of s) {
    if (new TextEncoder().encode(out + ch).length > max) break
    out += ch
  }
  return out
}

export function createBackupStore(op: DriveOptions): BackupStore {
  const call = createCaller(op)

  async function list(): Promise<BackupEntry[]> {
    const out: BackupEntry[] = []
    let page = ''
    // Pages of 100, at most 10: far more than the 5 copies each computer keeps.
    for (let round = 0; round < 10; round++) {
      const q = new URLSearchParams({
        spaces: 'appDataFolder',
        q: `name = '${BACKUP_FILE}' and trashed = false`,
        fields: 'nextPageToken,files(id,size,createdTime,appProperties)',
        pageSize: '100',
      })
      if (page) q.set('pageToken', page)
      const r = await call(`${URLS.files}?${q}`)
      if (r.status === 404) break
      const d = (await r.json()) as { nextPageToken?: string; files?: { id?: unknown; size?: unknown; createdTime?: unknown; appProperties?: Record<string, unknown> }[] }
      for (const x of d.files || []) {
        if (!x || typeof x.id !== 'string') continue
        const p = x.appProperties || {}
        out.push({ id: x.id, device: str(p.device), computer: str(p.computer), at: str(p.at) || str(x.createdTime), size: Number(x.size) || 0 })
      }
      page = str(d.nextPageToken)
      if (!page) break
    }
    return out
  }

  /**
   * Above 5 MB, Drive asks for a resumable upload: the metadata opens a session, whose address (same host, checked
   * before the token goes there) then receives the whole content in one request.
   */
  async function uploadResumable(text: string, meta: string): Promise<string> {
    const body = new TextEncoder().encode(text)
    const start = await call(`${URLS.upload}?uploadType=resumable&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json', 'X-Upload-Content-Length': String(body.byteLength) },
      body: meta,
    })
    const session = start.headers.get('Location') || ''
    let url: URL | null = null
    try {
      url = new URL(session)
    } catch {
      url = null
    }
    if (!url || url.origin !== new URL(URLS.upload).origin || url.pathname !== new URL(URLS.upload).pathname) {
      throw new AccountError('google', 'Drive did not open an upload session', start.status)
    }
    const r = await call(url.toString(), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body })
    if (!r.ok) throw new AccountError('google', `Drive answered ${r.status} to the upload`, r.status)
    return ((await r.json()) as { id: string }).id
  }

  async function upload(text: string, props: { device: string; computer: string; at: string }): Promise<string> {
    const boundary = 'sa' + Math.random().toString(36).slice(2)
    const appProperties = { device: fitBytes(props.device, 100), computer: fitBytes(props.computer, 100), at: fitBytes(props.at, 100) }
    const meta = JSON.stringify({ name: BACKUP_FILE, parents: ['appDataFolder'], mimeType: 'application/json', appProperties })
    if (new TextEncoder().encode(text).byteLength > MULTIPART_MAX) return uploadResumable(text, meta)
    const multipart =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${text}\r\n--${boundary}--`
    const r = await call(`${URLS.upload}?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipart,
    })
    return ((await r.json()) as { id: string }).id
  }

  async function download(id: string): Promise<string | null> {
    const r = await call(`${URLS.files}/${encodeURIComponent(id)}?alt=media`)
    return r.status === 404 ? null : r.text()
  }

  async function remove(id: string): Promise<void> {
    await call(`${URLS.files}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  }

  return { list, upload, download, remove }
}
