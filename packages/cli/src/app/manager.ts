// O app gerenciador: onde ele fica instalado, de onde baixar o instalador e como conferir o arquivo.
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { OS } from '@specialist-agent/core/types'

export const FEED_URL = 'https://specialistagent.com.br/app.json'
export const RELEASES_URL = 'https://github.com/HerbertJulio/specialist-agent/releases'
const NOME = 'Specialist Agent'

type Env = Record<string, string | undefined>

export interface AppFeed {
  versao: string
  /** win, mac (chip Apple), macIntel e linux */
  downloads: Partial<Record<OS | 'macIntel', string>>
  /** ID do produto na Microsoft Store, quando o app já está lá. */
  lojaWindows: string
}

/** Só aceita instaladores publicados nas Releases do GitHub, por https. */
export function urlConfiavel(url: unknown): url is string {
  try {
    const u = new URL(String(url))
    return u.protocol === 'https:' && u.hostname === 'github.com' && /\/releases\/download\//.test(u.pathname)
  } catch {
    return false
  }
}

/** Lê o app.json do site (versão do app e links dos instaladores). */
export async function lerFeed(url: string = FEED_URL, f: typeof fetch = globalThis.fetch): Promise<AppFeed> {
  const r = await f(url, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json' } })
  if (!r.ok) throw new Error(`o site respondeu ${r.status}`)
  const d = (await r.json()) as { app?: { versao?: unknown; downloads?: Record<string, unknown>; loja?: { windows?: unknown } } }
  const downloads: AppFeed['downloads'] = {}
  for (const os of ['win', 'mac', 'macIntel', 'linux'] as const) {
    const link = d.app?.downloads?.[os]
    if (urlConfiavel(link)) downloads[os] = link
  }
  const loja = String(d.app?.loja?.windows ?? '').toUpperCase()
  return { versao: typeof d.app?.versao === 'string' ? d.app.versao : '', downloads, lojaWindows: /^[0-9A-Z]{12}$/.test(loja) ? loja : '' }
}

/** O instalador para este computador: no Mac com Intel, o .dmg x64. */
export function instaladorPara(feed: AppFeed, os: OS, arch: string): string | undefined {
  if (os === 'mac' && arch === 'x64' && feed.downloads.macIntel) return feed.downloads.macIntel
  return feed.downloads[os]
}

export const linkLoja = (id: string) => ({ app: `ms-windows-store://pdp/?productid=${id}`, web: `https://apps.microsoft.com/detail/${id}` })

/** Lugares onde o instalador costuma deixar o app. */
export function appCandidates(os: OS, env: Env, home: string): string[] {
  if (os === 'win') {
    const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
    const programas = env.ProgramFiles || 'C:\\Program Files'
    return [join(local, 'Programs', NOME, `${NOME}.exe`), join(local, 'Programs', 'specialist-agent-app', `${NOME}.exe`), join(programas, NOME, `${NOME}.exe`)]
  }
  if (os === 'mac') return [`/Applications/${NOME}.app`, join(home, 'Applications', `${NOME}.app`)]
  return [join(home, 'Applications')]
}

/** Caminho do app instalado, ou null. No Linux, o AppImage mais novo em ~/Applications. */
export function findInstalledApp(os: OS, env: Env, home: string, fs = { existsSync, readdirSync }): string | null {
  const lista = appCandidates(os, env, home)
  if (os !== 'linux') return lista.find((p) => fs.existsSync(p)) || null
  const pasta = lista[0]!
  if (!fs.existsSync(pasta)) return null
  const imagens = (fs.readdirSync(pasta) as string[]).filter((n) => /^Specialist-Agent-.*\.AppImage$/.test(n)).sort()
  return imagens.length ? join(pasta, imagens[imagens.length - 1]!) : null
}

/** Pasta onde salvar o instalador: Downloads (Windows e Mac) ou ~/Applications (Linux, onde o AppImage é o próprio app). */
export function downloadDir(os: OS, home: string, tmp: string, exists = existsSync): string {
  if (os === 'linux') return join(home, 'Applications')
  const downloads = join(home, 'Downloads')
  return exists(downloads) ? downloads : tmp
}

/** O latest*.yml que o electron-builder publica junto com cada instalador. */
export const ymlDe = (os: OS) => (os === 'win' ? 'latest.yml' : os === 'mac' ? 'latest-mac.yml' : 'latest-linux.yml')

/** Lê o sha512 de um arquivo no latest*.yml (formato do electron-builder). */
export function sha512DoYml(yml: string, arquivo: string): string | null {
  const linhas = yml.split(/\r?\n/)
  for (let i = 0; i < linhas.length; i++) {
    const url = linhas[i]!.match(/^\s*-?\s*(?:url|path):\s*['"]?([^'"\s]+)['"]?\s*$/)
    if (!url || url[1] !== arquivo) continue
    for (let j = i + 1; j < Math.min(linhas.length, i + 4); j++) {
      const sha = linhas[j]!.match(/^\s*sha512:\s*['"]?([A-Za-z0-9+/=]+)['"]?\s*$/)
      if (sha) return sha[1]!
    }
  }
  return null
}

/** Busca o sha512 esperado do instalador. Sem o yml (ou sem internet), devolve null. */
export async function hashEsperado(urlInstalador: string, os: OS, f: typeof fetch = globalThis.fetch): Promise<string | null> {
  try {
    const u = new URL(urlInstalador)
    const arquivo = decodeURIComponent(u.pathname.split('/').pop() || '')
    u.pathname = u.pathname.replace(/[^/]+$/, ymlDe(os))
    const r = await f(u.href, { signal: AbortSignal.timeout(15000) })
    return r.ok ? sha512DoYml(await r.text(), arquivo) : null
  } catch {
    return null
  }
}

export interface Baixado {
  caminho: string
  bytes: number
  sha512: string
}

/** Baixa por https para um .part, calcula o sha512 no caminho e só então dá o nome final. */
export async function baixar(url: string, destino: string, { fetch: f = globalThis.fetch, progresso }: { fetch?: typeof fetch; progresso?: (feito: number, total: number) => void } = {}): Promise<Baixado> {
  const r = await f(url, { redirect: 'follow' })
  if (!r.ok || !r.body) throw new Error(`o download respondeu ${r.status}`)
  if (r.url && !r.url.startsWith('https:')) throw new Error('o download saiu do https')
  const total = Number(r.headers.get('content-length')) || 0
  const hash = createHash('sha512')
  let feito = 0
  const parcial = destino + '.part'
  const corpo = Readable.fromWeb(r.body as import('node:stream/web').ReadableStream<Uint8Array>)
  corpo.on('data', (pedaco: Buffer) => {
    hash.update(pedaco)
    feito += pedaco.length
    progresso?.(feito, total)
  })
  try {
    await pipeline(corpo, createWriteStream(parcial))
  } catch (e) {
    rmSync(parcial, { force: true })
    throw e
  }
  if (total && statSync(parcial).size !== total) {
    rmSync(parcial, { force: true })
    throw new Error('o download veio incompleto')
  }
  renameSync(parcial, destino)
  return { caminho: destino, bytes: feito, sha512: hash.digest('base64') }
}
