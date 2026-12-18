// The token side of a connector's tools (connector-tools.md R4, R8), with the context controller's own rules from
// specialist-context: the estimate of the listed tools that the build writes as `toolsTok`, and the tools and cost the
// person's computer measured (`context --measure`, mcp-measurements.json), which the manager shows after install. It lives
// under src/node because the measurement reader and key come from the library's main entry; nothing here writes.
import { estimateTokens, fullMcpCost, measurementKey, readMeasurements, type McpConfig, type Measurements } from 'specialist-context'
import { MAX_TOOL_DESC, type ConnectorTool, type MeasuredConnector } from '../connector-tools.ts'

/**
 * Estimate of what the listed tools put in the context: `estimateTokens` of each name and each description (the English
 * one, the language servers send, else the Portuguese one). The input schemas are not in the catalog, so they are left
 * out: the real cost is higher.
 */
export const listedToolsTokens = (tools: readonly ConnectorTool[]): number => tools.reduce((n, t) => n + estimateTokens(t.name) + estimateTokens(t.descEn || t.desc), 0)

const cut = (s: string) => (s.length > MAX_TOOL_DESC ? s.slice(0, MAX_TOOL_DESC - 1).trimEnd() + '…' : s)

/**
 * Reads `file` (mcp-measurements.json) once and gives, for a connector of the person's `~/.claude.json` (or one the manager
 * stashed), its measurement by the library's key for a user server; null when it was never measured or the file is
 * missing or unreadable. Only reads: it never starts a connector.
 */
export function connectorMeasurements(file: string): (config: McpConfig) => MeasuredConnector | null {
  let all: Measurements = {}
  try {
    all = readMeasurements(file)
  } catch {
    // Unreadable: nothing measured.
  }
  return (config) => {
    try {
      return fromMeasurement(all[measurementKey(config)])
    } catch {
      return null
    }
  }
}

function fromMeasurement(found: Measurements[string] | undefined): MeasuredConnector | null {
  if (!found || !Array.isArray(found.tools)) return null
  const tools = found.tools.filter((t) => t && typeof t.name === 'string')
  return {
    at: found.at,
    // The same number as the controller's `fullTokens` of a measured server: every tool loaded in full plus the instructions.
    tokens: fullMcpCost(tools) + estimateTokens(found.instructions),
    tools: tools.map((t) => ({ name: t.name, description: cut(typeof t.description === 'string' ? t.description.trim() : '') })),
  }
}
