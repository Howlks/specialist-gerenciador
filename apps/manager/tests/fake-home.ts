// A small made-up home folder with Claude Code and Codex, for the agent's tests. Nothing here touches the real one.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { tempFolder } from './temp-folder'

export function put(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

export const skill = (name: string, about: string) => `---\nname: ${name}\ndescription: ${about}\n---\nDo it.\n`

/** Every file under a folder with its text, to prove that nothing changed. */
export function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else out[relative(root, p).replace(/\\/g, '/')] = readFileSync(p, 'utf8')
    }
  }
  walk(root)
  return out
}

export function fakeHome() {
  const root = tempFolder('sa-home-')
  const home = join(root, 'home')
  put(join(home, '.claude', 'skills', 'remotion-video', 'SKILL.md'), skill('remotion-video', 'Creates videos with Remotion and React.'))
  put(join(home, '.claude.json'), JSON.stringify({ mcpServers: { postgres: { command: 'npx', args: ['-y', 'postgres-mcp'] } }, projects: {} }, null, 2))
  put(join(home, '.codex', 'config.toml'), 'model = "gpt-5"\n')
  put(join(home, '.codex', 'AGENTS.md'), 'Run the tests.\n')
  return { root, home }
}
