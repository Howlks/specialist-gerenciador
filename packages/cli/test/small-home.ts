// A small fake home folder with Claude Code, Cursor and Codex and an open project, for the tests that run the terminal.
// Nothing here touches the real ~/.claude, ~/.cursor or ~/.codex. The core has a larger one of its own.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { tempFolder } from './temp-folder.ts'

export function write(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

export const skill = (name: string, description: string) => `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n\nInstruções de ${name}.\n`

/** All the files (relative path -> content), to prove nothing changed. */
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

export function createFakeHome() {
  const root = tempFolder('sa-terminal-')
  const home = join(root, 'home')
  const project = join(root, 'projeto')
  write(join(home, '.claude', 'skills', 'sql-helper', 'SKILL.md'), skill('sql-helper', 'Write SQL queries for Postgres databases and data analysis.'))
  write(join(home, '.claude', 'skills', 'caveman', 'SKILL.md'), skill('caveman', 'Terse answers that save tokens.'))
  write(join(home, '.claude', 'CLAUDE.md'), '# Regras\n\nResponda em português.\n')
  write(join(home, '.claude.json'), '{"numStartups": 3}')
  write(join(home, '.cursor', 'skills', 'cursor-web', 'SKILL.md'), skill('cursor-web', 'Tailwind landing pages.'))
  write(join(home, '.codex', 'AGENTS.md'), '# Codex\n\nSempre rode os testes.\n')
  write(join(project, 'AGENTS.md'), '# Projeto\n\nRode npm test.\n')
  return { root, home, project }
}
