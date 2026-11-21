// O controlador de contexto no terminal e no conector MCP: a pasta do usuário, o projeto aberto e o catálogo.
import { homedir } from 'node:os'
import { criarControlador, type Controlador } from '@specialist-agent/core/node/controlador/controlador'
import { IAS, type IA } from '@specialist-agent/core/controlador/tipos'
import type { Catalog } from '@specialist-agent/core/types'
import { UsageError } from './args.ts'
import { loadCliCatalog } from './context.ts'

export function abrirControlador(): Controlador {
  let catalog: Catalog | null = null
  try {
    catalog = loadCliCatalog().catalog
  } catch {
    // sem catálogo, os perfis usam só as palavras
  }
  return criarControlador({ home: homedir(), projeto: process.cwd(), catalog })
}

/** --ia claude | cursor | codex | todas */
export function lerIa(valor: string | undefined): IA | 'todas' | undefined {
  if (valor === undefined) return undefined
  const v = valor.toLowerCase().replace(/^claude-?code$/, 'claude')
  if (v === 'todas' || v === 'all') return 'todas'
  if ((IAS as readonly string[]).includes(v)) return v as IA
  throw new UsageError(`IA desconhecida: ${valor}. Use claude, cursor, codex ou todas.`)
}

/** A IA de um cliente MCP pelo nome que ele manda no initialize (claude-code, cursor-vscode, codex-mcp-client). */
export function iaDoCliente(nome: string | undefined): IA {
  const n = String(nome || '').toLowerCase()
  if (n.includes('cursor')) return 'cursor'
  if (n.includes('codex')) return 'codex'
  return 'claude'
}
