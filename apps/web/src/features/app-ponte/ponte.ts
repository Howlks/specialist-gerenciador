// Ponte com o app para o computador: o app roda um servidor em 127.0.0.1 (portas 47821 a 47824).
// O site só procura sozinho se a pessoa já conectou antes, e só na porta que funcionou da última vez,
// para não encher o console de erros quando o app está fechado. O botão "Conectar" testa as quatro portas.
export type StatusInstalado = 'atualizado' | 'atualizar' | 'descontinuado' | 'parado' | 'desconhecido'

export interface InstaladoApp {
  status: StatusInstalado | string
  ativo: boolean
  versao: string
}

export interface InfoApp {
  app?: string
  versao?: string
}

export const PORTA_PADRAO = 47821
export const portasDoApp = (base: number) => {
  const b = Number(base) || PORTA_PADRAO
  return [b, b + 1, b + 2, b + 3]
}
export const enderecoApp = (porta: number) => `http://127.0.0.1:${porta}`

/** A ponte só existe num endereço http(s) de verdade (nunca em file:// ou numa prévia). */
export function ponteLiberada(): boolean {
  try {
    return typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && typeof fetch === 'function'
  } catch {
    return false
  }
}

export async function lerJSON(url: string, ms: number, f: typeof fetch = fetch, init?: RequestInit): Promise<unknown> {
  const c = new AbortController()
  const tempo = setTimeout(() => c.abort(), ms)
  try {
    const r = await f(url, { cache: 'no-store', signal: c.signal, ...init })
    if (!r.ok) throw Object.assign(new Error(`http ${r.status}`), { status: r.status })
    return await r.json()
  } finally {
    clearTimeout(tempo)
  }
}

export async function acharApp(portas: number[], primeira: number, todas: boolean, f: typeof fetch = fetch): Promise<{ porta: number; info: InfoApp } | null> {
  const inicio = portas.includes(primeira) ? primeira : portas[0]
  const lista = todas ? [inicio, ...portas.filter((p) => p !== inicio)] : [inicio]
  for (const p of lista) {
    try {
      const j = (await lerJSON(`${enderecoApp(p)}/v1/ping`, 900, f)) as InfoApp | null
      if (j && j.app === 'specialist-agent') return { porta: p, info: j }
    } catch {
      // essa porta não respondeu
    }
  }
  return null
}

/** O que o app diz que está instalado, só com ids do catálogo. */
export function lerInstalados(j: unknown, existe: (id: string) => boolean): Record<string, InstaladoApp> {
  const lista = (j && typeof j === 'object' && Array.isArray((j as { instalados?: unknown }).instalados) ? (j as { instalados: unknown[] }).instalados : []) as Record<string, unknown>[]
  const itens: Record<string, InstaladoApp> = {}
  for (const x of lista) {
    if (!x || typeof x.id !== 'string' || !existe(x.id)) continue
    itens[x.id] = {
      status: typeof x.status === 'string' ? x.status : 'desconhecido',
      ativo: x.ativo !== false,
      versao: typeof x.versao === 'string' ? x.versao.slice(0, 40) : '',
    }
  }
  return itens
}

export type ResultadoPlano = 'ok' | 'proibido' | 'falha'

export async function enviarPlano(porta: number, ids: string[], f: typeof fetch = fetch): Promise<ResultadoPlano> {
  const c = new AbortController()
  const tempo = setTimeout(() => c.abort(), 5000)
  try {
    const r = await f(`${enderecoApp(porta)}/v1/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, origem: 'site' }),
      cache: 'no-store',
      signal: c.signal,
    })
    if (r.status === 403) return 'proibido'
    const j = (await r.json().catch(() => null)) as { ok?: boolean } | null
    return r.ok && j?.ok === true ? 'ok' : 'falha'
  } catch {
    return 'falha'
  } finally {
    clearTimeout(tempo)
  }
}
