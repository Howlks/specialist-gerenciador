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

export interface ProfileFile {
  id: string
  profile: Profile
  /** Every copy in Drive is unreadable (invalid JSON): profile is empty and the next write goes over id. */
  corrupted?: true
}

export interface Drive {
  /** Reads the profile. If there are duplicate copies (two devices creating at the same time), merges them all into the newest one and deletes the others, corrupted ones included. */
  read(): Promise<ProfileFile | null>
  /** Writes and returns the file id. Without an id, creates it. */
  write(profile: Profile, id?: string | null): Promise<string>
  /** Deletes the profile from Drive ("Apagar meus dados" button). */
  erase(): Promise<void>
}

interface ListItem {
  id: string
  modifiedTime?: string
}

export function createDrive(op: DriveOptions): Drive {
  const f = op.fetch || globalThis.fetch

  async function call(url: string, init: RequestInit = {}, attempt = 0): Promise<Response> {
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

  async function list(): Promise<ListItem[]> {
    const q = new URLSearchParams({
      spaces: 'appDataFolder',
      q: `name = '${PROFILE_FILE}' and trashed = false`,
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

  async function write(profile: Profile, id?: string | null): Promise<string> {
    const body = JSON.stringify(profile)
    if (id) {
      const r = await call(`${URLS.upload}/${encodeURIComponent(id)}?uploadType=media&fields=id`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: body,
      })
      if (r.status !== 404) return ((await r.json()) as { id: string }).id
    }
    const boundary = 'sa' + Math.random().toString(36).slice(2)
    const meta = JSON.stringify({ name: PROFILE_FILE, parents: ['appDataFolder'], mimeType: 'application/json' })
    const multipart =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n--${boundary}--`
    const r = await call(`${URLS.upload}?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipart,
    })
    return ((await r.json()) as { id: string }).id
  }

  async function read(): Promise<ProfileFile | null> {
    const files = await list()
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
    if (found.length === 1) return { id: newest, profile }
    // Duplicate or corrupted copies: writes the merge to the newest one and deletes the others.
    const id = await write(profile, newest)
    for (const other of found.slice(1)) await remove(other).catch(() => undefined)
    return { id, profile }
  }

  async function erase() {
    // The listing comes in pages of 10: lists again until nothing is left (bounded, in case Drive keeps answering).
    for (let round = 0; round < 20; round++) {
      const files = await list()
      if (!files.length) return
      for (const item of files) await remove(item.id)
    }
  }

  return { read, write, erase }
}

export interface SyncResult {
  /** The merged profile, which site and app start using. */
  profile: Profile
  id: string
  /** Drive received changes from this device. */
  sent: boolean
  /** Changes arrived from another device. */
  received: boolean
}

/** Reads Drive, merges with the local profile and writes if something changed. */
export async function syncProfile(drive: Drive, local: Profile): Promise<SyncResult> {
  const remote = await drive.read()
  if (!remote || remote.corrupted) {
    const id = await drive.write(local, remote?.id)
    return { profile: local, id, sent: true, received: false }
  }
  const merged = merge(local, remote.profile)
  const sent = !sameContent(merged, remote.profile)
  const id = sent ? await drive.write(merged, remote.id) : remote.id
  return { profile: merged, id, sent, received: !sameContent(merged, local) }
}
