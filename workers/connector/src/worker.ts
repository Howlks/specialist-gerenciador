// The hosted connector (docs/specs/core/hosted-connector.md): MCP over Streamable HTTP at /mcp, with no sign-in, no
// session and no record of who asks what. It uses only what a Worker has, so the same code runs in Node (node.ts).
import type { Lang } from '../../../packages/core/src/mcp-catalog.ts'
import { hostedTools, TOOL_LIST, type ToolData } from './tools.ts'

/** The versions with an `initialize` handshake. A client of a later one falls back to it on the plain 400 below. */
export const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26']
export const MAX_BODY = 65_536

const INSTRUCTIONS =
  'Specialist Agent is a free, open source catalog of skills, plugins, MCP connectors, mods and apps for AI agents, each with an automatic security analysis. Use search_catalog or search to find projects, get_item or fetch for details, list_packs for ready-made packs, and find_skills with load_skill to read a public skill. This connector only reads: it installs nothing. Tell the user about risk warnings before suggesting an install.'

export interface Env {
  ASSETS?: { fetch: (request: Request) => Promise<Response> }
  LIMITER?: { limit: (o: { key: string }) => Promise<{ success: boolean }> }
}

export interface ConnectorOptions extends Omit<ToolData, 'readSkill'> {
  version: string
  /** Where a skill's files come from; by default, the ASSETS binding. */
  readSkill?: ToolData['readSkill']
  /** Which `Origin` a browser may call from. By default, any https page: the data is public and there is no cookie. */
  origin?: (origin: string) => boolean
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id',
  'access-control-max-age': '86400',
}
const reply = (status: number, body: unknown = null, headers: Record<string, string> = {}) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...CORS, 'cache-control': 'no-store', ...(body === null ? {} : { 'content-type': 'application/json; charset=utf-8' }), ...headers } })
const rpcError = (code: number, message: string, id: unknown = null) => ({ jsonrpc: '2.0', id, error: { code, message } })

interface Message {
  id?: string | number | null
  method?: unknown
  params?: { protocolVersion?: unknown; name?: unknown; arguments?: unknown }
}

/** Where the build keeps a skill's files. The id is one of the list, never the text a client sent. */
export const skillAsset = (id: string) => `/skills/${id}.json`

const publicOrigin = (origin: string) => /^https:\/\/[^/]+$/.test(origin)

export function createConnector({ catalog, skills, site, version, readSkill, origin = publicOrigin }: ConnectorOptions) {
  type Tools = ReturnType<typeof hostedTools>
  const made = new Map<Lang, Tools>()
  // The same binding in every request of a Worker.
  let assets: Env['ASSETS']
  const fromAssets: ToolData['readSkill'] = async (id) => {
    const r = await assets?.fetch(new Request(`https://assets.local${skillAsset(id)}`))
    return r?.ok ? ((await r.json()) as Record<string, string>) : null
  }
  function toolsIn(lang: Lang): Tools {
    let tools = made.get(lang)
    if (!tools) made.set(lang, (tools = hostedTools({ catalog, skills, site, readSkill: readSkill ?? fromAssets }, lang)))
    return tools
  }

  async function answer(msg: Message, lang: Lang): Promise<unknown> {
    const ok = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id, result })
    switch (msg.method) {
      case 'initialize': {
        const asked = msg.params?.protocolVersion
        return ok({
          protocolVersion: typeof asked === 'string' && PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'specialist-agent', title: 'Specialist Agent', version, websiteUrl: site },
          instructions: INSTRUCTIONS,
        })
      }
      case 'ping':
        return ok({})
      case 'tools/list':
        return ok({ tools: TOOL_LIST })
      case 'tools/call': {
        const name = String(msg.params?.name ?? '')
        const tools = toolsIn(lang)
        if (!Object.hasOwn(tools, name)) return rpcError(-32602, `Unknown tool: ${name.slice(0, 80)}`, msg.id)
        const args = msg.params?.arguments
        try {
          const out = await tools[name]!(args && typeof args === 'object' && !Array.isArray(args) ? (args as Record<string, unknown>) : {})
          return ok({ content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out, isError: !!out.error })
        } catch {
          // No detail and no log: the message could carry what the person asked.
          return ok({ content: [{ type: 'text', text: 'Error: the tool failed.' }], isError: true })
        }
      }
      default:
        return rpcError(-32601, 'Method not found', msg.id)
    }
  }

  return {
    async fetch(request: Request, env: Env = {}): Promise<Response> {
      assets = env.ASSETS
      const url = new URL(request.url)
      if (url.pathname === '/') return new Response(null, { status: 302, headers: { location: site } })
      if (url.pathname !== '/mcp') return reply(404, { error: 'Not found. The connector is at /mcp.' })
      const from = request.headers.get('origin')
      if (from !== null && !origin(from)) return reply(403, rpcError(-32600, 'Origin not allowed'))
      if (request.method === 'OPTIONS') return reply(204)
      if (request.method !== 'POST') return reply(405, rpcError(-32600, 'Use POST'), { allow: 'POST, OPTIONS' })
      // The address goes to Cloudflare's counter, in memory, and nowhere else.
      const limited = await env.LIMITER?.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' })
      if (limited && !limited.success) return reply(429, rpcError(-32000, 'Too many requests. Try again in a minute.'), { 'retry-after': '60' })
      if (Number(request.headers.get('content-length')) > MAX_BODY) return reply(413, rpcError(-32600, 'Request too large'))
      const text = await request.text()
      if (text.length > MAX_BODY) return reply(413, rpcError(-32600, 'Request too large'))
      let msg: Message
      try {
        msg = JSON.parse(text) as Message
      } catch {
        return reply(400, rpcError(-32700, 'Parse error'))
      }
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return reply(400, rpcError(-32600, 'Invalid Request'))
      const spoken = request.headers.get('mcp-protocol-version')
      if (msg.method !== 'initialize' && spoken && !PROTOCOLS.includes(spoken)) return reply(400, rpcError(-32600, `Unsupported protocol version. Supported: ${PROTOCOLS.join(', ')}`, msg.id ?? null))
      if (msg.id === undefined || msg.id === null) return reply(202)
      return reply(200, await answer(msg, url.searchParams.get('lang') === 'pt' ? 'pt' : 'en'))
    },
  }
}
