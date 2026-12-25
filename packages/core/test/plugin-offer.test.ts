// What a marketplace would install for a plugin, read before it is installed, and whether it may come in (docs/specs/core/team-policy.md R23).
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { checkChange } from '../src/change-check.ts'
import { type PluginOffer, offerRuns, pluginOffer, readPluginOffer } from '../src/node/plugin-offer.ts'
import { type PolicySource, parsePolicy } from '../src/policy.ts'
import type { CatalogItem } from '../src/types.ts'

const folders: string[] = []
afterEach(() => folders.splice(0).forEach((f) => rmSync(f, { recursive: true, force: true })))

const SHA = 'a'.repeat(40)
const SERVER = { command: 'npx', args: ['-y', 'x-mcp'] }
const mcp = JSON.stringify({ mcpServers: { x: SERVER } })

function market(entry: object | null, files: Record<string, string> = {}): string {
  const at = mkdtempSync(join(tmpdir(), 'sa-offer-test-'))
  folders.push(at)
  const all = { '.claude-plugin/marketplace.json': JSON.stringify({ plugins: entry ? [{ name: 'p', ...entry }] : [] }), ...files }
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(join(at, path, '..'), { recursive: true })
    writeFileSync(join(at, path), text)
  }
  return at
}
const commands = (o: PluginOffer | null) => o?.configs?.map((c) => (c as typeof SERVER).command)

describe('what a marketplace offers for a plugin', () => {
  it('reads the connectors of a plugin inside it, wherever they are declared', () => {
    expect(commands(pluginOffer(market({ source: './p' }, { 'p/.mcp.json': mcp }), 'p'))).toEqual(['npx'])
    expect(commands(pluginOffer(market({ source: './', mcpServers: { x: SERVER } }), 'p'))).toEqual(['npx'])
    expect(commands(pluginOffer(market({ source: './p' }, { 'p/.claude-plugin/plugin.json': '{"mcpServers":"./more.json"}', 'p/more.json': mcp }), 'p'))).toEqual(['npx'])
    expect(pluginOffer(market({ source: './p', version: '1.2.0' }, { 'p/SKILL.md': 'x' }), 'p')).toMatchObject({ version: '1.2.0', configs: [] })
  })

  it.each<[string, object, Record<string, string>]>([
    ['a package', { source: { source: 'npm', package: 'x' } }, {}],
    ['another repository without a commit', { source: { source: 'github', repo: 'a/b' } }, {}],
    ['a folder outside the marketplace', { source: '../other' }, {}],
    ['a folder that is not there', { source: './none' }, {}],
    ['a broken file', { source: './p' }, { 'p/.mcp.json': '{' }],
    ['connectors declared in a bundle', { source: './p' }, { 'p/.claude-plugin/plugin.json': '{"mcpServers":"./x.mcpb"}', 'p/x.mcpb': 'PK' }],
  ])('does not say it read %s', (_name, entry, files) => {
    expect(pluginOffer(market(entry, files), 'p')).toMatchObject({ configs: null })
  })

  it('a plugin that is not there is null', () => expect(pluginOffer(market(null), 'p')).toBeNull())

  it('reads the pinned commit of another repository, leaves no folder behind, and says it could not when git fails', async () => {
    const at = market({ source: { source: 'github', repo: 'a/b', sha: SHA, path: 'sub' } })
    expect(pluginOffer(at, 'p')).not.toHaveProperty('configs')
    const temps = () => readdirSync(tmpdir()).filter((n) => n.startsWith('sa-plugin-'))
    const before = temps()
    const asked: string[] = []
    const read = await readPluginOffer(at, 'p', async (args) => {
      asked.push(args.join(' '))
      if (args.includes('checkout')) {
        mkdirSync(join(args[1]!, 'sub'))
        writeFileSync(join(args[1]!, 'sub', '.mcp.json'), mcp)
      }
      return true
    })
    expect(commands(read)).toEqual(['npx'])
    expect(asked[1]).toContain(`https://github.com/a/b ${SHA}`)
    expect((await readPluginOffer(at, 'p', async () => false))!.configs).toBeNull()
    expect(temps()).toEqual(before)
  })
})

describe('whether a change may happen', () => {
  const item = (id: string, blocked = false) => ({ id, name: id, repo: '', i: { t: 'info' }, ...(blocked ? { security: { reviewed: { blocked: true } } } : {}) }) as unknown as CatalogItem
  const byId = { a: item('a'), b: item('b', true) }
  const policy = (p: object): PolicySource[] => [{ scope: 'machine', file: '/policy.json', policy: parsePolicy(JSON.stringify({ version: 1, ...p })).policy! }]

  it('goes by what a thing runs, whatever its name', () => {
    expect(checkChange({ enable: [{ runs: ['b'] }] }, [], byId).blocked).toEqual(['b'])
    expect(checkChange({ enable: [{ runs: ['a'] }] }, policy({ forbidden: { items: ['a'] } }), byId).refused.map((r) => r.id)).toEqual(['a'])
    expect(checkChange({ leave: [{ runs: ['a'] }] }, policy({ required: ['a'] }), byId).required.map((r) => r.id)).toEqual(['a'])
    // Leaving is never stopped by our review.
    expect(checkChange({ leave: [{ runs: ['b'] }] }, [], byId).blocked).toEqual([])
  })

  it('what nobody could read stops only under a policy', () => {
    const enable = [{ catalogId: 'a', runs: null }]
    expect(checkChange({ enable }, [], byId).unread).toEqual([])
    expect(checkChange({ enable }, policy({}), byId).unread).toEqual(enable)
  })

  it('an offer says the items, null for one nobody can read and undefined for one still to download', () => {
    expect([offerRuns({ configs: [] }, []), offerRuns({ configs: null }, []), offerRuns({}, [])]).toEqual([[], null, undefined])
  })
})
