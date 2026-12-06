import { describe, expect, it } from 'vitest'
import { BACKUP_FILE, MULTIPART_MAX, PROFILE_FILE, createBackupStore, createDrive, syncProfile } from '../src/drive.ts'
import { choose, chosenIds, emptyProfile } from '../src/profile.ts'

// Fake in-memory Drive that understands the requests the module makes.
function fakeDrive() {
  const arquivos = new Map<string, { nome: string; corpo: string; mod: number; props?: Record<string, string> }>()
  let seq = 0
  let rejectedTokens = 0
  const pedidos: string[] = []
  const sessions = new Map<string, { name: string; appProperties?: Record<string, string> }>()
  const f = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url)
    const method = init.method || 'GET'
    pedidos.push(`${method} ${u.pathname}`)
    const auth = new Headers(init.headers).get('Authorization')
    if (auth === 'Bearer velho') {
      rejectedTokens++
      return new Response('{}', { status: 401 })
    }
    const id = u.pathname.split('/').pop()!
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      const pageSize = Number(u.searchParams.get('pageSize')) || 100
      // Only a `name = '...'` query is understood; without it, every file of the folder.
      const name = /name = '([^']+)'/.exec(u.searchParams.get('q') || '')?.[1]
      const files = [...arquivos.entries()]
        .filter(([, a]) => !name || a.nome === name)
        .sort((a, b) => b[1].mod - a[1].mod)
        .slice(0, pageSize)
        .map(([id, a]) => ({ id, modifiedTime: 't' + a.mod, size: String(a.corpo.length), ...(a.props ? { appProperties: a.props } : {}) }))
      return Response.json({ files })
    }
    if (u.pathname.startsWith('/drive/v3/files/') && method === 'GET') {
      const a = arquivos.get(id)
      return a ? new Response(a.corpo) : new Response('', { status: 404 })
    }
    if (u.pathname.startsWith('/drive/v3/files/') && method === 'DELETE') {
      arquivos.delete(id)
      return new Response(null, { status: 204 })
    }
    // Resumable upload: the metadata opens a session, the PUT to its address brings the content.
    if (u.pathname === '/upload/drive/v3/files' && method === 'POST' && u.searchParams.get('uploadType') === 'resumable') {
      const session = 's' + ++seq
      sessions.set(session, JSON.parse(String(init.body)))
      return new Response(null, { status: 200, headers: { Location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=${session}` } })
    }
    if (u.pathname === '/upload/drive/v3/files' && method === 'PUT') {
      const meta = sessions.get(u.searchParams.get('upload_id') || '')
      if (!meta) return new Response('', { status: 404 })
      const next = 'f' + ++seq
      const content = new TextDecoder().decode(init.body as Uint8Array)
      arquivos.set(next, { nome: meta.name, corpo: content, mod: seq, ...(meta.appProperties ? { props: meta.appProperties } : {}) })
      return Response.json({ id: next })
    }
    if (u.pathname === '/upload/drive/v3/files' && method === 'POST') {
      // A single multipart request: Drive takes it only up to 5 MB.
      if (String(init.body).length > 5 * 1024 * 1024 + 4096) return new Response('too large for multipart', { status: 413 })
      const body = String(init.body)
      const parts = body.split(/\r\n\r\n/)
      const meta = JSON.parse(parts[1]!.split('\r\n')[0]!)
      const content = parts[2]!.split('\r\n--')[0]!
      const next = 'f' + ++seq
      arquivos.set(next, { nome: meta.name, corpo: content, mod: seq, ...(meta.appProperties ? { props: meta.appProperties } : {}) })
      return Response.json({ id: next, modifiedTime: 't' + seq })
    }
    if (u.pathname.startsWith('/upload/drive/v3/files/') && method === 'PATCH') {
      const a = arquivos.get(id)
      if (!a) return new Response('', { status: 404 })
      a.corpo = String(init.body)
      a.mod = ++seq
      return Response.json({ id, modifiedTime: 't' + a.mod })
    }
    return new Response('?', { status: 500 })
  }) as typeof fetch
  return { f, arquivos, pedidos, recusados: () => rejectedTokens }
}

describe('drive', () => {
  it('creates, reads, merges with the local profile and writes only when it changes', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    expect(await drive.read()).toBeNull()
    const site = choose(emptyProfile(), ['ollama'], true)
    const r1 = await syncProfile(drive, site)
    expect(r1.sent).toBe(true)
    const app = choose(emptyProfile(), ['comfyui'], true)
    const r2 = await syncProfile(drive, app)
    expect(r2.received).toBe(true)
    expect(chosenIds(r2.profile).sort()).toEqual(['comfyui', 'ollama'])
    const before = fake.pedidos.length
    const r3 = await syncProfile(drive, r2.profile)
    expect(r3.sent).toBe(false)
    expect(fake.pedidos.slice(before).some((p) => p.startsWith('PATCH'))).toBe(false)
    expect(fake.arquivos.size).toBe(1)
  })

  it('with the stamp of the last sync and the same file listed, a sync stops after one request; a change elsewhere goes on with that listing', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    const r1 = await syncProfile(drive, choose(emptyProfile(), ['ollama'], true))
    expect(r1.stamp).toEqual({ id: r1.id, modifiedTime: expect.stringMatching(/^t\d+$/) })
    let before = fake.pedidos.length
    const r2 = await syncProfile(drive, r1.profile, r1.stamp)
    expect(r2.unchanged).toBe(true)
    expect(r2.stamp).toEqual(r1.stamp)
    expect(fake.pedidos.slice(before)).toEqual(['GET /drive/v3/files'])
    // without a modifiedTime, a stamp never matches
    before = fake.pedidos.length
    expect((await syncProfile(drive, r1.profile, { id: r1.id, modifiedTime: '' })).unchanged).toBeUndefined()
    expect(fake.pedidos.slice(before).length).toBeGreaterThan(1)
    // another device writes: the listing differs, so it downloads (listing only once) and merges
    await createDrive({ token: async () => 'bom', fetch: fake.f }).write(choose(r1.profile, ['comfyui'], true), r1.id)
    before = fake.pedidos.length
    const r3 = await syncProfile(drive, r1.profile, r1.stamp)
    expect(r3.unchanged).toBeUndefined()
    expect(r3.received).toBe(true)
    expect(chosenIds(r3.profile).sort()).toEqual(['comfyui', 'ollama'])
    expect(r3.stamp.modifiedTime).not.toBe(r1.stamp.modifiedTime)
    expect(fake.pedidos.slice(before).filter((p) => p === 'GET /drive/v3/files')).toHaveLength(1)
  })

  it('asks for a new token after a 401', async () => {
    const fake = fakeDrive()
    let n = 0
    const drive = createDrive({ token: async (next) => (next ? 'bom' : n++ === 0 ? 'velho' : 'bom'), fetch: fake.f })
    expect(await drive.read()).toBeNull()
    expect(fake.recusados()).toBe(1)
  })

  it('merges duplicate copies and deletes the extras', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    await drive.write(choose(emptyProfile(), ['a1'], true))
    await drive.write(choose(emptyProfile(), ['b2'], true))
    const read = await drive.read()
    expect(chosenIds(read!.profile).sort()).toEqual(['a1', 'b2'])
    expect(fake.arquivos.size).toBe(1)
    await drive.erase()
    expect(fake.arquivos.size).toBe(0)
  })

  it('reads every listed copy: 6 valid copies collapse into the newest one', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    for (const id of ['a1', 'b2', 'c3', 'd4', 'e5', 'f6']) await drive.write(choose(emptyProfile(), [id], true))
    const read = await drive.read()
    expect(chosenIds(read!.profile).sort()).toEqual(['a1', 'b2', 'c3', 'd4', 'e5', 'f6'])
    expect([...fake.arquivos.keys()]).toEqual(['f6'])
    expect(read!.id).toBe('f6')
  })

  it('a corrupted copy next to a valid one is deleted', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    await drive.write(choose(emptyProfile(), ['a1'], true))
    fake.arquivos.set('ruim', { nome: PROFILE_FILE, corpo: '{nao e json', mod: 99 })
    const read = await drive.read()
    expect(chosenIds(read!.profile)).toEqual(['a1'])
    expect(fake.arquivos.size).toBe(1)
    expect(JSON.parse(fake.arquivos.get(read!.id)!.corpo).escolhas.a1.on).toBe(true)
  })

  it('with every copy corrupted, the sync writes over the newest one instead of creating another', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    fake.arquivos.set('x1', { nome: PROFILE_FILE, corpo: 'lixo', mod: 1 })
    fake.arquivos.set('x2', { nome: PROFILE_FILE, corpo: 'lixo', mod: 2 })
    const local = choose(emptyProfile(), ['a1'], true)
    const r1 = await syncProfile(drive, local)
    expect(r1.id).toBe('x2')
    expect([...fake.arquivos.keys()]).toEqual(['x2'])
    const r2 = await syncProfile(drive, local)
    expect(r2.sent).toBe(false)
    expect([...fake.arquivos.keys()]).toEqual(['x2'])
  })

  it('delete removes every copy, past the page of 10', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    for (let i = 0; i < 12; i++) await drive.write(emptyProfile())
    await drive.erase()
    expect(fake.arquivos.size).toBe(0)
  })
  it('delete also removes the library backups, past the page of 10', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    const store = createBackupStore({ token: async () => 'bom', fetch: fake.f })
    await drive.write(emptyProfile())
    for (let i = 0; i < 11; i++) await store.upload('{}', { device: 'pc-a', computer: 'A', at: `2026-12-0${(i % 9) + 1}` })
    expect(fake.arquivos.size).toBe(12)
    await drive.erase()
    expect(fake.arquivos.size).toBe(0)
  })
})

describe('library backups (createBackupStore)', () => {
  it('uploads with the computer and the date, lists every computer, downloads and deletes', async () => {
    const fake = fakeDrive()
    const store = createBackupStore({ token: async () => 'bom', fetch: fake.f })
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    await drive.write(choose(emptyProfile(), ['a1'], true))
    const a = await store.upload('{"version":1}', { device: 'pc-a', computer: 'Notebook da Ana', at: '2026-12-01T10:00:00.000Z' })
    const b = await store.upload('{"version":1,"b":true}', { device: 'pc-b', computer: 'Desktop', at: '2026-12-02T10:00:00.000Z' })
    expect(fake.arquivos.get(a)).toMatchObject({ nome: BACKUP_FILE, props: { device: 'pc-a', computer: 'Notebook da Ana', at: '2026-12-01T10:00:00.000Z' } })
    const list = await store.list()
    expect(list.map((x) => [x.id, x.device, x.computer, x.at]).sort()).toEqual([
      [a, 'pc-a', 'Notebook da Ana', '2026-12-01T10:00:00.000Z'],
      [b, 'pc-b', 'Desktop', '2026-12-02T10:00:00.000Z'],
    ])
    expect(list.find((x) => x.id === b)!.size).toBe(22)
    expect(await store.download(b)).toBe('{"version":1,"b":true}')
    // The profile never shows as a backup, and the backups never reach the profile.
    expect((await drive.read())!.profile.escolhas.a1!.on).toBe(true)
    await store.remove(a)
    expect(await store.download(a)).toBeNull()
    expect((await store.list()).map((x) => x.id)).toEqual([b])
  })

  it('a copy above 5 MB goes in a resumable upload; up to 5 MB, in one multipart request', async () => {
    const fake = fakeDrive()
    const store = createBackupStore({ token: async () => 'bom', fetch: fake.f })
    const big = JSON.stringify({ version: 1, pad: 'x'.repeat(MULTIPART_MAX) })
    const id = await store.upload(big, { device: 'pc-a', computer: 'A', at: '2026-12-01T10:00:00.000Z' })
    expect(fake.arquivos.get(id)).toMatchObject({ nome: BACKUP_FILE, props: { device: 'pc-a', computer: 'A' } })
    expect(fake.arquivos.get(id)!.corpo).toBe(big)
    expect(fake.pedidos.filter((p) => p.includes('/upload/'))).toEqual(['POST /upload/drive/v3/files', 'PUT /upload/drive/v3/files'])
    fake.pedidos.length = 0
    await store.upload('{"version":1}', { device: 'pc-a', computer: 'A', at: '2026-12-02T10:00:00.000Z' })
    expect(fake.pedidos).toEqual(['POST /upload/drive/v3/files'])
  })

  it('a resumable session on another address gets no token and no content', async () => {
    const seen: string[] = []
    const f = (async (url: string, init: RequestInit = {}) => {
      seen.push(`${init.method || 'GET'} ${url}`)
      return new Response(null, { status: 200, headers: { Location: 'https://example.com/upload/drive/v3/files?upload_id=x' } })
    }) as typeof fetch
    const store = createBackupStore({ token: async () => 'bom', fetch: f })
    await expect(store.upload('x'.repeat(MULTIPART_MAX + 1), { device: 'pc-a', computer: 'A', at: '' })).rejects.toMatchObject({ code: 'google' })
    expect(seen).toHaveLength(1)
  })

  it('a computer name past the Drive limit is cut at a whole character', async () => {
    const fake = fakeDrive()
    const store = createBackupStore({ token: async () => 'bom', fetch: fake.f })
    const id = await store.upload('{}', { device: 'pc-a', computer: 'á'.repeat(80), at: '2026-12-01T10:00:00.000Z' })
    expect(fake.arquivos.get(id)!.props!.computer).toBe('á'.repeat(50))
  })
})