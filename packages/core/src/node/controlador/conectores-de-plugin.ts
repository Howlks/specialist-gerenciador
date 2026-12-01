// Conectores MCP que um plugin do Claude Code declara: o `.mcp.json` da raiz, com ou sem a chave `mcpServers`,
// e o `mcpServers` do manifesto (plugin.json ou a entrada do marketplace), que pode ser objeto, caminho ou lista dos dois.
import { isAbsolute, relative, resolve } from 'node:path'
import type { ConfigMcp } from './adaptador.ts'
import { lerJson } from './arquivos.ts'

const objeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Os conectores de um arquivo MCP: os de `mcpServers`; sem a chave, os do topo com `command`, `url` ou `type`. */
export function conectoresDoArquivoMcp(json: unknown): Record<string, ConfigMcp> {
  if (!objeto(json)) return {}
  if (objeto(json.mcpServers)) return conectoresEmLinha(json.mcpServers)
  return Object.fromEntries(Object.entries(json).filter(([, v]) => objeto(v) && ('command' in v || 'url' in v || 'type' in v))) as Record<string, ConfigMcp>
}

const conectoresEmLinha = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => objeto(v))) as Record<string, ConfigMcp>

/** Caminho relativo à pasta do plugin, como o Claude Code pede. Absoluto ou para fora da pasta não é lido. */
function dentroDoPlugin(raiz: string, caminho: string): string | null {
  const c = caminho.replace(/\$\{CLAUDE_PLUGIN_ROOT\}[\\/]?/g, './')
  if (isAbsolute(c)) return null
  const alvo = resolve(raiz, c)
  const r = relative(resolve(raiz), alvo)
  return r && !r.startsWith('..') && !isAbsolute(r) ? alvo : null
}

/** Todos os conectores do plugin em `raiz`: `.mcp.json` mais o que `declarado` (o `mcpServers` do manifesto) traz. */
export function conectoresDoPlugin(raiz: string, declarado?: unknown): Record<string, ConfigMcp> {
  const out = { ...conectoresDoArquivoMcp(lerJson<unknown>(resolve(raiz, '.mcp.json'), null)) }
  for (const d of Array.isArray(declarado) ? declarado : [declarado]) {
    if (typeof d === 'string') {
      const arq = dentroDoPlugin(raiz, d)
      if (arq) Object.assign(out, conectoresDoArquivoMcp(lerJson<unknown>(arq, null)))
    } else if (objeto(d)) Object.assign(out, objeto(d.mcpServers) ? conectoresDoArquivoMcp(d) : conectoresEmLinha(d))
  }
  return out
}
