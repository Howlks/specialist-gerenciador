// The header check of the install scripts (docs/specs/core/agents-in-catalog.md R3, R10), run for real: the generated
// lines, in bash and in PowerShell, against agent files that ask for what the catalog showed and for something else.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readAgentHeader } from '@specialist-agent/core/node/agent-files'
import type { AgentFile } from '@specialist-agent/core/types'
import { afterAll, describe, expect, it } from 'vitest'
import { ITEMS } from '@/lib/catalog'
import { macAgentCheck, winAgentCheck } from '@/features/installer/agent-check'
import { shownLines } from '@/features/installer/common'
import { macLines } from '@/features/installer/mac'
import { winLines } from '@/features/installer/windows'
import { PT } from './support'

const ctx = { T: PT, brand: 'nvidia' as const, date: '25/12/2026' }
const base = ITEMS.find((x) => x.i.t === 'agentfile')!
const works = (program: string, args: string[]) => {
  try {
    execFileSync(program, args, { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}
const bash = works('bash', ['-c', 'exit 0'])
// The Windows script runs in Windows PowerShell; elsewhere, in PowerShell 7 when there is one.
const powershell = [process.platform === 'win32' ? 'powershell' : 'pwsh'].find((p) => works(p, ['-NoProfile', '-Command', 'exit 0']))

const limited: AgentFile = { file: 'x/a.md', name: 'A B', tools: ['Read', 'Edit'] }
const free: AgentFile = { file: 'x/a.md', name: 'A B' }
const haiku: AgentFile = { ...limited, model: 'haiku' }
const file = (header: string) => `---\n${header}\n---\n\nBody.\ntools: Bash\n`
const LIMITED = 'name: A B\ndescription: It works: "always", it\'s [fine] # yes\ntools: Read, Edit'

const good: [AgentFile, string][] = [
  [limited, file(LIMITED)],
  [limited, file(`${LIMITED}\ncolor: "#0077B6"\nemoji: 🧭\nvibe: 'It works'`)],
  [limited, file(`${LIMITED}\ncolor:       "#0077B6"`).replaceAll('\n', '\r\n')],
  [limited, `---\n${LIMITED}\n---`],
  [free, file('name: A B\ndescription: x')],
  [haiku, file(`${LIMITED}\nmodel: haiku`)],
]
const bad: [AgentFile, string][] = [
  [limited, file('name: A B\ndescription: x')],
  [limited, file('name: A B\ntools: Read, Edit, Bash')],
  [limited, file(`${LIMITED}\n  , Bash`)],
  [limited, file(`${LIMITED}\n  Bash`)],
  [limited, file(`${LIMITED}\ntools: Bash`)],
  [limited, file(`${LIMITED}\n"tools": Bash`)],
  [limited, file(`${LIMITED}\ntools : Bash`)],
  [limited, file(`${LIMITED}\nhooks: x`)],
  [limited, file(`${LIMITED}\nhooks:\n  Stop: x`)],
  [limited, file(`${LIMITED}\npermissionMode: bypassPermissions`)],
  [limited, file(`${LIMITED}\nmodel: opus`)],
  [limited, file(`${LIMITED}\ndescription: again`)],
  [limited, file(`${LIMITED}\nName: A B`)],
  [limited, file(LIMITED.replace('A B', 'A C'))],
  [limited, file(LIMITED.replace('name: A B', 'name: a b'))],
  [limited, file('name: A B\ndescription: "x\ntools: Read, Edit\nvibe: y"')],
  [limited, file("name: A B\ndescription: 'x\ntools: Read, Edit\nvibe: y'")],
  [limited, file('name: A B\ndescription: "x\\"\ntools: Read, Edit\nvibe: y"')],
  [limited, file('name: A B\ndescription: &a "x\ntools: Read, Edit\nvibe: y"')],
  [limited, file('name: A B\nservices: [a,\ntools: Read, Edit\nvibe: b]')],
  [limited, file('name: A B\ndescription: |\n  x\ntools: Read, Edit')],
  [limited, file(`${LIMITED}\nvibe: x\rtools: Bash`)],
  [limited, file(`${LIMITED}\nvibe: x\u0085tools: Bash`)],
  [limited, file(`${LIMITED}\nvibe: x\u2028tools: Bash`)],
  [limited, file(`${LIMITED}\u0000, Bash`)],
  [limited, file(`${LIMITED}\nvibe: x --- y`)],
  [limited, file(`${LIMITED}\n\n`)],
  [limited, file('name: A B\ndescription: x\n---\ntools: Read, Edit')],
  [limited, `\n${file(LIMITED)}`],
  [limited, `---\n${LIMITED}\n`],
  [limited, LIMITED],
  [limited, ''],
  [free, file(LIMITED)],
  [haiku, file(LIMITED)],
  [haiku, file(`${LIMITED}\nmodel: opus`)],
  // Asked for by the catalog itself, but not in a form a script compares: the app does it.
  [{ ...free, tools: ['Bash(git:*)'] }, file('name: A B\ntools: Bash(git:*)')],
]
const cases = [...good, ...bad]

const root = mkdtempSync(join(tmpdir(), 'sa-agent-check-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** The copy lines of one agent, as the script of the system has them, without the clone. */
const copyLines = (lines: string[]) => lines.filter((l) => /cp "|\$destino/.test(l)).join('\n')
/** Runs the copy of every case, each in its folder, and says which ones reached the agents folder. */
function copied(system: string, script: (dir: string, agent: AgentFile) => string, run: (path: string) => void, ext: string): boolean[] {
  const dir = (n: number) => join(root, system, String(n))
  const text = cases.map(([agent, content], n) => {
    mkdirSync(join(dir(n), 'repo', 'x'), { recursive: true })
    mkdirSync(join(dir(n), 'claude', 'agents'), { recursive: true })
    writeFileSync(join(dir(n), 'repo', 'x', 'a.md'), content)
    return script(dir(n).replaceAll('\\', '/'), agent)
  })
  const path = join(root, `${system}.${ext}`)
  writeFileSync(path, text.join('\n'))
  run(path)
  return cases.map(([, content], n) => {
    const to = join(dir(n), 'claude', 'agents', 'a.md')
    if (!existsSync(to)) return false
    expect(readFileSync(to, 'utf8')).toBe(content)
    return true
  })
}
const itemOf = (agent: AgentFile) => ({ ...base, i: { ...base.i, dir: 'repo', agents: [agent] } })

describe('the header check of the install scripts', () => {
  const wanted = cases.map((_, n) => n < good.length)
  it.skipIf(!bash)('bash copies only the agents that ask for what the catalog showed', () => {
    const got = copied('mac', (dir, a) => `cd "$(cygpath -u "${dir}" 2>/dev/null || printf %s "${dir}")"; CLAUDE_CONFIG_DIR="$PWD/claude"\n${copyLines(macLines(itemOf(a), ctx))}`, (path) => execFileSync('bash', [path.replaceAll('\\', '/')], { stdio: ['ignore', 'pipe', 'inherit'] }), 'sh')
    expect(got.map((ok, n) => [n, ok])).toEqual(wanted.map((ok, n) => [n, ok]))
  })
  it.skipIf(!powershell)('PowerShell copies only the agents that ask for what the catalog showed', { timeout: 60_000 }, () => {
    const got = copied('win', (dir, a) => `Set-Location "${dir}"; $env:CLAUDE_CONFIG_DIR = "${dir}/claude"\n${copyLines(winLines(itemOf(a), ctx))}`, (path) => execFileSync(powershell!, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path], { stdio: ['ignore', 'pipe', 'inherit'] }), 'ps1')
    expect(got.map((ok, n) => [n, ok])).toEqual(wanted.map((ok, n) => [n, ok]))
  })
  it('whatever a script takes, the app would take too', () => {
    for (const [agent, content] of good) {
      const h = readAgentHeader(content)
      expect(h, content).toEqual({ name: agent.name, ...(agent.tools && { tools: agent.tools }), ...(agent.model && { model: agent.model }) })
    }
  })
  it('every agent of the catalog can be checked, and what cannot be is never copied', () => {
    for (const m of ITEMS) for (const a of m.i.agents ?? []) expect([macAgentCheck('"f"', a), winAgentCheck('"f"', a)], a.name).not.toEqual(['false', '$false'])
    for (const name of ['A "B"', '$(id)', "A'B", 'A: B', 'A #B', 'Ação', 'A\\', '- A', 'A ']) expect([macAgentCheck('"f"', { ...free, name }), winAgentCheck('"f"', { ...free, name })]).toEqual(['false', '$false'])
  })
  it('a refused agent names the app, and the page of the item shows only the copy (site/scripts-and-zip R28)', () => {
    for (const lines of [macLines(base, ctx), winLines(base, ctx)]) {
      expect(lines.join('\n')).toContain(`npx specialist-agent install ${base.id}`)
      expect(shownLines(lines).join('\n')).not.toMatch(/awk|cmatch/)
    }
  })
})
