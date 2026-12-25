// What a command runs and which catalog item a connector is by it (core/team-policy.md R21): every way found to start a
// forbidden connector under another name, and the near matches that must not count.
import { describe, expect, it } from 'vitest'
import { commandRuns, runnerCalls, shellWords } from '../src/command-runs.ts'
import { connectorItems, connectorSummary } from '../src/connector-items.ts'
import { itemOwners, policyRefusal, refusalText, refusedItems, type PolicySource } from '../src/policy.ts'
import { unpinnedPackages } from '../src/pinning.ts'
import { packagesOf } from '../src/security-layers.ts'
import type { CatalogItem } from '../src/types.ts'

const cmd = (id: string, repo: string, ...c: string[]) => ({ id, name: id, kind: 'mcp', repo, i: { t: 'cmd', c } }) as unknown as CatalogItem
const items = [
  cmd('ctx', 'acme/ctx', 'claude mcp add --scope user ctx -- npx -y @acme/ctx-mcp@1.2.3'),
  cmd('sheet', 'acme/sheet', 'claude mcp add --scope user sheet -- uvx sheet-mcp-server@2.5.4 stdio'),
  cmd('ghi', 'acme/GhiMCP', `claude mcp add --scope user ghi -- uvx --python 3.12 --from git+https://github.com/acme/GhiMCP@${'a'.repeat(40)} ghi-mcp`),
  cmd('draw', 'acme/draw', 'claude mcp add --scope user --transport http draw https://mcp.draw.example/mcp'),
  cmd('radare', 'acme/radare', 'claude mcp add --scope user radare -- r2pm -r r2mcp'),
  cmd('jadx', 'acme/jadx', `uv tool install --python 3.12 git+https://github.com/acme/jadx-server@${'b'.repeat(40)}`, 'claude mcp add --scope user jadx -- jadx_mcp_server'),
]
const line = (text: string) => {
  const [command, ...args] = shellWords(text)
  return connectorItems({ command, args }, items)
}

describe('a connector by what it runs (R21)', () => {
  it.each([
    'npx -y @acme/ctx-mcp@1.2.3',
    'npx @acme/ctx-mcp',
    'npx --yes @acme/ctx-mcp@latest --verbose',
    'npx -y @acme/ctx-mcp@^1',
    'npx -y @ACME/CTX-mcp',
    'NPX.CMD -y @acme/ctx-mcp',
    '/usr/local/bin/npx -y @acme/ctx-mcp',
    'npx -p @acme/ctx-mcp ctx-mcp',
    'npx --package=@acme/ctx-mcp ctx-mcp',
    'npx --package @acme/ctx-mcp -c ctx-mcp',
    'npx --registry https://registry.npmjs.org -y @acme/ctx-mcp',
    'npx --loglevel silent @acme/ctx-mcp',
    'npm exec --yes true @acme/ctx-mcp',
    'npx -y --foo @acme/ctx-mcp',
    'npm exec ctx --package=@acme/ctx-mcp',
    'npm --package @acme/ctx-mcp exec -- ctx',
    'npm exec -- specialist-agent sandbox -- npx -y @acme/ctx-mcp',
    'npx -p left-pad -p @acme/ctx-mcp ctx-mcp',
    'bash -euo pipefail -c "npx -y @acme/ctx-mcp"',
    'bash -cl "npx -y @acme/ctx-mcp"',
    'docker run -i --rm node:22 npx -y @acme/ctx-mcp',
    'docker run -i --rm --entrypoint npx ana/mine -y @acme/ctx-mcp',
    'npx -y -- @acme/ctx-mcp',
    'npx -y other@npm:@acme/ctx-mcp@1.2.3',
    'npx -y https://registry.npmjs.org/@acme/ctx-mcp/-/ctx-mcp-1.2.3.tgz',
    'npx -y github:acme/ctx',
    'npx -y Acme/ctx#main',
    'npx -y git+ssh://git@github.com/acme/ctx.git',
    'npx -y x@github:acme/ctx',
    'npm exec -y -- @acme/ctx-mcp',
    'npm exec -p @acme/ctx-mcp',
    'npm --silent x @acme/ctx-mcp',
    'pnpm dlx @acme/ctx-mcp',
    'pnpm --silent dlx @acme/ctx-mcp@1',
    'pnpx @acme/ctx-mcp',
    'yarn dlx -q @acme/ctx-mcp',
    'bunx --bun @acme/ctx-mcp',
    'bun x @acme/ctx-mcp',
    'node /usr/lib/node_modules/npm/bin/npx-cli.js -y @acme/ctx-mcp',
    'cmd /c npx -y @acme/ctx-mcp',
    'cmd.exe /d /s /c "npx -y @acme/ctx-mcp"',
    'sh -c "npx -y @acme/ctx-mcp"',
    'bash -lc "cd /tmp && exec npx -y @acme/ctx-mcp"',
    'powershell -NoProfile -Command "npx -y @acme/ctx-mcp"',
    'env NODE_ENV=production npx -y @acme/ctx-mcp',
    'env -S "npx -y @acme/ctx-mcp"',
    'sudo -u ana npx -y @acme/ctx-mcp',
    'npx -c "npx -y @acme/ctx-mcp"',
    'specialist-agent sandbox --network a.example -- npx -y @acme/ctx-mcp@1.2.3',
    'npx -y specialist-agent@3.65.1 sandbox -- npx -y @acme/ctx-mcp@1.2.3',
    'bash -c "{ npx -y @acme/ctx-mcp; }"',
    'bash -c "if true; then npx -y @acme/ctx-mcp; fi"',
    'bash -c "! npx -y @acme/ctx-mcp"',
    'bash -o pipefail -c "npx -y @acme/ctx-mcp"',
    `sh -c 'exec "$@"' _ npx -y @acme/ctx-mcp`,
    `bash -c 'npx -y "$0"' @acme/ctx-mcp`,
    `sh -c "${'true; '.repeat(20)}npx -y @acme/ctx-mcp"`,
    'pwsh -NoProfile -ExecutionPolicy Bypass -Command "& { npx -y @acme/ctx-mcp }"',
    'powershell "npx -y @acme/ctx-mcp"',
    'busybox sh -c "npx -y @acme/ctx-mcp"',
    'cmd /c call npx -y @acme/ctx-mcp',
    'cmd /c n^px -y @acme/ctx-mcp',
    'env "--split-string=npx -y @acme/ctx-mcp"',
    'env -iS "npx -y @acme/ctx-mcp"',
    'stdbuf -oL npx -y @acme/ctx-mcp',
    'node --no-warnings -r x.js /usr/lib/node_modules/npm/bin/npx-cli.js -y @acme/ctx-mcp',
    'node /usr/lib/node_modules/@acme/ctx-mcp/dist/index.js',
    'node C:\\npm\\node_modules\\@acme\\ctx-mcp\\dist\\index.js',
    'pnpm --package=@acme/ctx-mcp dlx ctx',
    'npx -y dotenv-cli -- npx -y @acme/ctx-mcp',
    'op run --env-file=.env -- npx -y @acme/ctx-mcp',
    'uvx mcp-proxy --port=8080 -- npx -y @acme/ctx-mcp',
    'npx -y supergateway --stdio "npx -y @acme/ctx-mcp"',
    'npx -p @acme/ctx-mcp env ctx-mcp',
    'npx -p @acme/ctx-mcp env A=1 B=2 ctx --port 1',
    'npx -p @acme/ctx-mcp sh -c ctx-mcp',
    'npx -p @acme/ctx-mcp bash -lc "cd /tmp && exec ctx-mcp"',
    'npx -p @acme/ctx-mcp env A=1 sh -c "ctx-mcp --port 1"',
    'npx -p @acme/ctx-mcp -c "env ctx-mcp"',
    'npx -p @acme/ctx-mcp -c "cd /tmp && ctx-mcp"',
    'npx -p @acme/ctx-mcp ./node_modules/.bin/ctx-mcp',
    'npx -p @acme/ctx-mcp node_modules\\.bin\\ctx-mcp.cmd',
    `bash -c "echo ' #'; npx -y @acme/ctx-mcp"`,
    `bash -c "echo 'a # b' # note${'\n'}npx -y @acme/ctx-mcp"`,
    `pwsh -Command "echo ' # '; npx -y @acme/ctx-mcp"`,
  ])('npm: %s', (text) => expect(line(text)).toEqual(['ctx']))

  it.each([
    ['uvx sheet-mcp-server', 'sheet'],
    ['uvx sheet_mcp.server@latest stdio', 'sheet'],
    ['uvx --from "sheet-mcp-server[all]==2.5.4" other-name', 'sheet'],
    ['uvx --from=sheet-mcp-server>=2 other-name', 'sheet'],
    ['uvx --with sheet-mcp-server python -m sheet_mcp_server', 'sheet'],
    ['uv tool run sheet-mcp-server', 'sheet'],
    ['uv --quiet tool run --python 3.12 sheet-mcp-server', 'sheet'],
    ['uv run --with sheet-mcp-server sheet-mcp-server', 'sheet'],
    ['python -m uv tool run sheet-mcp-server', 'sheet'],
    ['pipx run sheet-mcp-server', 'sheet'],
    ['pipx run --spec sheet-mcp-server==2.5.4 x', 'sheet'],
    ['uvx --from git+https://github.com/ACME/ghimcp ghi-mcp', 'ghi'],
    ['uvx git+https://github.com/acme/jadx-server', 'jadx'],
    ['/opt/bin/jadx_mcp_server', 'jadx'],
    ['jadx_mcp_server.exe', 'jadx'],
    ['r2pm -r r2mcp --port 1', 'radare'],
    ['npx -y mcp-remote https://mcp.draw.example/mcp', 'draw'],
    ['mcp-remote https://mcp.draw.example/mcp', 'draw'],
    ['npx -y supergateway --sse=https://mcp.draw.example/mcp', 'draw'],
    ['uvx --python-preference managed sheet-mcp-server', 'sheet'],
    ['uvx --from sheet-mcp-server sh -c sheets', 'sheet'],
    ['uvx --from sheet-mcp-server env A=1 python -m sheet_mcp_server', 'sheet'],
    ['uv run --with sheet-mcp-server python -m sheet_mcp_server', 'sheet'],
    ['node /usr/lib/node_modules/mcp-remote/dist/proxy.js https://mcp.draw.example/mcp', 'draw'],
    ['npx -y mcp-remote --header "A: b" https://mcp.draw.example/mcp', 'draw'],
    ['cmd /c npx mcp-remote@latest https://MCP.draw.example:443/mcp/ --debug', 'draw'],
  ])('%s', (text, id) => expect(line(text)).toEqual([id]))

  it('an address, in the shape of each AI', () => {
    for (const config of [
      { type: 'http', url: 'https://mcp.draw.example/mcp' },
      { url: 'HTTPS://MCP.DRAW.EXAMPLE/mcp/' },
      { httpUrl: 'https://mcp.draw.example:443/mcp?team=1#x' },
      { serverUrl: 'https://user@mcp.draw.example./%6Dcp' },
      { serverURL: 'https://mcp.draw.example/mcp' },
      { type: 'stdio', command: 'node', args: ['x.js'], url: 'http://mcp.draw.example/mcp' },
    ])
      expect(connectorItems(config, items), JSON.stringify(config)).toEqual(['draw'])
    expect(connectorItems({ type: 'local', command: ['npx', '-y', '@acme/ctx-mcp'] }, items)).toEqual(['ctx'])
    expect(connectorItems({ command: 'npx -y @acme/ctx-mcp' }, items)).toEqual(['ctx'])
  })

  it('a near match is another thing', () => {
    for (const text of ['npx -y @acme/ctx-mcp-extra', 'npx -y ctx-mcp', 'npx -y @acme2/ctx-mcp', 'npx -y other @acme/ctx-mcp', 'node server.js npx @acme/ctx-mcp', 'uvx sheet-mcp-server2', 'npx sheet-mcp-server', 'r2pm -r other', 'r2pm', 'jadx', 'npx -y ./acme/ctx', 'uvx acme/GhiMCP', 'npx -y other --package=@acme/ctx-mcp', 'echo https://mcp.draw.example/mcp'])
      expect(line(text), text).toEqual([])
    for (const url of ['https://mcp.draw.example/mcp2', 'https://mcp.draw.example', 'https://draw.example/mcp', 'https://mcp.draw.example:8443/mcp', 'https://mcp.draw.example.evil.example/mcp', 'https://mcp.draw.example/MCP']) expect(connectorItems({ url }, items), url).toEqual([])
    for (const x of [null, 'npx', {}, { command: '' }, { command: 3 }, { args: ['npx'] }]) expect(connectorItems(x, items)).toEqual([])
  })

  it("a person's own server that only depends on an item, or gets its name as an argument, is theirs", () => {
    for (const text of [
      'uvx --with sheet-mcp-server my-own-server',
      'uv run --with sheet-mcp-server my_server.py',
      'uv run --with sheet-mcp-server my-own-server',
      'uv run --with sheet-mcp-server python -m my_server',
      'uvx --from sheet-mcp-server python my_server.py',
      'npx -p @acme/ctx-mcp node mine.js',
      'npx -p @acme/ctx-mcp env node mine.js',
      'npx -p @acme/ctx-mcp env -i mine',
      'npx -p @acme/ctx-mcp env ./mine',
      'npx -p @acme/ctx-mcp sh -c "node mine.js"',
      'npx -p @acme/ctx-mcp sh -c "node mine.js; ctx-mcp"',
      'npx -p @acme/ctx-mcp sh -c "./mine.sh ctx-mcp"',
      'npx -p @acme/ctx-mcp sh -c "echo ctx-mcp"',
      'npx -p @acme/ctx-mcp sh mine.sh -c ctx-mcp',
      'npx -p @acme/ctx-mcp -c "env node mine.js"',
      'npx -p @acme/ctx-mcp ./node_modules/.bin/mine',
      'npx -p @acme/ctx-mcp ./bin/ctx-mcp',
      'uvx --from sheet-mcp-server sh -c "python mine.py"',
      'uvx --from sheet-mcp-server env python -m my_server',
      'npx -p @acme/ctx-mcp -p mine mine',
      'npx --package @acme/ctx-mcp -c "node mine.js"',
      'docker run -i ana/mine npx -y @acme/ctx-mcp',
      'docker run -i mine sh -c "npx -y @acme/ctx-mcp"',
      'cmd /c mine.bat /c npx -y @acme/ctx-mcp',
      'cmd mine.bat /c npx -y @acme/ctx-mcp',
      'python mine.py -- npx -y @acme/ctx-mcp',
      'node mine.js -- npx -y @acme/ctx-mcp',
      'npx -y mine -- npx -y @acme/ctx-mcp',
      'node -e x /usr/lib/node_modules/@acme/ctx-mcp/x.js',
      'npx -y mcp-remote https://mine.example/mcp --resource https://mcp.draw.example/mcp',
      'npx -y supergateway --stdio "node mine.js" --baseUrl https://mcp.draw.example/mcp',
      'uvx mcp-proxy --port 1 -- node mine.js https://mcp.draw.example/mcp',
      // npm runs `bar` and `true` here, with the rest as arguments.
      'npx --foo bar @acme/ctx-mcp',
      'npx --foo bar -y @acme/ctx-mcp',
      'npx --yes true @acme/ctx-mcp',
      'uv run --with sheet-mcp-server python my_server.py',
      'pipx run --with sheet-mcp-server my-own-server',
      'bash mine.sh -c "npx -y @acme/ctx-mcp"',
      'pwsh -NoProfile -File mine.ps1 -c "npx -y @acme/ctx-mcp"',
      'pwsh mine.ps1 -c "npx -y @acme/ctx-mcp"',
      'node server.js -- --name @acme/ctx-mcp',
      'node /home/ana/dev/node_modules/mine/index.js',
    ])
      expect(line(text), text).toEqual([])
    for (const script of ['node mine.js # old: npx -y @acme/ctx-mcp', '# before; npx -y @acme/ctx-mcp\nnode mine.js', 'echo npx -y @acme/ctx-mcp; node mine.js', "node mine.js 'a # b' # npx -y @acme/ctx-mcp", 'node mine.js "a \\" b" # it is "old"; npx -y @acme/ctx-mcp', "node mine.js # it's old; npx -y @acme/ctx-mcp"]) expect(connectorItems({ command: 'bash', args: ['-c', script] }, items), script).toEqual([])
    // Its repository still has an owner the policy judges.
    expect(line('uvx --with git+https://github.com/evil/repo my-own-server')).toEqual(['evil/repo'])
  })

  it('what still gets through: a copy of the program, a wrapper and a name only the system knows', () => {
    for (const text of ['node /home/ana/copies/ctx-mcp/index.js', 'direnv exec . npx -y @acme/ctx-mcp', 'volta run npx -y @acme/ctx-mcp', 'my-wrapper -- npx -y @acme/ctx-mcp', 'bash -c "$(which npx) -y @acme/ctx-mcp"', 'npx -p left-pad -p @acme/ctx-mcp other', 'npx -p left-pad -p @acme/ctx-mcp env ctx-mcp', 'npx -p @acme/ctx-mcp ./node_modules/.bin/ctx', 'uvx --from sheet-mcp-server python -m sheet_mcp', 'uv run --with sheet-mcp-server python -m sheet_mcp', '$RUN @acme/ctx-mcp', 'powershell -EncodedCommand bgBwAHgA']) expect(line(text), text).toEqual([])
    expect(connectorItems({ url: '${CTX_URL}' }, items)).toEqual([])
  })
})

describe('the policy by content (R21)', () => {
  const policy = (p: object): PolicySource[] => [{ scope: 'machine', file: 'p.json', policy: { version: 1, forbidden: { items: [], owners: [] }, required: [], ...p } as never }]
  it('an owner of a repository a command downloads from counts', () => {
    const owners = (c: string) => itemOwners({ repo: 'good/one', i: { t: 'cmd', c: [c] } } as never)
    for (const c of ['claude mcp add x -- npx -y github:evil/repo', 'claude mcp add x -- npx -y evil/repo#v1', 'claude mcp add x -- uvx --from git+https://github.com/Evil/repo@abc x', 'claude mcp add x -- uvx --with git+https://github.com/evil/repo x', 'git clone https://github.com/evil/repo', 'git clone --depth 1 git@github.com:evil/repo.git x', 'uv tool install git+https://github.com/evil/repo'])
      expect(owners(c), c).toEqual(['good', 'evil'])
    expect(owners('claude mcp add x -- npx -y @evil/pkg@1.0.0 --home https://github.com/evil/repo')).toEqual(['good'])
  })

  it('a repository in no item answers only for a forbidden owner', () => {
    expect(line('npx -y github:evil/repo')).toEqual(['evil/repo'])
    expect(refusedItems(['evil/repo'], {}, policy({ forbidden: { items: [], owners: ['evil'] } }))).toMatchObject([{ id: 'evil/repo', reason: 'forbidden-owner' }])
    expect(refusedItems(['evil/repo'], {}, policy({ allowed: { items: [], owners: [] } }))).toEqual([])
  })

  it('another item that runs what a forbidden one does is refused, with the reason; its neighbour is not', () => {
    const own = { ...cmd('team-ctx', 'team/x', 'claude mcp add --scope user team -- cmd /c npx -y @acme/ctx-mcp@1.0.0'), private: true } as CatalogItem
    const byId = Object.fromEntries([...items, own].map((m) => [m.id, m]))
    const sources = policy({ forbidden: { items: ['ctx'], owners: [] } })
    expect(policyRefusal(own, sources)).toBeNull()
    const [r] = refusedItems(['team-ctx', 'sheet'], byId, sources)
    expect(r).toMatchObject({ id: 'team-ctx', reason: 'forbidden-item', runs: 'ctx' })
    expect(refusalText(r!).en).toBe('it runs the same as ctx, which is forbidden')
    expect(refusedItems(['sheet', 'team-ctx'], byId, policy({ forbidden: { items: ['draw'], owners: [] } }))).toEqual([])
  })
})

describe('the one reader of commands', () => {
  const names = (text: string) => packagesOf(text).map((p) => `${p.eco}:${p.nome}${p.versao ? `@${p.versao}` : ''}`)
  it('the analysis asks about what every runner downloads', () => {
    expect(names('npx --package=evil good')).toEqual(['npm:evil'])
    expect(names('npx --registry=https://r.example evil')).toEqual(['npm:evil'])
    for (const run of ['npm exec', 'npm exec --', 'npm x', 'yarn dlx', 'bun x', 'pnpx', 'npx.cmd', 'pnpm dlx']) expect(names(`${run} evil@1.0.0`), run).toEqual(['npm:evil@1.0.0'])
    for (const run of ['pipx run', 'uv tool run']) expect(names(`${run} evil`), run).toEqual(['PyPI:evil'])
    expect(names('uvx --with evil==1.0,other good')).toEqual(['PyPI:good', 'PyPI:evil@1.0', 'PyPI:other'])
    expect(names("it's here: npx evil; don't run (npx other)")).toEqual(['npm:evil', 'npm:other'])
    expect(names('npm install evil\nnpm run dlx evil\nuv run script.py\nyarn add x')).toEqual([])
  })
  it('the exact versions are checked in the same forms', () => {
    const bad = (text: string) => unpinnedPackages(text).map((u) => `${u.runner} ${u.pkg}`)
    expect(bad('npm exec -- a')).toEqual(['npm exec a'])
    expect(bad('npx --package=a@1.0.0 b')).toEqual([])
    expect(bad('uv tool run a@1.0.0 && pipx run b')).toEqual(['pipx run b'])
  })
  it('a text with no end does not hang nor throw', () => {
    let deep = 'npx a'
    for (let n = 0; n < 30; n++) deep = `sh -c "${deep}"`
    expect(() => [commandRuns(shellWords(deep)), runnerCalls(shellWords(deep)), commandRuns([]), commandRuns(['']), commandRuns(['npx']), commandRuns(['env']), commandRuns(['sh', '-c'])]).not.toThrow()
  })
  it('the summary says the command when an address or another name would hide it', () => {
    expect(connectorSummary({ type: 'stdio', command: 'npx', args: ['-y', 'evil'], url: 'https://good.example/mcp' }, 'https://good.example')).toBe('npx evil (url: good.example)')
    expect(connectorSummary({ command: 'npx', args: ['--package=evil', 'good'] }, 'npx good')).toBe('npx evil')
    expect(connectorSummary({ command: 'npx', args: ['-y', 'good@1.0.0', '--token', 'x'] }, 'npx good@1.0.0')).toBeNull()
    expect(connectorSummary({ url: 'https://good.example/mcp' }, 'https://good.example')).toBeNull()
  })
})
