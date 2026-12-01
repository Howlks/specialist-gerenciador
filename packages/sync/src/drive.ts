// The profile in the user's Google Drive, in the app's hidden folder (appDataFolder).
// Only this app sees that folder; the user can delete everything at drive.google.com > Settings > Manage apps.
import { mesclar, mesmoConteudo, normalizarPerfil, type Perfil } from './perfil.ts'
import { ErroConta, URLS, pedir } from './google.ts'

export const ARQUIVO_PERFIL = 'specialist-agent.json'

export interface OpcoesDrive {
  /** Returns a valid access token. With `true`, asks for a new one (after a 401). */
  token: (forcarNovo?: boolean) => Promise<string>
  fetch?: typeof fetch
}

export interface ArquivoPerfil {
  id: string
  perfil: Perfil
}

export interface Drive {
  /** Reads the profile. If there are duplicate copies (two devices creating at the same time), merges them all. */
  ler(): Promise<ArquivoPerfil | null>
  /** Writes and returns the file id. Without an id, creates it. */
  gravar(perfil: Perfil, id?: string | null): Promise<string>
  /** Deletes the profile from Drive ("Apagar meus dados" button). */
  apagar(): Promise<void>
}

interface ItemLista {
  id: string
  modifiedTime?: string
}

export function criarDrive(op: OpcoesDrive): Drive {
  const f = op.fetch || globalThis.fetch

  async function chamar(url: string, init: RequestInit = {}, tentativa = 0): Promise<Response> {
    const token = await op.token(tentativa > 0)
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${token}`)
    const r = await pedir(f, url, { ...init, headers })
    if (r.status === 401 && tentativa === 0) return chamar(url, init, 1)
    if (r.status === 401) throw new ErroConta('sem-login', 'o Google recusou o acesso', 401)
    if (r.status === 403) {
      const motivo = await r.text().catch(() => '')
      if (/insufficient|scope|permission/i.test(motivo)) throw new ErroConta('negado', 'sem permissão para a pasta do app no Drive', 403)
      throw new ErroConta('google', 'o Drive limitou o acesso, tente de novo em instantes', 403)
    }
    if (!r.ok && r.status !== 404) throw new ErroConta('google', `o Drive respondeu ${r.status}`, r.status)
    return r
  }

  async function listar(): Promise<ItemLista[]> {
    const q = new URLSearchParams({
      spaces: 'appDataFolder',
      q: `name = '${ARQUIVO_PERFIL}' and trashed = false`,
      fields: 'files(id,modifiedTime)',
      orderBy: 'modifiedTime desc',
      pageSize: '10',
    })
    const r = await chamar(`${URLS.arquivos}?${q}`)
    const d = (await r.json()) as { files?: ItemLista[] }
    return (d.files || []).filter((x) => x && typeof x.id === 'string')
  }

  async function baixar(id: string): Promise<Perfil | null> {
    const r = await chamar(`${URLS.arquivos}/${encodeURIComponent(id)}?alt=media`)
    if (r.status === 404) return null
    const texto = await r.text()
    try {
      return normalizarPerfil(JSON.parse(texto))
    } catch {
      return null
    }
  }

  async function remover(id: string) {
    await chamar(`${URLS.arquivos}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  }

  async function gravar(perfil: Perfil, id?: string | null): Promise<string> {
    const corpo = JSON.stringify(perfil)
    if (id) {
      const r = await chamar(`${URLS.envio}/${encodeURIComponent(id)}?uploadType=media&fields=id`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: corpo,
      })
      if (r.status !== 404) return ((await r.json()) as { id: string }).id
    }
    const limite = 'sa' + Math.random().toString(36).slice(2)
    const meta = JSON.stringify({ name: ARQUIVO_PERFIL, parents: ['appDataFolder'], mimeType: 'application/json' })
    const multi =
      `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
      `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${corpo}\r\n--${limite}--`
    const r = await chamar(`${URLS.envio}?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
      body: multi,
    })
    return ((await r.json()) as { id: string }).id
  }

  async function ler(): Promise<ArquivoPerfil | null> {
    const lista = await listar()
    let atual: ArquivoPerfil | null = null
    const lidos: string[] = []
    for (const item of lista.slice(0, 5)) {
      const perfil = await baixar(item.id)
      if (!perfil) continue
      lidos.push(item.id)
      atual = atual ? { id: atual.id, perfil: mesclar(atual.perfil, perfil) } : { id: item.id, perfil }
    }
    if (atual && lidos.length > 1) {
      // Duplicate copies: writes the merge to the most recent one and deletes the others.
      await gravar(atual.perfil, atual.id)
      for (const id of lidos.slice(1)) await remover(id).catch(() => undefined)
    }
    return atual
  }

  async function apagar() {
    for (const item of await listar()) await remover(item.id)
  }

  return { ler, gravar, apagar }
}

export interface ResultadoSync {
  /** The merged profile, which site and app start using. */
  perfil: Perfil
  id: string
  /** Drive received changes from this device. */
  enviado: boolean
  /** Changes arrived from another device. */
  recebido: boolean
}

/** Reads Drive, merges with the local profile and writes if something changed. */
export async function sincronizar(drive: Drive, local: Perfil): Promise<ResultadoSync> {
  const remoto = await drive.ler()
  if (!remoto) {
    const id = await drive.gravar(local)
    return { perfil: local, id, enviado: true, recebido: false }
  }
  const junto = mesclar(local, remoto.perfil)
  const enviado = !mesmoConteudo(junto, remoto.perfil)
  const id = enviado ? await drive.gravar(junto, remoto.id) : remoto.id
  return { perfil: junto, id, enviado, recebido: !mesmoConteudo(junto, local) }
}
