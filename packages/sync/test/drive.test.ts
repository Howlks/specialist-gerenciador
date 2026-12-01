import { describe, expect, it } from 'vitest'
import { ARQUIVO_PERFIL, criarDrive, sincronizar } from '../src/drive.ts'
import { escolher, escolhidos, perfilVazio } from '../src/perfil.ts'

// Fake in-memory Drive that understands the requests the module makes.
function driveFalso() {
  const arquivos = new Map<string, { nome: string; corpo: string; mod: number }>()
  let seq = 0
  let tokensRecusados = 0
  const pedidos: string[] = []
  const f = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url)
    const metodo = init.method || 'GET'
    pedidos.push(`${metodo} ${u.pathname}`)
    const auth = new Headers(init.headers).get('Authorization')
    if (auth === 'Bearer velho') {
      tokensRecusados++
      return new Response('{}', { status: 401 })
    }
    const id = u.pathname.split('/').pop()!
    if (u.pathname === '/drive/v3/files' && metodo === 'GET') {
      const files = [...arquivos.entries()].filter(([, a]) => a.nome === ARQUIVO_PERFIL).sort((a, b) => b[1].mod - a[1].mod).map(([id]) => ({ id }))
      return Response.json({ files })
    }
    if (u.pathname.startsWith('/drive/v3/files/') && metodo === 'GET') {
      const a = arquivos.get(id)
      return a ? new Response(a.corpo) : new Response('', { status: 404 })
    }
    if (u.pathname.startsWith('/drive/v3/files/') && metodo === 'DELETE') {
      arquivos.delete(id)
      return new Response(null, { status: 204 })
    }
    if (u.pathname === '/upload/drive/v3/files' && metodo === 'POST') {
      const corpo = String(init.body)
      const partes = corpo.split(/\r\n\r\n/)
      const meta = JSON.parse(partes[1]!.split('\r\n')[0]!)
      const conteudo = partes[2]!.split('\r\n--')[0]!
      const novo = 'f' + ++seq
      arquivos.set(novo, { nome: meta.name, corpo: conteudo, mod: seq })
      return Response.json({ id: novo })
    }
    if (u.pathname.startsWith('/upload/drive/v3/files/') && metodo === 'PATCH') {
      const a = arquivos.get(id)
      if (!a) return new Response('', { status: 404 })
      a.corpo = String(init.body)
      a.mod = ++seq
      return Response.json({ id })
    }
    return new Response('?', { status: 500 })
  }) as typeof fetch
  return { f, arquivos, pedidos, recusados: () => tokensRecusados }
}

describe('drive', () => {
  it('cria, lê, junta com o local e só grava quando muda', async () => {
    const falso = driveFalso()
    const drive = criarDrive({ token: async () => 'bom', fetch: falso.f })
    expect(await drive.ler()).toBeNull()
    const site = escolher(perfilVazio(), ['ollama'], true)
    const r1 = await sincronizar(drive, site)
    expect(r1.enviado).toBe(true)
    const app = escolher(perfilVazio(), ['comfyui'], true)
    const r2 = await sincronizar(drive, app)
    expect(r2.recebido).toBe(true)
    expect(escolhidos(r2.perfil).sort()).toEqual(['comfyui', 'ollama'])
    const antes = falso.pedidos.length
    const r3 = await sincronizar(drive, r2.perfil)
    expect(r3.enviado).toBe(false)
    expect(falso.pedidos.slice(antes).some((p) => p.startsWith('PATCH'))).toBe(false)
    expect(falso.arquivos.size).toBe(1)
  })

  it('pede token novo depois de um 401', async () => {
    const falso = driveFalso()
    let n = 0
    const drive = criarDrive({ token: async (novo) => (novo ? 'bom' : n++ === 0 ? 'velho' : 'bom'), fetch: falso.f })
    expect(await drive.ler()).toBeNull()
    expect(falso.recusados()).toBe(1)
  })

  it('junta cópias repetidas e apaga as sobras', async () => {
    const falso = driveFalso()
    const drive = criarDrive({ token: async () => 'bom', fetch: falso.f })
    await drive.gravar(escolher(perfilVazio(), ['a1'], true))
    await drive.gravar(escolher(perfilVazio(), ['b2'], true))
    const lido = await drive.ler()
    expect(escolhidos(lido!.perfil).sort()).toEqual(['a1', 'b2'])
    expect(falso.arquivos.size).toBe(1)
    await drive.apagar()
    expect(falso.arquivos.size).toBe(0)
  })
})
