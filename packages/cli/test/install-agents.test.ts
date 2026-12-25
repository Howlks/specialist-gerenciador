// An agent item installed from the terminal (core/agents-in-catalog.md R2): its files go to the folder Claude Code reads,
// with CLAUDE_CONFIG_DIR set or not. Only the copy step runs, over a clone made here, in a temporary home.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { installPlan } from '../src/commands/install.ts'
import { defaultBase, loadCliCatalog } from '../src/context.ts'
import { executePlan } from '../src/install/execute.ts'
import { createTools } from '../src/mcp/tools.ts'
import { tempFolder } from './temp-folder.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

it.each([false, true])('copies the agents to the folder Claude Code reads and names it (CLAUDE_CONFIG_DIR set: %s)', async (moved) => {
  const home = tempFolder('sa-install-agents-')
  const config = join(home, 'claude-config')
  for (const name of ['HOME', 'USERPROFILE']) vi.stubEnv(name, home)
  vi.stubEnv('CLAUDE_CONFIG_DIR', moved ? config : '')
  for (const name of ['SA_LANG', 'SPECIALIST_LANG']) vi.stubEnv(name, 'en')
  // Nothing below may run over the real home.
  expect(homedir()).toBe(home)
  const lines: string[] = []
  vi.spyOn(console, 'log').mockImplementation((l) => void lines.push(String(l ?? '')))

  const { catalog } = loadCliCatalog()
  const m = catalog.items.find((x) => x.i.t === 'agentfile')!
  for (const a of m.i.agents!) {
    const file = join(defaultBase(), m.i.dir!, ...a.file.split('/'))
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, ['---', `name: ${a.name}`, ...(a.tools ? [`tools: ${a.tools.join(', ')}`] : []), ...(a.model ? [`model: ${a.model}`] : []), '---', 'Body', ''].join('\n'))
  }
  const plan = installPlan([m.id], catalog, indexCatalog(catalog), {}, { ai: 'claude', os: 'linux', preview: true })
  const it = plan.items.find((x) => x.m.id === m.id)!
  const agents = it.steps.filter((s) => s.type === 'agents')
  const folder = moved ? join(config, 'agents') : join(home, '.claude', 'agents')
  expect(agents[0]!.label).toContain(moved ? folder + ': ' : ' ~/.claude/agents: ')
  const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), has: () => false, hasPrereq: () => false })
  expect(JSON.stringify(await tools.install_plan!({ ids: [m.id] }))).toContain(JSON.stringify(agents[0]!.label).slice(1, -1))

  const summary = executePlan({ ...plan, prereqSteps: [], items: [{ ...it, steps: agents }] })
  expect(summary.failed, lines.join('\n')).toEqual([])
  for (const a of m.i.agents!) expect(readFileSync(join(folder, a.file.split('/').pop()!), 'utf8')).toContain(`name: ${a.name}`)
  if (moved) expect(existsSync(join(home, '.claude'))).toBe(false)
})
