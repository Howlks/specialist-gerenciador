import { describe, expect, it } from 'vitest'
import { PROFILE_FILE, createDrive, syncProfile } from '../src/drive.ts'
import { choose, chosenIds, emptyProfile } from '../src/profile.ts'

// Fake in-memory Drive that understands the requests the module makes.
function fakeDrive() {
  const arquivos = new Map<string, { nome: string; corpo: string; mod: number }>()
  let seq = 0
  let rejectedTokens = 0
  const pedidos: string[] = []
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
      const files = [...arquivos.entries()].filter(([, a]) => a.nome === PROFILE_FILE).sort((a, b) => b[1].mod - a[1].mod).slice(0, pageSize).map(([id]) => ({ id }))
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
    if (u.pathname === '/upload/drive/v3/files' && method === 'POST') {
      const body = String(init.body)
      const parts = body.split(/\r\n\r\n/)
      const meta = JSON.parse(parts[1]!.split('\r\n')[0]!)
      const content = parts[2]!.split('\r\n--')[0]!
      const next = 'f' + ++seq
      arquivos.set(next, { nome: meta.name, corpo: content, mod: seq })
      return Response.json({ id: next })
    }
    if (u.pathname.startsWith('/upload/drive/v3/files/') && method === 'PATCH') {
      const a = arquivos.get(id)
      if (!a) return new Response('', { status: 404 })
      a.corpo = String(init.body)
      a.mod = ++seq
      return Response.json({ id })
    }
    return new Response('?', { status: 500 })
  }) as typeof fetch
  return { f, arquivos, pedidos, recusados: () => rejectedTokens }
}

describe('drive', () => {
  it('creates, reads, merges with the local profile and writes only when it changes', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    expect(await drive.ler()).toBeNull()
    const site = choose(emptyProfile(), ['ollama'], true)
    const r1 = await syncProfile(drive, site)
    expect(r1.enviado).toBe(true)
    const app = choose(emptyProfile(), ['comfyui'], true)
    const r2 = await syncProfile(drive, app)
    expect(r2.recebido).toBe(true)
    expect(chosenIds(r2.perfil).sort()).toEqual(['comfyui', 'ollama'])
    const before = fake.pedidos.length
    const r3 = await syncProfile(drive, r2.perfil)
    expect(r3.enviado).toBe(false)
    expect(fake.pedidos.slice(before).some((p) => p.startsWith('PATCH'))).toBe(false)
    expect(fake.arquivos.size).toBe(1)
  })

  it('asks for a new token after a 401', async () => {
    const fake = fakeDrive()
    let n = 0
    const drive = createDrive({ token: async (next) => (next ? 'bom' : n++ === 0 ? 'velho' : 'bom'), fetch: fake.f })
    expect(await drive.ler()).toBeNull()
    expect(fake.recusados()).toBe(1)
  })

  it('merges duplicate copies and deletes the extras', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    await drive.gravar(choose(emptyProfile(), ['a1'], true))
    await drive.gravar(choose(emptyProfile(), ['b2'], true))
    const read = await drive.ler()
    expect(chosenIds(read!.perfil).sort()).toEqual(['a1', 'b2'])
    expect(fake.arquivos.size).toBe(1)
    await drive.apagar()
    expect(fake.arquivos.size).toBe(0)
  })

  it('reads every listed copy: 6 valid copies collapse into the newest one', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    for (const id of ['a1', 'b2', 'c3', 'd4', 'e5', 'f6']) await drive.gravar(choose(emptyProfile(), [id], true))
    const read = await drive.ler()
    expect(chosenIds(read!.perfil).sort()).toEqual(['a1', 'b2', 'c3', 'd4', 'e5', 'f6'])
    expect([...fake.arquivos.keys()]).toEqual(['f6'])
    expect(read!.id).toBe('f6')
  })

  it('a corrupted copy next to a valid one is deleted', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    await drive.gravar(choose(emptyProfile(), ['a1'], true))
    fake.arquivos.set('ruim', { nome: PROFILE_FILE, corpo: '{nao e json', mod: 99 })
    const read = await drive.ler()
    expect(chosenIds(read!.perfil)).toEqual(['a1'])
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
    expect(r2.enviado).toBe(false)
    expect([...fake.arquivos.keys()]).toEqual(['x2'])
  })

  it('delete removes every copy, past the page of 10', async () => {
    const fake = fakeDrive()
    const drive = createDrive({ token: async () => 'bom', fetch: fake.f })
    for (let i = 0; i < 12; i++) await drive.gravar(emptyProfile())
    await drive.apagar()
    expect(fake.arquivos.size).toBe(0)
  })
})
