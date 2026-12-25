// Where each AI other than Claude Code reads a connector or a skill named `docs`, and what is written there, for the tests
// of two of the same name (manager/manage-cursor-and-codex.md R1). Paths are from the home folder, on Linux.

export type Mark = 'first' | 'second'
export const MARKS: Mark[] = ['first', 'second']
const servers = (key: string) => (m: Mark) => JSON.stringify({ [key]: { docs: { type: 'http', url: `https://${m}.example.com/mcp` } } })
const remote = (m: Mark) => JSON.stringify({ mcp: { docs: { type: 'remote', url: `https://${m}.example.com/mcp` } } })
const skill = (m: Mark) => `---\nname: docs\ndescription: The ${m}.example.com text helps with docs\n---\n# ${m}\n`

export type Place = [file: string, text: (m: Mark) => string]
const inFolder = (dir: string): Place => [`${dir}/docs/SKILL.md`, skill]
/** No connector of Codex: off is `enabled = false` in its one file, so there is never a second one of the same name. */
export const PLACES: { ai: string; kind: 'mcp' | 'skill'; places: Place[] }[] = [
  { ai: 'cursor', kind: 'mcp', places: [['.cursor/mcp.json', servers('mcpServers')]] },
  { ai: 'antigravity', kind: 'mcp', places: [['.gemini/config/mcp_config.json', servers('mcpServers')]] },
  { ai: 'gemini-cli', kind: 'mcp', places: [['.gemini/settings.json', servers('mcpServers')]] },
  { ai: 'vscode', kind: 'mcp', places: [['.copilot/mcp-config.json', servers('mcpServers')], ['.config/Code/User/mcp.json', servers('servers')]] },
  { ai: 'windsurf', kind: 'mcp', places: [['.config/devin/mcp_config.json', servers('mcpServers')], ['.codeium/windsurf/mcp_config.json', servers('mcpServers')]] },
  { ai: 'opencode', kind: 'mcp', places: [['.config/opencode/opencode.jsonc', remote], ['.config/opencode/opencode.json', remote]] },
  { ai: 'cursor', kind: 'skill', places: [inFolder('.cursor/skills'), inFolder('.agents/skills')] },
  { ai: 'codex', kind: 'skill', places: [inFolder('.codex/skills'), inFolder('.agents/skills')] },
  { ai: 'antigravity', kind: 'skill', places: [inFolder('.gemini/config/skills'), inFolder('.gemini/antigravity/skills')] },
  { ai: 'vscode', kind: 'skill', places: [inFolder('.copilot/skills'), inFolder('.agents/skills')] },
  { ai: 'gemini-cli', kind: 'skill', places: [inFolder('.gemini/skills'), inFolder('.agents/skills')] },
  { ai: 'windsurf', kind: 'skill', places: [inFolder('.config/devin/skills'), inFolder('.codeium/windsurf/skills')] },
  { ai: 'opencode', kind: 'skill', places: [inFolder('.config/opencode/skills'), inFolder('.config/opencode/skill')] },
]
