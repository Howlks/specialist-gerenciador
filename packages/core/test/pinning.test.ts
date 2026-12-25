// What the install takes is fixed (security-phase-2 R2, R4, R16): the analyzed commit in the plan, exact versions in the
// install lines (core rule and build validation) and a full commit in `security.commit` (core and build validation).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { validatePinning } from '../../../scripts/validate.mjs'
import { normalizeCatalog, validateCatalog } from '../src/catalog.ts'
import { downloadsRepository } from '../src/filters.ts'
import { checkoutSteps, installLines, lineStates, PIN_COMMITS, pinnedCommit, pinnedNpm, shownTexts, unpinnedInstall, unpinnedPackages } from '../src/pinning.ts'
import { itemSteps } from '../src/plan.ts'
import type { Catalog, CatalogItem } from '../src/types.ts'

const H = '/casa/ana'
const BASE = '/casa/ana/SpecialistAgent'
const COMMIT = 'b5b01ac4f889a1d2c3e4f5a6b7c8d9e0f1a2b3c4'
const ctx = { os: 'linux' as const, base: BASE, home: H, torch: 'cpu', seen: new Set<string>(), join, pinCommits: true }
const ROOT = join(__dirname, '..', '..', '..')

const item = (m: Record<string, unknown>) =>
  ({ id: 'x', name: 'X', repo: 'Dono/Projeto', kind: 'app', env: ['app'], os: { win: 1, mac: 1, linux: 1 }, deps: [], need: [], cats: [], req: {}, gh: {}, ...m }) as unknown as CatalogItem
const repo = (url: string, security?: unknown) => item({ i: { t: 'repo', url, dir: 'projeto', all: ['npm install'] }, security })
const skilldir = (url: string, security?: unknown) => item({ i: { t: 'skilldir', url, dir: 'projeto' }, security })
const args = (m: CatalogItem) => itemSteps(m, { ...ctx, seen: new Set() }).steps.map((s) => (s.type === 'exec' ? `${s.file} ${s.args.join(' ')}${s.afterClone ? ' [afterClone ' + s.afterClone + ']' : ''}` : s.type))

describe('the plan installs the analyzed commit (R2)', () => {
  it('a repo with security.commit and the scanned address: clone, then fetch and checkout of that commit, only after a fresh clone', () => {
    const dir = join(BASE, 'projeto')
    expect(args(repo('https://github.com/Dono/Projeto', { commit: COMMIT }))).toEqual([
      `git clone --depth 1 https://github.com/Dono/Projeto projeto`,
      `git fetch --depth 1 origin ${COMMIT} [afterClone ${dir}]`,
      `git checkout --detach ${COMMIT} [afterClone ${dir}]`,
      'shell',
    ])
    const steps = itemSteps(repo('https://github.com/Dono/Projeto', { commit: COMMIT }), ctx).steps
    expect(steps.slice(1, 3).map((s) => s.type === 'exec' && s.cwd)).toEqual([dir, dir])
  })

  it('a skilldir with security.commit goes to that commit in ~/.claude/skills', () => {
    const dest = join(H, '.claude', 'skills', 'projeto')
    expect(args(skilldir('https://github.com/Dono/Projeto', { commit: COMMIT })).slice(1)).toEqual([`git fetch --depth 1 origin ${COMMIT} [afterClone ${dest}]`, `git checkout --detach ${COMMIT} [afterClone ${dest}]`])
  })

  it('the address matches ignoring case and with or without .git', () => {
    for (const url of ['https://github.com/dono/projeto', 'https://GitHub.com/DONO/projeto.git']) expect(pinnedCommit(repo(url, { commit: COMMIT }))).toBe(COMMIT)
  })

  it('without security.commit, with another address or with a commit that is not 40 hex, the clone takes HEAD as before', () => {
    const headOnly = ['git clone --depth 1 https://github.com/Dono/Projeto projeto', 'shell']
    expect(args(repo('https://github.com/Dono/Projeto'))).toEqual(headOnly)
    expect(args(repo('https://github.com/Dono/Projeto', { level: 'ok' }))).toEqual(headOnly)
    expect(args(repo('https://github.com/Dono/Projeto', { commit: 'b5b01ac4f889' }))).toEqual(headOnly)
    expect(args(repo('https://github.com/Dono/Projeto', { commit: '--upload-pack=x' }))).toEqual(headOnly)
    for (const url of ['https://github.com/Outro/Projeto', 'https://gitlab.com/Dono/Projeto', 'https://github.com/Dono/Projeto/tree/main', 'https://github.com/Dono/Projeto-fork']) {
      expect(pinnedCommit(repo(url, { commit: COMMIT })), url).toBeNull()
    }
    // Only repo and skilldir: a plugin through a marketplace or a skill through `npx skills add` does not change in this phase.
    expect(pinnedCommit(item({ i: { t: 'cmd', c: ['claude plugin install x'] }, security: { commit: COMMIT } }))).toBeNull()
  })

  it('is on now that the update follows the commit (PIN_COMMITS, update-check R23); pinCommits: false still clones HEAD', () => {
    expect(PIN_COMMITS).toBe(true)
    const kinds = (pinCommits: boolean | undefined) =>
      itemSteps(repo('https://github.com/Dono/Projeto', { commit: COMMIT }), { ...ctx, seen: new Set(), pinCommits }).steps.map((s) => (s.type === 'exec' ? `${s.file} ${s.args[0]}` : s.type))
    expect(kinds(undefined)).toEqual(['git clone', 'git fetch', 'git checkout', 'shell'])
    expect(kinds(false)).toEqual(['git clone', 'shell'])
  })

  it('the update can reuse the same two steps, without the fresh-clone condition', () => {
    expect(checkoutSteps('/p', COMMIT).map((s) => s.type === 'exec' && [s.args.join(' '), s.afterClone])).toEqual([
      [`fetch --depth 1 origin ${COMMIT}`, undefined],
      [`checkout --detach ${COMMIT}`, undefined],
    ])
    // A full clone fetches without --depth, so it stays full.
    expect(checkoutSteps('/p', COMMIT, { shallow: false }).map((s) => s.type === 'exec' && s.args.join(' '))).toEqual([`fetch origin ${COMMIT}`, `checkout --detach ${COMMIT}`])
  })
})

describe('exact versions in the install lines (R4)', () => {
  const bad = (line: string) => unpinnedPackages(line).map((u) => `${u.runner} ${u.pkg}`)

  it('rejects @latest, another tag, a range, a package without a version and a git address without a commit', () => {
    expect(bad('npx -y skills@latest add a/b -a claude-code -g -y')).toEqual(['npx skills@latest'])
    expect(bad('npx -y skills add a/b')).toEqual(['npx skills'])
    expect(bad('claude mcp add --scope user p -- npx @playwright/mcp@next')).toEqual(['npx @playwright/mcp@next'])
    expect(bad('npx -y foo@^1.2.0')).toEqual(['npx foo@^1.2.0'])
    expect(bad('npx foo@~1.2.0 && npx bar@>=1 && npx baz@*')).toEqual(['npx foo@~1.2.0', 'npx bar@>=1', 'npx baz@*'])
    expect(bad('bunx -p tool cmd')).toEqual(['bunx tool'])
    expect(bad('pnpm dlx create-x')).toEqual(['pnpm dlx create-x'])
    expect(bad('npx git+https://github.com/a/b')).toEqual(['npx git+https://github.com/a/b'])
    expect(bad('npx')).toEqual(['npx '])
    expect(bad('claude mcp add --scope user b -- uvx mcp-for-blender')).toEqual(['uvx mcp-for-blender'])
    expect(bad('uvx ruff@latest check')).toEqual(['uvx ruff@latest'])
    expect(bad('uvx --python 3.12 --from git+https://github.com/a/b b-mcp --porta 1')).toEqual(['uvx git+https://github.com/a/b'])
    expect(bad('uvx --from pkg>=1.0 cmd')).toEqual(['uvx pkg>=1.0'])
    expect(bad('uv tool install specify-cli')).toEqual(['uv tool install specify-cli'])
    expect(bad('uv tool install --python 3.12 tool==1.*')).toEqual(['uv tool install tool==1.*'])
    expect(bad('uv tool install --python 3.12 git+https://github.com/a/b')).toEqual(['uv tool install git+https://github.com/a/b'])
    expect(bad('uv tool install tool@1.2.3')).toEqual(['uv tool install tool@1.2.3'])
  })

  it('checks the extra packages of --with, -w and --with-editable, which uv downloads too', () => {
    expect(bad('uvx --with requests foo@1.0')).toEqual(['uvx requests'])
    expect(bad('uvx -w a==1.0,b foo@1.0')).toEqual(['uvx b'])
    expect(bad('uvx --with=requests>=2 foo@1.0')).toEqual(['uvx requests>=2'])
    expect(bad('uvx --with-editable ./pasta foo@1.0')).toEqual(['uvx ./pasta'])
    expect(bad('uv tool install foo==1.0 --with bar')).toEqual(['uv tool install bar'])
    expect(bad('uvx --with requests foo')).toEqual(['uvx foo', 'uvx requests'])
    expect(bad('uvx --with requests==2.32.3 foo@1.0')).toEqual([])
    expect(bad('uv tool install foo==1.0 --with bar==2.0 -w baz==3.0')).toEqual([])
    // After the tool name in uvx, --with is the tool's own option.
    expect(bad('uvx foo@1.0 --with x')).toEqual([])
  })

  it('reads a runner inside a quoted command', () => {
    expect(bad('bash -c "npx foo"')).toEqual(['npx foo'])
    expect(bad("powershell -Command 'uvx bar ; npx -y baz@1.0.0'")).toEqual(['uvx bar'])
    expect(bad('bash -c "npx -y foo@1.2.3 && uv tool install x==1.0"')).toEqual([])
  })

  it('accepts an exact version on npm and PyPI and a git address with the full commit', () => {
    for (const line of [
      'npx -y skills@1.9.1 add a/b --skill \'*\' -a claude-code -g -y',
      'cmd /c npx -y @mobilenext/mobile-mcp@1.0.20',
      'npx --yes img2threejs@0.2.0 install',
      'npx -y foo@2.0.0-rc.1',
      'npx -p pkg@1.2.3 -p @s/b@4.5.6 cmd',
      'npx --package=pkg@1.2.3 cmd',
      'bunx tool@1.0.0',
      'pnpm dlx create-x@3.1.0',
      'npx github:a/b#1e980252087b2479a21b9ca6d82d5829538651a7',
      'claude mcp add --scope user b -- uvx mcp-for-blender@2.3.3',
      `uvx --python 3.12 --from git+https://github.com/a/b@${COMMIT} b-mcp --ghidra-server http://127.0.0.1:8080/`,
      'uvx --from pkg[extra]==1.0.0 cmd',
      'uv tool install specify-cli==1.4.5',
      'uv tool install --python 3.12 mitmproxy2swagger==0.15.0',
      `uv tool install --python 3.12 git+https://github.com/a/b@${COMMIT}`,
      'npm install && uv sync && git clone https://github.com/a/b',
    ]) {
      expect(unpinnedPackages(line), line).toEqual([])
    }
  })

  it('the build validation refuses an item with an unpinned line in cmd, one or repo.all, and accepts the pinned one', () => {
    // What names no version on purpose is R20's own test, below.
    const errors = (i: unknown) => validatePinning({ i }, 'item x').filter((e: string) => e.includes('sem versão exata'))
    expect(errors({ t: 'cmd', c: ['npx -y skills@latest add a/b'] }).join()).toMatch(/item x: npx "skills@latest" sem versão exata/)
    expect(errors({ t: 'one', win: 'npx foo', mac: 'uvx bar' })).toHaveLength(2)
    expect(errors({ t: 'repo', url: 'https://github.com/a/b', dir: 'b', all: ['npm install', 'npx -y playwright install chromium'] })).toHaveLength(1)
    expect(errors({ t: 'cmd', c: ['uv tool install x==1.2.3', 'npx -y x@1.2.3'] })).toEqual([])
    expect(installLines({ t: 'repo', all: ['a'], c: ['b'], win: '', mac: 'c' })).toEqual(['b', 'a', 'c'])
  })

  it('the texts that tell the person to run a package need the exact version too (catalog-validation R16)', () => {
    const errors = (m: Record<string, unknown>) => validatePinning({ i: { t: 'info', msg: 'oi' }, ...m }, 'item x')
    expect(errors({ run: 'Rode uvx mcp-for-blender install-addon.' }).join()).toMatch(/uvx "mcp-for-blender" sem versão exata/)
    expect(errors({ en: { note: 'Run npx ccusage@latest' } })).toHaveLength(1)
    expect(errors({ i: { t: 'info', msg: 'No terminal: npx -y ccstatusline@latest' } })).toHaveLength(1)
    expect(errors({ run: 'Rode uvx mcp-for-blender@2.3.3 install-addon.', en: { run: 'Run npx ccusage@20.1.2', msgWin: 'npx skills@1.9.1 add a/b' } })).toEqual([])
    expect(shownTexts({ run: 'a', note: ' ', i: { msg: 'b', msgWin: 'c', msgMac: 'd' }, en: { run: 'e', note: 'f', msg: 'g' } })).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  })

  it('every install line of the real catalog is pinned, and the skills installer with a version still counts as downloading the repository', () => {
    const cat = JSON.parse(readFileSync(join(ROOT, 'data', 'catalog.json'), 'utf8')) as { items: CatalogItem[] }
    expect(cat.items.flatMap((m) => validatePinning(m, `item ${m.id}`))).toEqual([])
    const skills = cat.items.filter((m) => (m.i.c || []).some((c) => /skills@\d/.test(c)))
    expect(skills.length).toBeGreaterThan(0)
    for (const m of skills) expect(downloadsRepository(m), m.id).toBe(true)
  })
})

describe('an install without a fixed version says so (catalog-validation R20)', () => {
  const state = (...c: string[]) => lineStates({ t: 'cmd', c }).map((x) => x.state)

  it('pinned: an exact npm or PyPI version, a skill at a commit, a script whose every address names a version', () => {
    for (const line of [
      'npm install -g n8n@2.50.15',
      'npx -y foo@1.0.0',
      'uv tool install --python 3.12 foo==1.0.0',
      'claude mcp add --scope user x -- npx -y foo@1.0.0',
      `npx -y skills@1.9.1 add dono/projeto#${COMMIT} -g -y`,
      `npx --yes img2threejs@0.2.0 install --ref ${COMMIT}`,
      'curl -fsSL https://terminal-browser.sh/install/v/v0.19.0 | bash',
      `curl -fsSL https://raw.githubusercontent.com/a/b/${COMMIT}/install.sh | sh`,
    ]) expect(state(line), line).toEqual(['pinned'])
  })

  it('unpinned: no version, a tag, a skill or an installer without its commit, a marketplace plugin, and any command it does not know', () => {
    for (const line of [
      'npm install -g n8n',
      'npm install -g n8n@latest',
      'npm install -g a@1.0.0 b',
      'npx -y skills@1.9.1 add dono/projeto -g -y',
      'npx -y skills@1.9.1 add dono/projeto#main -g -y',
      'npx --yes img2threejs@0.2.0 install',
      'npx --yes img2threejs@0.2.0 install --ref main',
      'claude plugin marketplace add dono/projeto',
      'claude plugin install x@y',
      'brew install foo',
      'gh extension install dono/projeto',
      'bash -c "npx -y foo@1.0.0"',
      'curl -fsSL https://x.dev/install.sh | bash',
      'irm https://x.dev/install.ps1 | iex',
      'curl -fsSL https://x.dev/v1.2.3/a.sh https://x.dev/b.sh | bash',
      'curl -fsSL https://x.dev/v1.2.3/a.sh | bash && npm install -g foo',
    ]) expect(state(line), line).toEqual(['unpinned'])
  })

  it('none: a remote server, the folder already cloned and a program an earlier line installed at a fixed version', () => {
    expect(state('claude mcp add --transport http x https://x.dev/mcp')).toEqual(['none'])
    expect(state('npm install', 'uv sync')).toEqual(['none', 'none'])
    expect(state('npm install -g foo@1.0.0', 'foo setup')).toEqual(['pinned', 'none'])
    expect(state('npm install -g foo', 'foo setup')).toEqual(['unpinned', 'unpinned'])
    expect(state('claude plugin marketplace add ./', 'claude plugin install x@y')).toEqual(['none', 'none'])
    expect(lineStates({ t: 'info', msg: 'oi' })).toEqual([])
    expect(lineStates({ t: 'pip', dir: 'x', pkgs: 'a==1.0 b' }).map((x) => x.state)).toEqual(['pinned', 'unpinned'])
  })

  it('what claude mcp add launches counts behind a shell too, and a program already here downloads nothing', () => {
    expect(state('claude mcp add x -- cmd /c npx -y foo')).toEqual(['unpinned'])
    expect(state('claude mcp add x -- cmd /c npx -y foo@1.0.0')).toEqual(['pinned'])
    expect(state('claude mcp add x -- sh -c "npx -y foo@1.0.0 && npx -y bar"')).toEqual(['unpinned'])
    expect(state('claude mcp add x -- npm exec --yes foo')).toEqual(['unpinned'])
    expect(state('claude mcp add x -- node server.js')).toEqual(['none'])
  })

  it('the clone of a repository other than the item counts, since no analyzed commit fits it', () => {
    const i = { t: 'repo', url: 'https://github.com/Outro/Projeto', dir: 'p', all: ['npm install'] } as never
    expect(unpinnedInstall({ repo: 'Dono/Projeto', i })).toEqual(['git clone https://github.com/Outro/Projeto'])
    expect(unpinnedInstall({ repo: 'outro/projeto', i })).toEqual([])
  })

  it('a kind of install nobody taught here counts too, unless it names a full commit', () => {
    expect(unpinnedInstall({ i: { t: 'novo', file: 'a.md' } as never })).toEqual(['novo'])
    expect(unpinnedInstall({ i: { t: 'novo', file: 'a.md', commit: 'main' } as never })).toEqual(['novo'])
    expect(unpinnedInstall({ i: { t: 'novo', file: 'a.md', commit: COMMIT } as never })).toEqual([])
  })

  it('the build refuses an undeclared one, a needless declaration, another value and a note missing in a language', () => {
    const errors = (m: Record<string, unknown>) => validatePinning(m, 'item x').join()
    const loose = { t: 'cmd', c: ['npm install -g foo'] }
    const fixed = { t: 'cmd', c: ['npm install -g foo@1.0.0'] }
    expect(errors({ i: loose })).toMatch(/item x: instala sem versão fixa em "npm install -g foo"/)
    expect(errors({ i: { t: 'cmd', c: ['instalador-novo foo'] } })).toMatch(/instala sem versão fixa/)
    expect(errors({ i: loose, unpinned: 1 })).toBe('')
    expect(errors({ i: loose, unpinned: true })).toMatch(/"unpinned" só pode ser 1/)
    expect(errors({ i: fixed })).toBe('')
    expect(errors({ i: fixed, unpinned: 1 })).toMatch(/"unpinned" sem nenhum comando/)
    expect(errors({ i: fixed, unpinnedNote: 1, note: 'a' })).toMatch(/"unpinnedNote" só pode ser 1, com "note" e "en.note"/)
    expect(errors({ i: fixed, unpinnedNote: 1, note: 'a', en: { note: 'b' } })).toBe('')
    expect(errors({ i: fixed, installNote: 1, note: 'a' })).toMatch(/"installNote" só pode ser 1, com "note" e "en.note"/)
    expect(errors({ i: fixed, installNote: 1, note: 'a', en: { note: 'b' } })).toBe('')
  })

  it('the programs fixed here stay fixed in the real catalog, and those that cannot be say it in both languages', () => {
    const cat = JSON.parse(readFileSync(join(ROOT, 'data', 'catalog.json'), 'utf8')) as { items: (CatalogItem & { en?: { note?: string } })[] }
    const text = (part: string) => cat.items.flatMap((m) => installLines(m.i)).filter((l) => l.includes(part))
    expect(text('img2threejs@')).toEqual([expect.stringMatching(/ install --ref [0-9a-f]{40}$/)])
    expect(text('terminal-browser.sh/')).toEqual([expect.stringContaining('/install/v/v')])
    for (const pkg of ['@musistudio/claude-code-router', '@cloudcli-ai/cloudcli', 'pixel-agents', 'n8n']) {
      const lines = text(` ${pkg}`).filter((l) => l.startsWith('npm install'))
      expect(lines.length, pkg).toBeGreaterThan(0)
      for (const l of lines) expect(state(l), l).toEqual(['pinned'])
    }
    const told = cat.items.filter((m) => m.unpinnedNote)
    expect(told.length).toBeGreaterThanOrEqual(4)
    for (const m of told) expect([m.note, m.en?.note].every(Boolean), m.id).toBe(true)
  })
})

describe('security.commit is a full commit (R16)', () => {
  const base = JSON.parse(readFileSync(join(ROOT, 'catalog', 'catalog.json'), 'utf8')) as Catalog
  const withCommit = (commit: unknown) => {
    const cat = structuredClone(base)
    cat.items[0]!.security = { ...((cat.items[0]!.security as object) || {}), commit }
    return cat
  }

  it('the core refuses a short, uppercase or flag-like commit and accepts 40 lowercase hex', () => {
    for (const commit of ['b5b01ac4f889', '--upload-pack=x', COMMIT.toUpperCase(), 7, null]) {
      expect(validateCatalog(withCommit(commit)).join(), String(commit)).toMatch(/"security\.commit" precisa ser um commit de 40/)
    }
    expect(validateCatalog(withCommit(COMMIT))).toEqual([])
    expect(normalizeCatalog(withCommit(COMMIT)).items[0]!.security).toMatchObject({ commit: COMMIT })
  })

  it('the build validation refuses it too', () => {
    expect(validatePinning({ i: { t: 'info', msg: 'oi' }, security: { commit: '--upload-pack=x' } }, 'item x').join()).toMatch(/item x: "security\.commit"/)
    expect(validatePinning({ i: { t: 'info', msg: 'oi' }, security: { commit: COMMIT } }, 'item x')).toEqual([])
    expect(validatePinning({ i: { t: 'info', msg: 'oi' }, security: { level: 'ok' } }, 'item x')).toEqual([])
  })
})

describe('the version of a global npm program (update-check.md R24)', () => {
  it('is the exact one of the item, and null when it follows the newest', () => {
    const cmd = (...c: string[]) => item({ i: { t: 'cmd', c } })
    expect(pinnedNpm(cmd('npm install -g @a/b@2.4.1'), '@a/b')).toBe('2.4.1')
    expect(pinnedNpm(cmd('uv tool install z', 'npm i --global one@1.0.0 two@2.0.0-rc.1'), 'two')).toBe('2.0.0-rc.1')
    expect(pinnedNpm(cmd('npm install -g @a/b'), '@a/b')).toBeNull()
    expect(pinnedNpm(cmd('npm install -g @a/b@latest'), '@a/b')).toBeNull()
    // Another package, and one that is not global.
    expect(pinnedNpm(cmd('npm install -g @a/bc@1.0.0', 'npm install @a/b@3.0.0'), '@a/b')).toBeNull()
    expect(pinnedNpm(undefined, '@a/b')).toBeNull()
  })
})
