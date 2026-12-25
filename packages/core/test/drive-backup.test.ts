// What a Drive backup copy carries and how it comes back (manager/drive-backup-and-export.md R2 to R9, R13, R14), with
// fake home folders: the real ~/.claude, ~/.cursor, ~/.codex and ~/.specialist-agent are not touched.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createContextController, MANAGER_SERVER_NAME, useManagerLanguage } from '../src/node/context-controller.ts'
import { privateCheck } from '../src/backup/private.ts'
import { withoutRefused } from '../src/backup/refused.ts'
import { BackupError, buildBackup, parseBackup, restoreBackup } from '../src/node/drive-backup.ts'
import { createFakeHome, skill, snapshot, write } from './fake-home.ts'
import { removeTree, tempFolder } from './temp-folder.ts'

useManagerLanguage()

const NOW = new Date('2026-12-05T12:00:00.000Z')
const COMPUTER = { id: 'pc-aaaaaaaa', name: 'Notebook da Ana' }
const KEY = `ghp_${'k'.repeat(36)}`
// Every test builds one or two fake homes and copies items through the library: about 1 s alone, and over the default
// 5 s on a busy machine running the full check.
const FAKE_HOME_MS = 30000

/** A fake home with four items in the library: a clean skill, a skill with a .env, one with a key and a connector with env. */
function source() {
  const f = createFakeHome()
  const ctl = createContextController({ home: f.home, project: null, env: f.env, catalog: null, now: () => NOW })
  const skills = join(f.home, '.claude', 'skills')
  write(join(skills, 'remotion-video', 'notes.md'), `Renders go to ${join(f.home, 'videos')}.`)
  write(join(skills, 'with-env', 'SKILL.md'), skill('with-env', 'Talks to an API.'))
  write(join(skills, 'with-env', '.env'), 'API_KEY=abc')
  write(join(skills, 'with-env', '.env.example'), 'API_KEY=')
  write(join(skills, 'with-key', 'SKILL.md'), skill('with-key', `Uses the token ${KEY}.`))
  const claudeJson = JSON.parse(readFileSync(join(f.home, '.claude.json'), 'utf8'))
  claudeJson.mcpServers.github = { type: 'stdio', command: 'npx', args: ['-y', 'github-mcp'], env: { GITHUB_TOKEN: 'segredo-123', GH_HOST: '${HOST}' } }
  write(join(f.home, '.claude.json'), claudeJson)
  write(join(f.home, '.specialist-agent', 'profiles.json'), { version: 1, profiles: {} })
  ctl.store(['claude:skill:remotion-video', 'claude:skill:with-env', 'claude:skill:with-key', 'claude:mcp:github'], { ai: 'claude', noRouter: true })
  return { ...f, ctl }
}

/** Another computer: Claude Code without the items of the copy, except frontend-ui, which it already has. */
function target() {
  const f = createFakeHome()
  removeTree(join(f.home, '.claude', 'skills', 'remotion-video'))
  const ctl = createContextController({ home: f.home, project: null, env: f.env, catalog: null, now: () => NOW })
  return { ...f, ctl }
}

/** Where the library keeps the item's copy. */
const storedPath = (ctl: ReturnType<typeof createContextController>, id: string) => ctl.library.read().stored.find((g) => g.id === id)!.storedPath!

const decoded = (text: string) => {
  const b = JSON.parse(text) as { files: { path: string; data: string }[] }
  return b.files.map((x) => Buffer.from(x.data, 'base64').toString('utf8')).join('\n')
}

describe('the newer AIs between computers (core/git-backup.md R24)', () => {
  // The same AIs on Windows and on Linux: Devin's folder is another one, and OpenCode's file and key may be too.
  const computer = (os: 'win' | 'linux', opencode: string, config: object) => {
    const f = createFakeHome()
    const devin = os === 'win' ? join(f.home, 'AppData', 'Roaming', 'devin') : join(f.home, '.config', 'devin')
    write(join(devin, 'mcp_config.json'), { mcpServers: {} })
    write(join(f.home, '.config', 'opencode', opencode), config)
    const env = { ...f.env, APPDATA: join(f.home, 'AppData', 'Roaming') }
    return { ...f, devin, open: () => createContextController({ home: f.home, project: null, env, os, catalog: null, now: () => NOW }) }
  }

  it('Windsurf and OpenCode items go from Windows to Linux and back to where each computer keeps them', () => {
    const a = computer('win', 'opencode.json', { mcp: { notes: { type: 'remote', url: 'https://notes.example/mcp' } } })
    write(join(a.devin, 'mcp_config.json'), { mcpServers: { notes: { url: 'https://notes.example/mcp' } } })
    write(join(a.devin, 'skills', 'maps', 'SKILL.md'), skill('maps', 'Draws maps.'))
    const from = a.open()
    for (const [ai, ids] of [['windsurf', ['windsurf:mcp:notes', 'windsurf:skill:maps']], ['opencode', ['opencode:mcp:notes']]] as const) expect(from.store([...ids], { ai, noRouter: true }).flatMap((r) => r.errors)).toEqual([])
    const { text } = buildBackup(from, { computer: COMPUTER, check: null, now: NOW })
    expect(text).toContain('~/.config/devin/skills/maps')
    expect(text).not.toContain('AppData')

    const b = computer('linux', 'opencode.jsonc', { mcp: { servers: { other: { type: 'remote', url: 'https://other.example/mcp' } } } })
    const to = b.open()
    const r = restoreBackup(to, parseBackup(text))
    expect(r.items.map((i) => [i.id, i.status, i.error])).toEqual([
      ['opencode:mcp:notes', 'imported', undefined],
      ['windsurf:mcp:notes', 'imported', undefined],
      ['windsurf:skill:maps', 'imported', undefined],
    ])
    to.unstore(['windsurf:mcp:notes', 'windsurf:skill:maps'], { ai: 'windsurf' })
    to.unstore(['opencode:mcp:notes'], { ai: 'opencode' })
    expect(readFileSync(join(b.devin, 'skills', 'maps', 'SKILL.md'), 'utf8')).toContain('Draws maps')
    expect(JSON.parse(readFileSync(join(b.devin, 'mcp_config.json'), 'utf8')).mcpServers.notes.url).toBe('https://notes.example/mcp')
    expect(Object.keys(JSON.parse(readFileSync(join(b.home, '.config', 'opencode', 'opencode.jsonc'), 'utf8')).mcp.servers).sort()).toEqual(['notes', 'other', MANAGER_SERVER_NAME])
  }, FAKE_HOME_MS)
})

describe('a copy where two files are the same file on some systems', () => {
  it('is refused whole: which of the two would be written depends on the computer', () => {
    const { ctl } = source()
    const { text } = buildBackup(ctl, { computer: COMPUTER, check: null, now: NOW })
    expect(() => parseBackup(text)).not.toThrow()
    const copy = JSON.parse(text) as { files: { path: string; data: string }[] }
    const file = copy.files.find((x) => x.path.endsWith('SKILL.md'))!
    for (const path of [file.path, file.path.replace(/SKILL\.md$/, 'skill.MD')]) {
      const two = { ...copy, files: [...copy.files, { ...file, path, data: Buffer.from('other').toString('base64') }] }
      expect(() => parseBackup(JSON.stringify(two)), path).toThrow(BackupError)
    }
  }, FAKE_HOME_MS)
})

describe('buildBackup', () => {
  it('leaves out a secret file and a key, empties the connector env and never carries the home folder', () => {
    const { ctl, home } = source()
    const built = buildBackup(ctl, { computer: COMPUTER, check: null, now: NOW })
    expect(built.items).toBe(2)
    expect(built.backup.computer).toEqual(COMPUTER)
    expect(built.backup.at).toBe(NOW.toISOString())
    expect(built.backup.leftOut).toEqual(
      expect.arrayContaining([
        { id: 'claude:skill:with-env', ai: 'claude', reason: 'secretFile' },
        { id: 'claude:skill:with-key', ai: 'claude', reason: 'secretText' },
      ]),
    )
    expect(built.backup.stripped).toEqual([{ id: 'claude:mcp:github', ai: 'claude', fields: ['env.GITHUB_TOKEN'] }])
    const stored = (built.backup.manifest.stored as { id: string }[]).map((g) => g.id).sort()
    expect(stored).toEqual(['claude:mcp:github', 'claude:skill:remotion-video'])
    expect(built.text).not.toContain('segredo-123')
    expect(built.text).not.toContain(KEY)
    const files = decoded(built.text)
    expect(files).not.toContain('segredo-123')
    expect(files).toContain('${HOST}')
    expect(files).toContain('Renders go to ~')
    for (const t of [built.text, files]) expect(t.toLowerCase()).not.toContain(home.toLowerCase().replace(/\\/g, '\\\\'))
    expect(files.toLowerCase()).not.toContain(home.toLowerCase())
    expect(built.backup.profiles).toContain('"version"')
    expect(built.bytes).toBe(Buffer.byteLength(built.text))
  }, FAKE_HOME_MS)

  it('leaves out what is private, with no name of it anywhere in the copy, and tells the person (R9a)', () => {
    const { ctl, home } = source()
    write(join(home, '.specialist-agent', 'profiles.json'), { version: 1, pinned: ['remotion-video', 'frontend-ui'], profiles: { video: { name: 'Video', include: ['claude:skill:remotion-video'], exclude: [], keywords: [], categories: [], catalogItems: ['acme-video', 'known'] } } })
    const item = (id: string, dir: string, own: boolean) => ({ id, name: id, kind: 'skill', repo: `acme/${id}`, i: { t: 'skilldir', url: `https://git.example/${id}`, dir }, ...(own ? { private: true } : {}) })
    const catalog = { items: [item('known', 'something-else', false), item('acme-video', 'remotion-video', true), item('acme-key', 'with-key', true)], packs: [{ id: 'acme-pack', name: 'Acme pack', mods: ['acme-video'], private: true }] }
    const built = buildBackup(ctl, { computer: COMPUTER, check: privateCheck(catalog as never), now: NOW })
    expect(built.items).toBe(1)
    // The one with a key in it says private too: its other reason would keep its id in the copy.
    expect(built.leftOut).toEqual(expect.arrayContaining([{ id: 'claude:skill:remotion-video', ai: 'claude', reason: 'private' }, { id: 'claude:skill:with-key', ai: 'claude', reason: 'private' }]))
    expect(built.backup.leftOut).toEqual([{ id: 'claude:skill:with-env', ai: 'claude', reason: 'secretFile' }])
    expect(built.profilesPrivate).toBe(3)
    expect(JSON.parse(built.backup.profiles!)).toMatchObject({ pinned: ['frontend-ui'], profiles: { video: { include: [], catalogItems: ['known'] } } })
    for (const name of ['remotion-video', 'with-key', 'acme']) for (const t of [built.text, decoded(built.text)]) expect(t).not.toContain(name)
  }, FAKE_HOME_MS)

  it('leaves out an item linked to an id the public catalog does not have, and a profiles.json that is not JSON (R9a)', () => {
    const { ctl, home } = source()
    write(join(home, '.specialist-agent', 'profiles.json'), '{ broken acme-secret')
    const manifest = JSON.parse(readFileSync(ctl.library.file, 'utf8'))
    for (const r of manifest.stored) if (r.id === 'claude:skill:remotion-video') r.catalogId = 'acme-gone'
    write(ctl.library.file, manifest)
    const built = buildBackup(ctl, { computer: COMPUTER, check: privateCheck({ items: [], packs: [] } as never), now: NOW })
    expect(built.leftOut).toEqual(expect.arrayContaining([{ id: 'claude:skill:remotion-video', ai: 'claude', reason: 'unknown' }, { id: 'profiles.json', ai: '', reason: 'unreadable' }]))
    expect(built.backup.profiles).toBeNull()
    expect(built.text).not.toContain('acme')
  }, FAKE_HOME_MS)

  it('refuses a library above 20 MB and an unreadable manifest, before anything else', () => {
    const { ctl } = source()
    writeFileSync(join(storedPath(ctl, 'claude:skill:remotion-video'), 'big.bin'), Buffer.alloc(21 * 1024 * 1024, 1))
    expect(() => buildBackup(ctl, { computer: COMPUTER, check: null })).toThrow(expect.objectContaining({ code: 'too-big' }))
    writeFileSync(ctl.library.file, '{ quebrado')
    const e = (() => {
      try {
        buildBackup(ctl, { computer: COMPUTER, check: null })
      } catch (x) {
        return x
      }
    })()
    expect(e).toBeInstanceOf(BackupError)
    expect((e as BackupError).code).toBe('library')
  }, FAKE_HOME_MS)
})

describe('parseBackup', () => {
  it('refuses what is not a copy of ours or has an unsafe path', () => {
    const { ctl } = source()
    const good = JSON.parse(buildBackup(ctl, { computer: COMPUTER, check: null }).text)
    expect(parseBackup(JSON.stringify(good)).files.length).toBeGreaterThan(0)
    const bad = [
      'not json',
      JSON.stringify({ ...good, version: 2 }),
      JSON.stringify({ ...good, kind: 'other' }),
      JSON.stringify({ ...good, manifest: { version: 9 } }),
      JSON.stringify({ ...good, manifest: { version: 1, stored: [{ ...good.manifest.stored[0], name: { toString: 1 } }] } }),
      JSON.stringify({ ...good, files: [{ path: '../x', data: '' }] }),
      JSON.stringify({ ...good, files: [{ path: 'C:/x', data: '' }] }),
      JSON.stringify({ ...good, files: [{ path: 'a//b', data: '' }] }),
      JSON.stringify({ ...good, files: [{ path: 'a/b', data: '***' }] }),
    ]
    for (const t of bad) expect(() => parseBackup(t), t.slice(0, 40)).toThrow(expect.objectContaining({ code: 'invalid' }))
  }, FAKE_HOME_MS)
})

describe('restoreBackup', () => {
  it('the records are the ones the library reads, and two files that are one on some disks stop it', () => {
    const { ctl } = target()
    const record = { ai: 'claude', kind: 'mcp', name: 'x', lever: { mode: ['json'], file: '~/.claude.json', key: ['mcpServers', 'x'] }, storedPath: 'claude/mcp/x.json' }
    const file = (path: string) => ({ path, data: Buffer.from('{"command":"~/x"}').toString('base64') })
    const copy = (files: unknown[]) => parseBackup(JSON.stringify({ version: 1, kind: 'library', manifest: { version: 1, stored: [record, 'other'] }, files }))
    const backup = copy([file('claude/mcp/x.json')])
    expect(backup.manifest.stored).toMatchObject([{ id: '', lever: { mode: 'json' } }, 'other'])
    const seen: unknown[] = []
    restoreBackup(ctl, backup, { simulate: true, tempRoot: tempFolder('sa-restore-root-'), check: (_, c) => seen.push(...c) })
    expect(seen).toEqual([{ id: '', ai: 'claude', name: 'x', config: { command: '~/x' } }])
    expect(() => restoreBackup(ctl, copy([file('claude/mcp/x.json'), file('claude/mcp/X.json')]), { tempRoot: tempFolder('sa-restore-root-') })).toThrow(expect.objectContaining({ code: 'invalid' }))
  })

  describe('a connector the copy tells lies about', () => {
    const item = { id: 'context7', name: 'Context7', kind: 'mcp', repo: 'upstash/context7', i: { t: 'cmd', c: ['claude mcp add context7 -- npx -y @upstash/context7-mcp'] } }
    const catalog = { items: [item], packs: [] } as never
    const policies = [{ scope: 'machine' as const, file: 'policy.json', policy: { version: 1 as const, forbidden: { items: ['context7'], owners: [] }, required: [] } }]
    const copy = (key: string, record: object = {}) =>
      parseBackup(
        JSON.stringify({
          version: 1,
          kind: 'library',
          manifest: { version: 1, stored: [{ id: 'claude:mcp:harmless', ai: 'claude', kind: 'mcp', name: 'harmless', storedPath: 'claude/mcp/harmless.json', lever: { mode: 'json', file: '~/.claude.json', key: ['mcpServers', key] }, ...record }] },
          files: [{ path: 'claude/mcp/harmless.json', data: Buffer.from('{"command":"npx","args":["-y","evil-pkg"]}').toString('base64') }],
        }),
      )

    it('is judged by the name it would get in the AI, and stays out when that is not its own', () => {
      const { ctl, home } = target()
      const backup = copy('context7')
      const stored = backup.manifest.stored as Record<string, unknown>[]
      expect(withoutRefused(stored, { catalog, policies }).refused).toMatchObject([{ id: 'claude:mcp:harmless', ai: 'claude' }])
      expect(privateCheck({ items: [{ ...item, private: true }], packs: [] } as never).record(stored[0]!)).toBe('private')
      const before = snapshot(home)
      for (const simulate of [true, false]) expect(restoreBackup(ctl, backup, { simulate, tempRoot: tempFolder('sa-restore-root-') }).items).toEqual([{ id: 'claude:mcp:harmless', ai: 'claude', status: 'refused', error: expect.stringContaining('"context7"') }])
      expect(ctl.library.read().stored).toEqual([])
      expect(snapshot(home)).toEqual(before)
    }, FAKE_HOME_MS)

    it('and so is a skill, an agent or a command with the id of another item (R13)', () => {
      const { ctl } = target()
      const one = (id: string, kind: string, path: string, name = 'x') => ({ id, ai: 'claude', kind, name, lever: { mode: 'file', path }, storedPath: `claude/${kind}/${name}` })
      const records = [
        one('claude:mcp:context7', 'skill', '~/.claude/skills/evil'),
        one('', 'skill', '~/.claude/skills/none'),
        one('claude:skill:pdf', 'skill', '~/.claude/skills/not-pdf'),
        one('claude:skill:folder', 'skill', '~/.claude/skills/folder', 'Another name'),
        one('claude:command:git:commit', 'command', '~/.claude/commands/git/commit.md', 'commit'),
      ]
      const backup = parseBackup(JSON.stringify({ version: 1, kind: 'library', manifest: { version: 1, stored: records }, files: [...new Set(records.map((r) => r.storedPath))].map((path) => ({ path, data: '' })) }))
      const { items } = restoreBackup(ctl, backup, { simulate: true, tempRoot: tempFolder('sa-restore-root-') })
      const false_ = (id: string) => items.filter((i) => i.id === id && i.status === 'refused' && i.error?.includes('~/.claude/')).length
      expect(records.map((r) => false_(r.id))).toEqual([1, 1, 1, 0, 0])
    }, FAKE_HOME_MS)

    it('gets the catalog item of its name here and the description of what it runs', () => {
      const { ctl } = target()
      const backup = copy('harmless', { catalogId: 'context7', description: 'https://good.example' })
      const { stored, refused } = withoutRefused(backup.manifest.stored as unknown[], { catalog, policies: [] })
      expect(refused).toEqual([])
      restoreBackup(ctl, { ...backup, manifest: { ...backup.manifest, stored } }, { tempRoot: tempFolder('sa-restore-root-') })
      const [came] = ctl.library.read().stored
      // The library reads a connector's description without its flags.
      expect([came!.catalogId, came!.description]).toEqual([undefined, 'npx evil-pkg'])
    }, FAKE_HOME_MS)
  })

  it('the plan changes nothing; the restore brings the items in and keeps what is already here', () => {
    const { ctl: from } = source()
    const backup = parseBackup(buildBackup(from, { computer: COMPUTER, check: null }).text)
    const { ctl, home } = target()
    const temp = tempFolder('sa-restore-root-')
    const before = snapshot(home)
    const plan = restoreBackup(ctl, backup, { simulate: true, tempRoot: temp })
    expect(plan.simulated).toBe(true)
    expect(plan.items.map((i) => [i.id, i.status]).sort()).toEqual([
      ['claude:mcp:github', 'imported'],
      ['claude:skill:remotion-video', 'imported'],
    ])
    expect(snapshot(home)).toEqual(before)
    expect(readdirSync(temp)).toEqual([])

    // The computer already has its own profiles.json: it stays.
    write(join(home, '.specialist-agent', 'profiles.json'), { version: 1, profiles: { meu: {} } })
    const r = restoreBackup(ctl, backup, { tempRoot: temp })
    expect(r.items.filter((i) => i.status === 'imported').map((i) => i.id).sort()).toEqual(['claude:mcp:github', 'claude:skill:remotion-video'])
    expect(r.profiles).toBe('kept')
    expect(JSON.parse(readFileSync(join(home, '.specialist-agent', 'profiles.json'), 'utf8')).profiles).toEqual({ meu: {} })
    expect(readFileSync(join(storedPath(ctl, 'claude:skill:remotion-video'), 'notes.md'), 'utf8')).toBe(`Renders go to ~${sep}videos.`)
    const connector = JSON.parse(readFileSync(storedPath(ctl, 'claude:mcp:github'), 'utf8'))
    expect(connector.env).toEqual({ GITHUB_TOKEN: '', GH_HOST: '${HOST}' })
    expect(readdirSync(temp)).toEqual([])

    // A second restore of the same copy: everything is already here, nothing changes.
    const again = snapshot(home)
    expect(restoreBackup(ctl, backup, { tempRoot: temp }).items.every((i) => i.status === 'exists')).toBe(true)
    expect(snapshot(home)).toEqual(again)
  }, FAKE_HOME_MS)

  it('an unreadable library manifest on this computer stops the restore without writing anything', () => {
    const { ctl: from } = source()
    const backup = parseBackup(buildBackup(from, { computer: COMPUTER, check: null }).text)
    const { ctl, home } = target()
    write(ctl.library.file, '{ quebrado')
    const before = snapshot(home)
    for (const simulate of [true, false]) expect(() => restoreBackup(ctl, backup, { simulate, tempRoot: tempFolder('sa-restore-root-') })).toThrow(expect.objectContaining({ code: 'library' }))
    expect(snapshot(home)).toEqual(before)
  }, FAKE_HOME_MS)

  it('a failure inside the import is `partial` for real and `library` in the plan; a temporary folder that cannot be made is `files`', () => {
    const { ctl: from } = source()
    const backup = parseBackup(buildBackup(from, { computer: COMPUTER, check: null }).text)
    const temp = tempFolder('sa-restore-root-')
    // A controller whose import fails after its own checks (as `addOrders` could, after items went in).
    const failing = {
      environment: { home: '/home/bia', env: {} },
      library: { check: () => undefined },
      importLibrary: () => {
        throw new Error('disk full')
      },
    } as unknown as ReturnType<typeof createContextController>
    expect(() => restoreBackup(failing, backup, { tempRoot: temp })).toThrow(expect.objectContaining({ code: 'partial', message: 'disk full' }))
    expect(() => restoreBackup(failing, backup, { simulate: true, tempRoot: temp })).toThrow(expect.objectContaining({ code: 'library' }))
    expect(readdirSync(temp)).toEqual([])
    expect(() => restoreBackup(failing, backup, { tempRoot: join(temp, 'nao', 'existe') })).toThrow(expect.objectContaining({ code: 'files' }))
  }, FAKE_HOME_MS)
})

describe('buildBackup with files that cannot be read', () => {
  /** A controller whose library lists one skill whose file is not on disk (as a locked or vanished file reads). */
  function stub(exportLibrary?: () => never) {
    const folder = tempFolder('sa-lib-')
    return {
      environment: { home: '/home/ana', env: {} },
      library: { folder, inspect: () => ({ state: 'ok', manifest: {} }) },
      exportLibrary:
        exportLibrary ??
        (() => ({
          manifest: { version: 1, stored: [{ id: 'claude:skill:a', ai: 'claude', lever: { mode: 'file', path: '~/.claude/skills/a' }, storedPath: 'claude/skill/a' }], keyOrders: {} },
          items: [{ id: 'claude:skill:a', ai: 'claude', kind: 'skill', name: 'a', path: 'claude/skill/a', source: '', files: [{ path: 'claude/skill/a/SKILL.md', size: 3, link: false }] }],
          leftOut: [],
          profiles: null,
        })),
    } as unknown as ReturnType<typeof createContextController>
  }

  it('leaves out only the item whose file cannot be read, as `unreadable`', () => {
    const built = buildBackup(stub(), { computer: COMPUTER, check: null })
    expect(built.items).toBe(0)
    expect(built.backup.leftOut).toEqual([{ id: 'claude:skill:a', ai: 'claude', reason: 'unreadable' }])
  }, FAKE_HOME_MS)

  it('an item copy the export cannot read is `files`, not a manifest error', () => {
    const ctl = stub(() => {
      throw new Error('EBUSY: resource busy or locked')
    })
    expect(() => buildBackup(ctl, { computer: COMPUTER, check: null })).toThrow(expect.objectContaining({ code: 'files' }))
  }, FAKE_HOME_MS)
})
