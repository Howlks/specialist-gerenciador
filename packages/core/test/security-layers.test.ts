// The layers of the security analysis (planned/security-phase-2.md R14, site/security-and-seals.md R22): the layer of each
// finding, the order, when a layer ran and when `pacotes` shows.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SECURITY_LAYERS, findingLayer, installationLines, runsPackage, securityLayers } from '../src/security-layers.ts'

const checks = (ok: Partial<Record<string, boolean | null>>) =>
  ['origem', 'licenca', 'manutencao', 'popular', 'comunidade', 'oficial', 'comandos', 'conteudo'].map((id) => ({ id, ok: id in ok ? ok[id]! : true }))
const plugin = { t: 'cmd', c: ['claude plugin install x@claude-plugins-official'] }
const ids = (list: ReturnType<typeof securityLayers>) => (list ?? []).map((l) => l.id)

describe('the layer of a finding (R14)', () => {
  it('a package finding is `pacotes`, even with a file or a reputation id', () => {
    expect(findingLayer({ id: 'pacote-vulneravel', package: 'npm:x@1.0.0' })).toBe('pacotes')
    expect(findingLayer({ id: 'pacote-recente', package: 'npm:x@1.0.0', file: '.mcp.json' })).toBe('pacotes')
    expect(findingLayer({ id: 'novo', package: 'npm:x@1.0.0' })).toBe('pacotes')
  })
  it('the five reputation findings are `reputacao`', () => {
    for (const id of ['sem-licenca', 'nao-comercial', 'arquivado', 'parado', 'novo']) expect(findingLayer({ id })).toBe('reputacao')
  })
  it('an instruction file is `instrucoes`, another file is `codigo`', () => {
    for (const file of ['SKILL.md', 'skills/a/SKILL.md', 'CLAUDE.md', 'docs/AGENTS.md', '.claude/agents/x.md', 'plugins/p/commands/go.md', 'skills/a/references/b.md'])
      expect(findingLayer({ id: 'instrucao-escondida', file }), file).toBe('instrucoes')
    for (const file of ['src/index.js', 'hooks/hooks.json', 'README.md', 'skills/a/run.py', 'agents.md.bak'])
      expect(findingLayer({ id: 'envia-dados', file }), file).toBe('codigo')
  })
  it('a finding with no file and no package, other than reputation, is `instalacao`', () => {
    expect(findingLayer({ id: 'sudo' })).toBe('instalacao')
    expect(findingLayer({ id: 'script-internet', file: '  ', package: '' })).toBe('instalacao')
  })
})

describe('the layers of an item (R14)', () => {
  it('without `security`, null', () => {
    expect(securityLayers({ i: plugin })).toBeNull()
    expect(securityLayers(null)).toBeNull()
  })
  it('the order is the list, and `pacotes` shows only when the plan runs a package or a finding names one', () => {
    expect(SECURITY_LAYERS).toEqual(['instalacao', 'instrucoes', 'codigo', 'pacotes', 'reputacao'])
    expect(ids(securityLayers({ i: plugin, security: { checks: checks({}), findings: [] } }))).toEqual(['instalacao', 'instrucoes', 'codigo', 'reputacao'])
    expect(ids(securityLayers({ i: { t: 'cmd', c: ['claude mcp add x -- npx -y x@1.2.3'] }, security: { checks: checks({}), findings: [] } }))).toEqual([...SECURITY_LAYERS])
    const cited = securityLayers({ i: plugin, security: { checks: checks({}), findings: [{ id: 'pacote-recente', level: 'info', package: 'npm:y@2.0.0' }] } })
    expect(ids(cited)).toEqual([...SECURITY_LAYERS])
    expect(cited!.find((l) => l.id === 'pacotes')).toEqual({ id: 'pacotes', read: true, findings: [{ id: 'pacote-recente', level: 'info', package: 'npm:y@2.0.0' }] })
  })
  it('a layer ran when its check has a result; `instrucoes` and `codigo` share `conteudo`', () => {
    const app = securityLayers({ i: { t: 'open', win: 'https://x.dev/setup.exe' }, security: { checks: checks({ conteudo: null, comandos: null }), findings: [] } })!
    expect(app.map((l) => [l.id, l.read])).toEqual([['instalacao', false], ['instrucoes', false], ['codigo', false], ['reputacao', true]])
    const read = securityLayers({ i: plugin, security: { checks: checks({ conteudo: false, comandos: false }), findings: [] } })!
    expect(read.map((l) => l.read)).toEqual([true, true, true, true])
    // Reputation ran when any of its four checks has a result.
    const none = { licenca: null, manutencao: null, popular: null, comunidade: null }
    expect(securityLayers({ i: plugin, security: { checks: checks(none), findings: [] } })!.at(-1)!.read).toBe(false)
    expect(securityLayers({ i: plugin, security: { checks: checks({ ...none, comunidade: false }), findings: [] } })!.at(-1)!.read).toBe(true)
    // With no install line there was nothing to read, even with `comandos` answered.
    expect(securityLayers({ i: { t: 'repo', url: 'https://github.com/a/b' }, security: { checks: checks({}), findings: [] } })![0]).toMatchObject({ id: 'instalacao', read: false })
    expect(securityLayers({ i: { t: 'pip', pkgs: 'x==1.0' }, security: { checks: checks({}), findings: [] } })![0]).toMatchObject({ id: 'instalacao', read: true })
    // `origem` and `oficial` are no layer's.
    expect(securityLayers({ i: plugin, security: { checks: [{ id: 'origem', ok: true }, { id: 'oficial', ok: true }], findings: [] } })!.map((l) => l.read)).toEqual([false, false, false, false])
  })
  it('each finding goes to its layer, in its order, and a layer that did not run still keeps its findings', () => {
    const findings = [
      { id: 'sudo', level: 'warning' },
      { id: 'novo', level: 'warning' },
      { id: 'hooks', level: 'info', file: 'hooks/hooks.json' },
      { id: 'credenciais', level: 'warning', file: 'skills/a/SKILL.md' },
      { id: 'ofuscado', level: 'risk', file: 'dist/a.js' },
    ]
    const layers = securityLayers({ i: plugin, security: { checks: checks({ conteudo: null }), findings } })!
    expect(Object.fromEntries(layers.map((l) => [l.id, l.findings.map((a) => a.id)]))).toEqual({ instalacao: ['sudo'], instrucoes: ['credenciais'], codigo: ['hooks', 'ofuscado'], reputacao: ['novo'] })
    expect(layers.find((l) => l.id === 'codigo')!.read).toBe(false)
  })
  it('a finding without a text id is dropped', () => {
    const layers = securityLayers({ i: plugin, security: { checks: checks({}), findings: [null, { level: 'risk' }, { id: 7 }, { id: 'sudo', level: 'warning' }] as never } })!
    expect(layers.flatMap((l) => l.findings)).toEqual([{ id: 'sudo', level: 'warning' }])
  })
  it('no finding of the real catalog is left out', () => {
    const catalog = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')) as { items: { id: string; i?: unknown; security?: { findings?: unknown[] } }[] }
    const withSecurity = catalog.items.filter((m) => m.security)
    expect(withSecurity.length).toBeGreaterThan(50)
    for (const m of withSecurity) expect(securityLayers(m)!.reduce((n, l) => n + l.findings.length, 0), m.id).toBe(m.security!.findings?.length ?? 0)
  })
})

describe('the plan runs a package', () => {
  it('`pacotes` is not read for an analysis that could not query the registries', () => {
    const npx = { t: 'cmd', c: ['npx -y x@1.0.0'] }
    expect(securityLayers({ i: npx, security: { checks: checks({}), findings: [] } }, { packagesRead: false })!.find((l) => l.id === 'pacotes')!.read).toBe(false)
    expect(securityLayers({ i: npx, security: { checks: checks({}), findings: [] } })!.find((l) => l.id === 'pacotes')!.read).toBe(true)
  })
  it('the install lines the `comandos` check reads, with `uv pip install` of a pip item', () => {
    expect(installationLines({ t: 'one', all: ['a', '  '], win: 'w', c: ['c'] })).toEqual(['c', 'a', 'w'])
    expect(installationLines({ t: 'pip', pkgs: 'x==1.0 y==2.0' })).toEqual(['uv pip install x==1.0 y==2.0'])
    expect(installationLines(undefined)).toEqual([])
  })
  it('npx, bunx, pnpm dlx and uvx, the ones the analysis queries', () => {
    for (const c of ['npx -y x@1.0.0', 'claude mcp add x -- npx x@1.0.0', 'bunx x@1.0.0', 'pnpm dlx x@1.0.0', 'uvx x@1.0.0', 'claude mcp add x -- uvx --from x==1.0 x'])
      expect(runsPackage({ t: 'cmd', c: [c] }), c).toBe(true)
    expect(runsPackage({ t: 'one', all: ['npx x@1.0.0'] })).toBe(true)
    // A git or URL address is not a registry package: nothing is queried (ghidra-mcp).
    for (const c of ['uv tool install x==1.0.0', 'npm install -g x', 'git clone https://github.com/a/npx', 'claude plugin install x@y', 'pnpm install', 'claude mcp add g -- uvx --python 3.12 --from git+https://github.com/a/b b-mcp', 'npx github:owner/repo'])
      expect(runsPackage({ t: 'cmd', c: [c] }), c).toBe(false)
    expect(runsPackage(undefined)).toBe(false)
  })
})
