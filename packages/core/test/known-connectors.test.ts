// Every connector of the real catalog is recognised by what it runs (core/team-policy.md R21, core/catalog-format.md R23), from
// the configuration its own install writes; a person's own server and a near name are not.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { connectorItemProblems, connectorItems, connectorProblem } from '../src/connector-items.ts'
import { shellWords } from '../src/command-runs.ts'
import { validateCatalog } from '../src/catalog.ts'
import { mergePrivateCatalog } from '../src/private-catalog.ts'
import { refusedItems, type PolicySource } from '../src/policy.ts'
import { unpinnedPackages } from '../src/pinning.ts'
import type { Catalog, CatalogItem } from '../src/types.ts'

const items = (JSON.parse(readFileSync(new URL('../../../data/catalog.json', import.meta.url), 'utf8')) as { items: CatalogItem[] }).items
const connectors = items.filter((m) => m.kind === 'mcp')

type Written = [name: string, config: object]
const run = (line: string) => {
  const [command, ...args] = shellWords(line)
  return { command, args }
}
const find = (config: object, name?: string) => connectorItems(config, items, name)

/** What the installs that are not a `claude mcp add` line write, read in each project on 2026-12-25. */
const WRITTEN: Record<string, Written[]> = {
  // packages/cli/src/setup/agents.ts and deployment.ts of upstash/context7
  context7: [
    ['context7', { type: 'http', url: 'https://mcp.context7.com/mcp' }],
    ['context7', { type: 'http', url: 'https://mcp.context7.com/mcp/oauth' }],
    ['context7', run('npx -y @upstash/context7-mcp --api-key KEY')],
  ],
  // .claude-plugin/plugin.json
  'chrome-devtools': [['chrome-devtools', run('npx --prefix ${CLAUDE_PLUGIN_DATA} chrome-devtools-mcp@1.17.0')]],
  // .claude-plugin/plugin.json, .codex-plugin/mcp.json and the README
  'ida-mcp': [
    ['ida', run('uv run --no-dev --project ${CLAUDE_PLUGIN_ROOT} ida-mcp stdio --agent=claude')],
    ['ida', { ...run('uv run --no-dev ida-mcp stdio --agent=codex'), cwd: '.' }],
    ['ida', run('uvx ida-mcp stdio --agent=my-agent')],
  ],
  // MCPForUnity/Editor/Helpers/ConfigJsonBuilder.cs and HttpEndpointUtility.cs
  'unity-mcp': [
    ['unityMCP', { type: 'http', url: 'http://127.0.0.1:8080/mcp' }],
    ['unityMCP', run('C:\\Users\\ana\\.local\\bin\\uvx.exe --offline --from mcpforunityserver==10.3.0 mcp-for-unity --transport stdio')],
  ],
  // plugin/addons/godot_ai/client_configurator.gd
  'godot-ai': [
    ['godot-ai', run('uvx --from godot-ai==4.6.2 godot-ai attach --port 8642')],
    ['godot-ai', { url: 'http://127.0.0.1:8642/mcp' }],
  ],
  // The command of the item's own message, and the README
  'x64dbg-mcp': [
    ['x64dbg', { type: 'http', url: 'http://localhost:9094/', headers: { Authorization: 'Bearer x' } }],
    ['x32dbg', { type: 'http', url: 'http://localhost:9095/' }],
    ['x64dbg', { type: 'sse', url: 'http://127.0.0.1:9094/sse' }],
  ],
  // install.sh, install.ps1 and the README
  'audio-studio': [
    ['audio-studio', run('/home/ana/ai/audio-studio-mcp/.venv/bin/audio-studio-mcp')],
    ['audio-studio', { command: 'C:\\ai\\audio-studio-mcp\\.venv\\Scripts\\audio-studio-mcp.exe', args: [] }],
    ['audio-studio', run('uvx --python 3.11 --torch-backend cu126 audio-studio-mcp')],
  ],
}

/** What `claude mcp add` writes for a line: read here on its own, without the code under test. */
function added(line: string): Written[] {
  if (!line.startsWith('claude mcp add ')) return []
  const [head = '', command] = line.slice('claude mcp add '.length).split(/ -- (.*)/s)
  const words = head.split(' ')
  return command === undefined ? [[words.at(-2)!, { type: 'http', url: words.at(-1) }]] : [[words.at(-1)!, run(command)]]
}

describe('every connector of the catalog (R21)', () => {
  it.each(connectors.map((m) => m.id))('%s is found from what its own install writes, in the shape of each AI', (id) => {
    const m = connectors.find((x) => x.id === id)!
    const written = [...(m.i.c ?? []).flatMap(added), ...(WRITTEN[id] ?? [])]
    expect(written.length).toBeGreaterThan(0)
    for (const [name, config] of written) {
      expect(find(config, name), JSON.stringify(config)).toEqual([id])
      const { command, args, url } = config as { command?: string; args?: string[]; url?: string }
      const others = command ? [{ type: 'local', command: [command, ...args!] }, run(`cmd /c ${[command, ...args!].join(' ').replace(/\\/g, '/')}`)] : [{ httpUrl: url }, { serverUrl: url }, run(`npx -y mcp-remote ${url}`)]
      for (const other of others) expect(find(other, name), JSON.stringify(other)).toEqual([id])
      if (!/localhost|127\.0\.0\.1/.test(url ?? '')) expect(find(config, 'my-own-name'), 'another name').toEqual([id])
    }
  })

  it.each([
    ['github-mcp', 'docker run --rm -i -e GITHUB_PERSONAL_ACCESS_TOKEN ghcr.io/github/github-mcp-server:v1.2.0 stdio --read-only'],
    ['github-mcp', `podman --log-level error run -it --name=gh -v /tmp:/tmp:ro ghcr.io/github/github-mcp-server@sha256:${'a'.repeat(64)}`],
    ['github-mcp', 'docker.exe container run -i GHCR.io/github/github-mcp-server'],
    ['github-mcp', 'docker create -i --use-api-socket ghcr.io:443/github/github-mcp-server'],
    ['github-mcp', 'podman run -i docker://ghcr.io/github/github-mcp-server:v1'],
    ['github-mcp', '/usr/local/bin/github-mcp-server stdio'],
    ['sentry-mcp', 'npx @sentry/mcp-server@latest --access-token=x'],
    ['magic-21st', 'npx -y @21st-dev/magic@latest'],
    ['blender-mcp', 'uvx blender-mcp'],
    ['ruflo', 'npx -y ruflo@latest mcp start'],
    ['ruflo', 'npx ruflo@latest mcp start'],
    ['aseprite-ai', 'npx @pebbly/aseprite-ai-artist serve'],
  ])('%s by the other way its author gives: %s', (id, line) => expect(find(run(line))).toEqual([id]))

  it.each([
    'deno run -A npm:chrome-devtools-mcp@1.17.0',
    'deno run --allow-env -R npm:chrome-devtools-mcp/chrome-devtools-mcp --headless',
    'deno x chrome-devtools-mcp',
    'deno x -p chrome-devtools-mcp chrome-devtools-mcp',
    'bun run npx chrome-devtools-mcp',
    'pnpm exec npx chrome-devtools-mcp',
    'corepack pnpm@9.1.0 dlx chrome-devtools-mcp',
    'corepack npx chrome-devtools-mcp',
    'timeout -k 5 --signal=TERM 30m npx chrome-devtools-mcp',
    'wsl npx chrome-devtools-mcp',
    'wsl.exe -d Ubuntu --cd ~ -e npx -y chrome-devtools-mcp',
    'wsl ~ -- bash -lc "npx -y chrome-devtools-mcp"',
    'uv run npx chrome-devtools-mcp',
    'docker run -i --rm node:22 npx -y chrome-devtools-mcp',
    'docker run -i --rm --entrypoint npx node:22 -y chrome-devtools-mcp',
  ])('through a launcher: %s', (line) => expect(find(run(line))).toEqual(['chrome-devtools']))
})

describe('a false match is worse than a miss', () => {
  it("a person's own server on this computer is theirs, also on a port of a connector", () => {
    for (const [name, url] of [
      ['my-api', 'http://127.0.0.1:8080/mcp'],
      ['notes', 'http://localhost:9876'],
      ['work', 'http://localhost:9094/'],
      [undefined, 'http://127.0.0.1:9876'],
      ['unityMCP', 'http://127.0.0.1:8081/mcp'],
      ['unityMCP', 'http://127.0.0.1:8080/other'],
      ['x64dbg', 'http://192.168.0.10:9094/'],
    ] as const)
      expect(find({ url }, name), `${name} ${url}`).toEqual([])
    expect(find({ url: 'http://[::1]:8080/mcp/' }, 'unity-mcp')).toEqual(['unity-mcp'])
  })

  it('a near package, address, image or program is another thing', () => {
    for (const line of [
      'npx -y context7-mcp',
      'npx -y @upstash/context7',
      'npx -y @other/context7-mcp',
      'npx -y chrome-devtools-mcp-server',
      'npx -y chrome-devtools',
      'uvx ida-pro-mcp',
      'uvx --from ida-mcp-extra ida-mcp-extra',
      'uvx godot-mcp',
      'uvx unity-mcp',
      'npx -y godot-ai',
      'npx -y audio-studio',
      'audio-studio-mcp-old',
      'uv run ida-mcp-server',
      'uv run --project /home/ana/ida-mcp python server.py',
      'node /home/ana/audio-studio-mcp/index.js',
      'npx -y ruflo-extra mcp start',
      'deno run -A server.ts chrome-devtools-mcp',
      'deno run -A jsr:@x/chrome-devtools-mcp',
      'deno run npm:other/chrome-devtools-mcp',
      'timeout 30 node chrome-devtools-mcp',
      'bun run server.ts',
      'docker run -i --rm github-mcp-server',
      'docker run -i --rm mcp/github',
      'docker run -i --rm ghcr.io/ana/github-mcp-server',
      'docker run -i --rm ghcr.io/github/github-mcp-server-extra',
      'docker run -i --rm registry.example.com/ghcr.io/github/github-mcp-server',
      'docker run -i --rm --name ghcr.io/github/github-mcp-server my-server',
      'docker run -i --rm my-server ghcr.io/github/github-mcp-server',
      'docker run -i --rm my-server ida-mcp',
      'docker exec -i mine github-mcp-server',
      'docker build ghcr.io/github/github-mcp-server',
      'docker run',
    ])
      expect(find(run(line), 'github'), line).toEqual([])
    for (const url of ['https://mcp.context7.com', 'https://mcp.context7.com/mcp/other', 'https://context7.example/mcp']) expect(find({ url }), url).toEqual([])
  })

  it('a connector a plugin brings is the item it is, and never the plugin for a public address (read on 2026-12-25)', () => {
    // ecc, universal-modder, expo, oh-my-claudecode, ruflo and aseprite-ai.
    expect(find(run('npx -y chrome-devtools-mcp@1.15.0'))).toEqual(['chrome-devtools'])
    for (const config of [{ type: 'http', url: 'https://mcp.fal.ai/mcp' }, { type: 'http', url: 'https://mcp.expo.dev/mcp' }, run('node ${CLAUDE_PLUGIN_ROOT}/bridge/mcp-server.cjs'), run('node ${CLAUDE_PLUGIN_ROOT}/scripts/mcp-launch.cjs'), run('node ${CLAUDE_PLUGIN_ROOT}/bin/aseprite-ai-artist.mjs serve')]) expect(find(config), JSON.stringify(config)).toEqual([])
  })

  it('a refused connector does not take the own server of the same image base or the same port with it', () => {
    const byId = Object.fromEntries(items.map((m) => [m.id, m]))
    const policy: PolicySource[] = [{ scope: 'machine', file: 'p.json', policy: { version: 1, forbidden: { items: ['github-mcp', 'burp-mcp', 'unity-mcp'], owners: [] }, required: [] } as never }]
    const refused = (config: object, name?: string) => refusedItems(find(config, name), byId, policy).map((r) => r.id)
    expect(refused(run('docker run -i --rm -p 127.0.0.1:8085:8085 ghcr.io/ana/mine'))).toEqual([])
    expect(refused({ url: 'http://127.0.0.1:9876' }, 'mine')).toEqual([])
    expect(refused({ url: 'http://127.0.0.1:9876' }, 'burp')).toEqual(['burp-mcp'])
    expect(refused(run('docker run ghcr.io/github/github-mcp-server'))).toEqual(['github-mcp'])
  })
})

describe('the `connector` field (core/catalog-format.md R23)', () => {
  const item = (id: string, more: object) => ({ id, repo: `acme/${id}`, kind: 'mcp', i: { t: 'info', msg: 'x' }, ...more }) as unknown as CatalogItem

  it('the catalog has no problem, and one with a connector nobody would recognise does', () => {
    expect(connectorItemProblems(items)).toEqual([])
    const bad = (m: object) => connectorItemProblems([item('a', m)])
    expect(bad({})).toEqual([expect.stringContaining('fill in "connector"')])
    // An address on this computer without a name, and an image anybody may build, say nothing.
    expect(bad({ connector: { urls: ['http://localhost:8080'] } })).toHaveLength(1)
    expect(bad({ i: { t: 'cmd', c: ['claude mcp add a -- docker run -i node'] } })).toHaveLength(1)
    expect(bad({ i: { t: 'cmd', c: ['claude mcp add a http://localhost:8080'] } })).toEqual([])
    expect(bad({ connector: { npm: ['x'] } })).toEqual([])
    expect(bad({ kind: 'app', connector: { npm: ['x'] } })).toEqual([expect.stringContaining('only for kind')])
    expect(connectorItemProblems([item('a', { connector: { npm: ['x'] } }), item('b', { connector: { npm: ['x'] } })])).toEqual([expect.stringContaining('npm:x is already what a runs')])
  })

  it.each([
    [null], [{}], [[]], [{ npm: [] }], [{ npm: 'x' }], [{ npm: ['x', 'x'] }], [{ npm: ['x@1.0.0'] }], [{ npm: ['./x'] }], [{ pypi: ['A_b'] }], [{ images: ['node'] }], [{ images: ['ghcr.io/a/b:v1'] }],
    [{ urls: ['ftp://x'] }], [{ urls: ['https://u:p@x.example'] }], [{ urls: ['https://x.example?a=1'] }], [{ programs: ['docker'] }], [{ programs: ['npx'] }], [{ programs: ['bin/x'] }], [{ names: ['--'] }], [{ other: ['x'] }],
  ])('refuses %j', (f) => expect(connectorProblem(f)).not.toBe(''))

  it('a wrong or newer shape in a downloaded catalog breaks nothing and matches nothing', () => {
    for (const connector of [null, 3, 'x', [], { npm: 'x' }, { npm: [3, null, 'good'] }, { future: ['x'], npm: ['good'] }]) expect(() => connectorItems(run('npx good'), [item('a', { connector })])).not.toThrow()
    expect(connectorItems(run('npx good'), [item('a', { connector: { future: ['x'], npm: [3, 'good'] } })])).toEqual(['a'])
  })

  it('a private catalog may say it, and a private item that runs what a forbidden one does is refused', () => {
    const cat = JSON.parse(readFileSync(new URL('../../../catalog/catalog.json', import.meta.url), 'utf8')) as Catalog
    const own = { id: 'team-docs', name: 'Team docs', repo: 'team/docs', kind: 'mcp', env: ['ccpc'], os: {}, i: { t: 'info', msg: 'x' }, connector: { npm: ['@upstash/context7-mcp'] } }
    const merged = mergePrivateCatalog(cat, { version: 1, items: [own] })
    expect(merged.problems).toEqual([])
    const byId = Object.fromEntries([...items, merged.catalog.items.at(-1)!].map((m) => [m.id, m]))
    expect(refusedItems(['team-docs'], byId, [{ scope: 'machine', file: 'p.json', policy: { version: 1, forbidden: { items: ['context7'], owners: [] }, required: [] } as never }])).toMatchObject([{ id: 'team-docs', runs: 'context7' }])
    expect(mergePrivateCatalog(cat, { version: 1, items: [{ ...own, connector: { npm: 'x' } }] }).problems).toHaveLength(1)
    // The reading of a catalog never judges the field: an app from before it, and one before the next change, take the whole file.
    expect(validateCatalog({ ...cat, items: [{ ...cat.items[0], connector: { future: 1 } }], packs: [] })).toEqual([])
  })
})

it('a package that deno runs needs its exact version too', () => {
  expect(unpinnedPackages('deno run -A npm:a')).toEqual([{ runner: 'deno run', pkg: 'a' }])
  expect(unpinnedPackages('deno run -A npm:@s/a@1.0.0/bin && deno x b@1.0.0 && deno run x.ts && deno task build')).toEqual([])
})