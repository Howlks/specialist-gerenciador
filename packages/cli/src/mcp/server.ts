// MCP server over stdin/stdout (JSON-RPC, one message per line). Errors go to stderr.
import { createInterface } from 'node:readline'
import type { IA } from '@specialist-agent/core/controlador/tipos'
import { loadCliCatalog } from '../context.ts'
import { iaDoCliente } from '../controlador.ts'
import { createTools, listaDeFerramentas, podar, type Tools } from './tools.ts'

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05']

export interface RpcMessage {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: { protocolVersion?: string; name?: string; arguments?: Record<string, unknown>; clientInfo?: { name?: string } }
}

export interface OpcoesMcp {
  /** Short descriptions and responses without whitespace or empty fields: fewer tokens. */
  compacto?: boolean
  /** Receives the client name (claude-code, cursor-vscode, codex-mcp-client) in initialize. */
  cliente?: (nome: string | undefined) => void
}

type RpcReply = { jsonrpc: '2.0'; id: RpcMessage['id']; result?: unknown; error?: { code: number; message: string } }

/** Answers a JSON-RPC message. Returns null for notifications. */
export async function handleMessage(msg: RpcMessage, tools: Tools, version: string, opcoes: OpcoesMcp = {}): Promise<RpcReply | null> {
  // A JSON line that is not an object (null, number, list) gets an error and does not bring the connector down.
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }
  const reply = (result: unknown): RpcReply | null => (msg.id === undefined ? null : { jsonrpc: '2.0', id: msg.id, result })
  const error = (code: number, message: string): RpcReply | null => (msg.id === undefined ? null : { jsonrpc: '2.0', id: msg.id, error: { code, message } })
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion
      opcoes.cliente?.(msg.params?.clientInfo?.name)
      return reply({ protocolVersion: asked && PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0], capabilities: { tools: {} }, serverInfo: { name: 'specialist-agent', version } })
    }
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({ tools: listaDeFerramentas(!!opcoes.compacto) })
    case 'tools/call': {
      const name = msg.params?.name || ''
      const fn = tools[name]
      if (!fn) return error(-32602, `Unknown tool: ${name}`)
      try {
        const out = await fn(msg.params?.arguments || {})
        const text = opcoes.compacto ? JSON.stringify(podar(out)) : JSON.stringify(out, null, 2)
        return reply({ content: [{ type: 'text', text }], isError: !!(out && out.error) })
      } catch (e) {
        return reply({ content: [{ type: 'text', text: 'Error: ' + (e instanceof Error ? e.message : String(e)) }], isError: true })
      }
    }
    default:
      return error(-32601, `Method not found: ${msg.method}`)
  }
}

export async function runMcp(version: string, { compacto = false }: { compacto?: boolean } = {}): Promise<number> {
  const { catalog } = loadCliCatalog()
  let ia: IA | null = null
  const tools = createTools({ catalog, ia: () => ia })
  const opcoes: OpcoesMcp = { compacto, cliente: (nome) => (ia = iaDoCliente(nome)) }
  const rl = createInterface({ input: process.stdin })
  rl.on('line', (line) => {
    if (!line.trim()) return
    let msg: RpcMessage
    try {
      msg = JSON.parse(line) as RpcMessage
    } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n')
      return
    }
    void handleMessage(msg, tools, version, opcoes)
      .then((out) => {
        if (out) process.stdout.write(JSON.stringify(out) + '\n')
      })
      .catch((e) => process.stderr.write(`specialist-agent mcp: ${e instanceof Error ? e.message : String(e)}\n`))
  })
  await new Promise((resolve) => rl.on('close', resolve))
  return 0
}
