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
  perfil: Profile
  /** Every copy in Drive is unreadable (invalid JSON): perfil is empty and the next write goes over id. */
  corrompido?: true
}

export interface Drive {
  /** Reads the profile. If there are duplicate copies (two devices creating at the same time), merges them all into the newest one and deletes the others, corrupted ones included. */
  ler(): Promise<ProfileFile | null>
  /** Writes and returns the file id. Without an id, creates it. */
  gravar(profile: Profile, id?: string | null): Promise<string>
  /** Deletes the profile from Drive ("Apagar meus dados" button). */
  apagar(): Promise<void>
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
    if (r.status === 401) throw new AccountError('signed-out', 'o Google recusou o acesso', 401)
    if (r.status === 403) {
      const reason = await r.text().catch(() => '')
      if (/insufficient|scope|permission/i.test(reason)) throw new AccountError('denied', 'sem permissão para a pasta do app no Drive', 403)
      throw new AccountError('google', 'o Drive limitou o acesso, tente de novo em instantes', 403)
    }
    if (!r.ok && r.status !== 404) throw new AccountError('google', `o Drive respondeu ${r.status}`, r.status)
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
    const r = await call(`${URLS.arquivos}?${q}`)
    const d = (await r.json()) as { files?: ListItem[] }
    return (d.files || []).filter((x) => x && typeof x.id === 'string')
  }

  // null: the file is gone (404). CORRUPTED: the file is there, but it is not JSON.
  async function download(id: string): Promise<Profile | typeof CORRUPTED | null> {
    const r = await call(`${URLS.arquivos}/${encodeURIComponent(id)}?alt=media`)
    if (r.status === 404) return null
    const text = await r.text()
    try {
      return normalizeProfile(JSON.parse(text))
    } catch {
      return CORRUPTED
    }
  }

  async function remove(id: string) {
    await call(`${URLS.arquivos}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  }

  async function gravar(profile: Profile, id?: string | null): Promise<string> {
    const body = JSON.stringify(profile)
    if (id) {
      const r = await call(`${URLS.envio}/${encodeURIComponent(id)}?uploadType=media&fields=id`, {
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
    const r = await call(`${URLS.envio}?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipart,
    })
    return ((await r.json()) as { id: string }).id
  }

  async function ler(): Promise<ProfileFile | null> {
    const files = await list()
    let perfil: Profile | null = null
    // Copies that still exist, from the newest: the ones read and the corrupted ones.
    const found: string[] = []
    for (const item of files) {
      const got = await download(item.id)
      if (got === null) continue
      found.push(item.id)
      if (got !== CORRUPTED) perfil = perfil ? merge(perfil, got) : got
    }
    const newest = found[0]
    if (!newest) return null
    if (!perfil) {
      // Nothing readable: keeps the newest copy for the next write to go over it, instead of creating another file.
      for (const id of found.slice(1)) await remove(id).catch(() => undefined)
      return { id: newest, perfil: emptyProfile(), corrompido: true }
    }
    if (found.length === 1) return { id: newest, perfil }
    // Duplicate or corrupted copies: writes the merge to the newest one and deletes the others.
    const id = await gravar(perfil, newest)
    for (const other of found.slice(1)) await remove(other).catch(() => undefined)
    return { id, perfil }
  }

  async function apagar() {
    // The listing comes in pages of 10: lists again until nothing is left (bounded, in case Drive keeps answering).
    for (let round = 0; round < 20; round++) {
      const files = await list()
      if (!files.length) return
      for (const item of files) await remove(item.id)
    }
  }

  return { ler, gravar, apagar }
}

export interface SyncResult {
  /** The merged profile, which site and app start using. */
  perfil: Profile
  id: string
  /** Drive received changes from this device. */
  enviado: boolean
  /** Changes arrived from another device. */
  recebido: boolean
}

/** Reads Drive, merges with the local profile and writes if something changed. */
export async function syncProfile(drive: Drive, local: Profile): Promise<SyncResult> {
  const remote = await drive.ler()
  if (!remote || remote.corrompido) {
    const id = await drive.gravar(local, remote?.id)
    return { perfil: local, id, enviado: true, recebido: false }
  }
  const merged = merge(local, remote.perfil)
  const enviado = !sameContent(merged, remote.perfil)
  const id = enviado ? await drive.gravar(merged, remote.id) : remote.id
  return { perfil: merged, id, enviado, recebido: !sameContent(merged, local) }
}
