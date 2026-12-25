// A connector's own configuration, from the AI's file or from the library, for the policy to judge what it runs
// (core/team-policy.md R21).
import { readJson, type Adapter, type ContextItem, type McpConfig } from 'specialist-context'

/** The configuration of a stored connector, as its AI writes it. */
export const storedConfig = (file: string): McpConfig | null => readJson<McpConfig | null>(file, null)

/** The configuration of a connector of the inventory, as the adapter reads it (never a plugin's). */
export function configsOf(base: Adapter) {
  const all = base.allServers?.() ?? base.servers()
  return (i: ContextItem) => all.find((s) => !s.plugin && s.name === i.name && s.scope === i.scope && (!s.file || s.file === i.path))
}
