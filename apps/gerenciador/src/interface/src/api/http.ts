// A janela fala com o agente local pelo próprio endereço (127.0.0.1): cada chamada é um POST e os eventos chegam por SSE.
// O código da sessão vai sozinho no cookie (HttpOnly): o JavaScript da janela nunca vê o código.
import { CALLS, EVENTS, type SaApi, type SaEvent, type SaEvents } from '../../../shared/api'
import type { OpenTarget } from '../../../shared/types'

export type CodigoErro = 'sem-agente' | 'sem-sessao' | 'erro'

export class ErroAgente extends Error {
  readonly codigo: CodigoErro
  constructor(codigo: CodigoErro, mensagem?: string) {
    super(mensagem || codigo)
    this.codigo = codigo
    this.name = 'ErroAgente'
  }
}

/** A conexão com o agente caiu (true) ou voltou (false): a janela mostra um aviso. */
export const EVENTO_CONEXAO = 'sa:conexao'

/** Copia pelo navegador; sem permissão, usa o jeito antigo (seleção + copiar). */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = texto
    area.setAttribute('readonly', '')
    area.style.position = 'absolute'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    return ok
  }
}

export function criarApiHttp(base = ''): SaApi {
  const ouvintes = new Map<SaEvent, Set<(dados: unknown) => void>>()
  let fonte: EventSource | null = null
  let caiu = false

  async function chamar(nome: string, args: unknown[]) {
    let r: Response
    try {
      r = await fetch(`${base}/api/chamar/${nome}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args), credentials: 'same-origin' })
    } catch {
      throw new ErroAgente('sem-agente')
    }
    if (r.status === 401) throw new ErroAgente('sem-sessao')
    const j = (await r.json().catch(() => null)) as { ok?: boolean; valor?: unknown; erro?: string } | null
    if (!r.ok || !j?.ok) throw new ErroAgente('erro', j?.erro)
    return j.valor
  }

  function conectar() {
    if (fonte) return
    fonte = new EventSource(`${base}/api/eventos`)
    // Voltou depois de cair (o agente reiniciou ou atualizou): recarrega para pegar tudo de novo.
    fonte.addEventListener('pronto', () => {
      if (caiu) location.reload()
    })
    fonte.addEventListener('error', () => {
      if (caiu) return
      caiu = true
      window.dispatchEvent(new CustomEvent(EVENTO_CONEXAO, { detail: true }))
    })
    for (const ev of EVENTS) {
      fonte.addEventListener(ev, (e) => {
        let dados: unknown
        try {
          dados = JSON.parse((e as MessageEvent).data)
        } catch {
          return
        }
        ouvintes.get(ev)?.forEach((fn) => fn(dados))
      })
    }
  }

  const chamadas = Object.fromEntries(CALLS.map((nome) => [nome, (...args: unknown[]) => chamar(nome, args)])) as Record<string, (...a: unknown[]) => Promise<unknown>>
  // Copiar e abrir links são da própria janela (o navegador cuida); pastas o agente abre no sistema.
  chamadas.copy = (texto) => copiarTexto(String(texto ?? ''))
  chamadas.open = async (alvo) => {
    const t = alvo as OpenTarget
    if ('url' in t) {
      window.open(t.url, '_blank', 'noopener,noreferrer')
      return true
    }
    return chamar('open', [t])
  }

  return {
    ...chamadas,
    on<E extends SaEvent>(ev: E, fn: (dados: SaEvents[E]) => void) {
      conectar()
      const lista = ouvintes.get(ev) || new Set()
      lista.add(fn as (d: unknown) => void)
      ouvintes.set(ev, lista)
      return () => {
        lista.delete(fn as (d: unknown) => void)
      }
    },
  } as unknown as SaApi
}
