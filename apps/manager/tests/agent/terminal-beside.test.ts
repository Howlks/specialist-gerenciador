// The terminal changes the same files as the agent (core/cli-update-and-list.md R8, R10, R11): each one takes what the other wrote,
// a removed connector leaves a copy, and the marketplace our install brought leaves with its last plugin.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import { writeJson } from '../../src/agent/files'
import { createRegistry } from '../../src/agent/store'
import { createVersions } from '../../src/agent/versions'
import type { Entry } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const setup = (tool: (args: string[]) => { code: number | null; out?: string; err?: string; missing?: boolean }) => {
  const home = tempFolder('sa-beside-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const calls: string[] = []
  const exec: ExecLike = {
    has: () => true,
    which: () => 'claude',
    tool: async (_file, args = []) => {
      calls.push(args.join(' '))
      return { out: '', err: '', ...tool(args) } as never
    },
    shell: async () => ({ code: 0, out: '', err: '' }),
    killAll() {},
  }
  return { ctx, calls, claude: createClaude(ctx, exec) }
}
const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'))

describe('two processes over the same files', () => {
  test('the registry keeps what the other one marked, also when this one read it before', () => {
    const { ctx } = setup(() => ({ code: 0 }))
    const agent = createRegistry(ctx)
    const terminal = createRegistry(ctx)
    terminal.mark('from-terminal', 'app')
    agent.mark('from-agent', 'app')
    expect(Object.keys(json(ctx.registryFile).items)).toEqual(['from-terminal', 'from-agent'])
    terminal.refresh()
    terminal.unmark('from-agent')
    agent.refresh()
    expect(Object.keys(agent.get().items)).toEqual(['from-terminal'])
    // A file that cannot be read leaves what is in memory.
    writeFileSync(ctx.registryFile, '{')
    agent.refresh()
    expect(Object.keys(agent.get().items)).toEqual(['from-terminal'])
  })

  test('the kept versions too', async () => {
    const { ctx } = setup(() => ({ code: 0 }))
    const entry = (id: string) => ({ key: `skill:${id}`, source: 'skill', id, itemId: null, name: id, kind: 'skill', enabled: true, commit: 'a'.repeat(40), path: null, remote: 'https://github.com/a/b', can: { toggle: true, update: true, remove: true, open: true } }) as Entry
    const [agent, terminal] = [createVersions({ ctx }), createVersions({ ctx })]
    await terminal.beforeUpdate([entry('one')], {})
    await agent.beforeUpdate([entry('two')], {})
    agent.ignore('skill:two', '1.0.0')
    terminal.ignore('skill:one', '2.0.0')
    expect(createVersions({ ctx }).ignored()).toEqual({ 'skill:two': '1.0.0', 'skill:one': '2.0.0' })
    expect(Object.keys(createVersions({ ctx }).all()).sort()).toEqual(['skill:one', 'skill:two'])
  })
})

describe('what a removal leaves', () => {
  test('the configuration of a connector, on or off; no copy when it did not leave', async () => {
    let fails = true
    const { ctx, claude } = setup((args) => {
      if (args[0] !== 'mcp') return { code: 0 }
      if (fails) return { code: 1, err: 'busy' }
      writeJson(ctx.claudeJson, { mcpServers: {} })
      return { code: 0 }
    })
    const config = { type: 'stdio', command: 'npx', args: ['-y', 'x'], env: { KEY: 'v' } }
    writeJson(ctx.claudeJson, { mcpServers: { x: config } })
    writeJson(ctx.disabledMcp, { off: config })
    const folder = join(ctx.data, 'removed', 'claude', 'mcp')
    expect((await claude.removeMcp('x')).ok).toBe(false)
    expect(existsSync(folder) ? readdirSync(folder) : []).toEqual([])
    fails = false
    const on = await claude.removeMcp('x')
    expect(json(on.copy!)).toEqual(config)
    const off = await claude.removeMcp('off', { stored: true })
    expect(json(off.copy!)).toEqual(config)
    expect(json(ctx.disabledMcp)).toEqual({})
  })

  test('the marketplace leaves only when it is ours and the plugin was its last', async () => {
    const { ctx, calls, claude } = setup((args) => (args[0] === '--version' ? { code: 0, out: '2.0.0' } : { code: 0 }))
    const place = (repos: Record<string, string>) => writeJson(join(ctx.pluginsDir, 'known_marketplaces.json'), Object.fromEntries(Object.entries(repos).map(([n, repo]) => [n, { source: { repo } }])))
    place({ ours: 'a/ours', theirs: 'b/theirs' })
    writeJson(join(ctx.data, 'marketplaces.json'), { version: 1, marketplaces: { ours: 'a/ours' } })
    const removed = () => calls.filter((c) => c.startsWith('plugin marketplace remove'))
    writeJson(join(ctx.pluginsDir, 'installed_plugins.json'), { version: 2, plugins: { 'other@ours': [{ scope: 'user' }] } })
    await claude.uninstallPlugin('x@ours')
    await claude.uninstallPlugin('x@theirs')
    expect(removed()).toEqual([])
    writeJson(join(ctx.pluginsDir, 'installed_plugins.json'), { version: 2, plugins: {} })
    await claude.uninstallPlugin('other@ours')
    expect(removed()).toEqual(['plugin marketplace remove ours'])
    expect(json(join(ctx.data, 'marketplaces.json')).marketplaces).toEqual({})
  })
})
