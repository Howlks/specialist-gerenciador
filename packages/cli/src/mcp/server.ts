// MCP server over stdin/stdout (JSON-RPC, one message per line). Errors go to stderr.
import { homedir } from 'node:os'
import { createInterface } from 'node:readline'
import { currentOS } from '@specialist-agent/core/hardware'
import type { Ai } from 'specialist-context'
import { loadCliCatalog } from '../context.ts'
import { aiOfClient } from '../context-controller.ts'
import { legacyRouterVisible } from './legacy-tools.ts'
import { createTools, toolList, prune, type Tools } from './tools.ts'

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05']

export interface RpcMessage {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: { protocolVersion?: string; name?: string; arguments?: Record<string, unknown>; clientInfo?: { name?: string } }
}

export interface McpOptions {
  /** Short descriptions and responses without whitespace or empty fields: fewer tokens. */
  compact?: boolean
  /** Receives the client name (claude-code, cursor-vscode, codex-mcp-client) in initialize. */
  client?: (name: string | undefined) => void
  /** A router that names the 3.2.0 tool names is visible to the client's AI: tools/list also shows those names (legacy-tools.ts). */
  legacyTools?: () => boolean
}

type RpcReply = { jsonrpc: '2.0'; id: RpcMessage['id']; result?: unknown; error?: { code: number; message: string } }

/** Answers a JSON-RPC message. Returns null for notifications. */
export async function handleMessage(msg: RpcMessage, tools: Tools, version: string, options: McpOptions = {}): Promise<RpcReply | null> {
  // A JSON line that is not an object (null, number, list) gets an error and does not bring the connector down.
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }
  const reply = (result: unknown): RpcReply | null => (msg.id === undefined ? null : { jsonrpc: '2.0', id: msg.id, result })
  const error = (code: number, message: string): RpcReply | null => (msg.id === undefined ? null : { jsonrpc: '2.0', id: msg.id, error: { code, message } })
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion
      options.client?.(msg.params?.clientInfo?.name)
      return reply({ protocolVersion: asked && PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0], capabilities: { tools: {} }, serverInfo: { name: 'specialist-agent', version } })
    }
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({ tools: toolList(!!options.compact, !!options.legacyTools?.()) })
    case 'tools/call': {
      const name = msg.params?.name || ''
      const fn = Object.hasOwn(tools, name) ? tools[name] : undefined
      if (!fn) return error(-32602, `Unknown tool: ${name}`)
      try {
        const out = await fn(msg.params?.arguments || {})
        const text = options.compact ? JSON.stringify(prune(out)) : JSON.stringify(out, null, 2)
        return reply({ content: [{ type: 'text', text }], isError: !!(out && out.error) })
      } catch (e) {
        return reply({ content: [{ type: 'text', text: 'Error: ' + (e instanceof Error ? e.message : String(e)) }], isError: true })
      }
    }
    default:
      return error(-32601, `Method not found: ${msg.method}`)
  }
}

export async function runMcp(version: string, { compacto: compact = false }: { compacto?: boolean } = {}): Promise<number> {
  const { catalog } = loadCliCatalog()
  let ai: Ai | null = null
  const tools = createTools({ catalog, ai: () => ai })
  const environment = { home: homedir(), project: process.cwd(), env: process.env, os: currentOS(process.platform) }
  const options: McpOptions = { compact, client: (name) => (ai = aiOfClient(name)), legacyTools: () => legacyRouterVisible(ai, environment) }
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
    void handleMessage(msg, tools, version, options)
      .then((out) => {
        if (out) process.stdout.write(JSON.stringify(out) + '\n')
      })
      .catch((e) => process.stderr.write(`specialist-agent mcp: ${e instanceof Error ? e.message : String(e)}\n`))
  })
  await new Promise((resolve) => rl.on('close', resolve))
  return 0
}
