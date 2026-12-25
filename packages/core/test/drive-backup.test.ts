// What a Drive backup copy carries and how it comes back (manager/drive-backup-and-export.md R2 to R9, R13, R14), with
// fake home folders: the real ~/.claude, ~/.cursor, ~/.codex and ~/.specialist-agent are not touched.
import { mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createContextController, MANAGER_SERVER_NAME, useManagerLanguage } from '../src/node/context-controller.ts'
import { asShown } from './as-shown.ts'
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
    asShown(to).unstore(['windsurf:mcp:notes', 'windsurf:skill:maps'], { ai: 'windsurf' })
    asShown(to).unstore(['opencode:mcp:notes'], { ai: 'opencode' })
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
    const failing = (planToo: boolean) => ({
      environment: { home: '/home/bia', env: {} },
      library: { check: () => undefined, read: () => ({ stored: [] }) },
      importLibrary: (_: unknown, { simulate }: { simulate: boolean }) => {
        if (simulate && !planToo) return { items: [], profiles: 'none', router: [] }
        throw new Error('disk full')
      },
    }) as unknown as ReturnType<typeof createContextController>
    expect(() => restoreBackup(failing(false), backup, { tempRoot: temp })).toThrow(expect.objectContaining({ code: 'partial', message: 'disk full' }))
    // Every restore makes the plan first: a failure there wrote nothing.
    for (const simulate of [true, false]) expect(() => restoreBackup(failing(true), backup, { simulate, tempRoot: temp })).toThrow(expect.objectContaining({ code: 'library' }))
    expect(readdirSync(temp)).toEqual([])
    expect(() => restoreBackup(failing(false), backup, { tempRoot: join(temp, 'nao', 'existe') })).toThrow(expect.objectContaining({ code: 'files' }))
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

describe('two items of one name (R3a)', { timeout: 120000 }, () => {
  type Version = { text: string; env?: Record<string, string> }
  /** A Cursor connector `docs` or a Claude Code skill `notes`, stored once for each version, in this order. */
  const KINDS = {
    connector: {
      id: 'cursor:mcp:docs',
      ai: 'cursor' as const,
      put: (home: string, v: Version) => write(join(home, '.cursor', 'mcp.json'), { mcpServers: { docs: { command: 'npx', args: ['-y', v.text], ...(v.env ? { env: v.env } : {}) } } }),
      empty: (home: string) => write(join(home, '.cursor', 'mcp.json'), { mcpServers: {} }),
      file: 'cursor/mcp/docs-2.json',
    },
    skill: {
      id: 'claude:skill:notes',
      ai: 'claude' as const,
      put: (home: string, v: Version) => write(join(home, '.claude', 'skills', 'notes', 'SKILL.md'), skill('notes', v.text)),
      empty: () => {},
      file: 'claude/skill/notes-2/SKILL.md',
    },
  }
  type Kind = (typeof KINDS)[keyof typeof KINDS]
  const open = (f: ReturnType<typeof createFakeHome>) => createContextController({ home: f.home, project: null, env: f.env, catalog: null })
  function storing(k: Kind, versions: readonly Version[]) {
    const f = createFakeHome()
    for (const v of versions) {
      k.put(f.home, v)
      expect(open(f).store([k.id], { ai: k.ai, noRouter: true }).flatMap((r) => r.errors)).toEqual([])
    }
    return { ...f, ctl: open(f) }
  }
  function empty(k: Kind) {
    const f = createFakeHome()
    k.empty(f.home)
    return { ...f, ctl: open(f) }
  }
  const build = (ctl: ReturnType<typeof open>) => buildBackup(ctl, { computer: COMPUTER, check: null, now: NOW })
  const inLibrary = (ctl: ReturnType<typeof open>, id: string) => ctl.library.read().stored.filter((r) => r.id === id).map((r) => readFileSync(r.lever.mode === 'file' ? join(r.storedPath!, 'SKILL.md') : r.storedPath!, 'utf8'))
  const rows = (r: ReturnType<typeof restoreBackup>) => r.items.map((i) => [i.id, i.status, i.error])

  it('brings up to 50 of one name, and refuses each of the others by name', () => {
    const k = KINDS.connector
    const { text } = build(storing(k, [{ text: 'first-one' }]).ctl)
    const copy = JSON.parse(text)
    const [record] = copy.manifest.stored
    const all = Array.from({ length: 60 }, (_, n) => ({ ...record, storedPath: `cursor/mcp/docs-${n + 1}.json` }))
    copy.manifest.stored = all
    copy.files = all.map((r, n) => ({ path: r.storedPath, data: Buffer.from(JSON.stringify({ command: 'npx', args: ['-y', `word-${n}`] })).toString('base64') }))
    const { ctl } = empty(k)
    const { items } = restoreBackup(ctl, parseBackup(JSON.stringify(copy)))
    expect(items.map((i) => i.status)).toEqual([...Array(50).fill('imported'), ...Array(10).fill('refused')])
    expect(items.at(-1)).toMatchObject({ id: `${k.id}#60`, error: expect.stringContaining('50') })
    expect(inLibrary(ctl, k.id)).toHaveLength(50)
  })

  it('refuses a copy with more than 3,000 items before reading any', () => {
    const k = KINDS.connector
    const copy = JSON.parse(build(storing(k, [{ text: 'first-one' }]).ctl).text)
    const [record] = copy.manifest.stored
    const of = (count: number) => JSON.stringify({ ...copy, files: [], manifest: { ...copy.manifest, stored: Array.from({ length: count }, (_, n) => ({ ...record, storedPath: `cursor/mcp/docs-${n}.json` })) } })
    expect(() => parseBackup(of(3001))).toThrow(expect.objectContaining({ code: 'too-many' }))
    expect(() => parseBackup(of(3000))).not.toThrow()
  })

  it('a restore removes the temporary folders an interrupted one left more than a day ago, and nothing else', () => {
    const from = storing(KINDS.connector, [{ text: 'first-one' }]).ctl
    const tempRoot = tempFolder('sa-leftovers-')
    const old = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
    for (const name of ['sa-restore-Ab12Cd', 'sa-restore-Now123', 'sa-restore-of-mine', 'other']) {
      mkdirSync(join(tempRoot, name))
      writeFileSync(join(tempRoot, name, 'SKILL.md'), 'copy')
      if (name !== 'sa-restore-Now123') utimesSync(join(tempRoot, name), old, old)
    }
    restoreBackup(from, parseBackup(build(from).text), { simulate: true, tempRoot })
    expect(readdirSync(tempRoot).sort()).toEqual(['other', 'sa-restore-Now123', 'sa-restore-of-mine'])
  })

  it('counts the files with no record of their own in the 3,000 items', () => {
    const stored = Array.from({ length: 100 }, (_, n) => ({ id: `claude:skill:s${n}`, ai: 'claude', kind: 'skill', name: `s${n}`, description: '', tags: [], at: '2026-12-25', storedPath: `claude/skill/s${n}`, lever: { mode: 'file', path: `~/.claude/skills/s${n}` } }))
    const of = (extra: number) => {
      const files = stored.flatMap((r) => ['', ...Array.from({ length: extra }, (_, k) => `-${k + 2}`)].map((end) => ({ path: `${r.storedPath}${end}/SKILL.md`, data: Buffer.from(`---\nname: ${r.name}\ndescription: t${end}\n---\n`).toString('base64') })))
      return JSON.stringify({ version: 1, kind: 'library', manifest: { version: 1, stored }, files })
    }
    expect(() => parseBackup(of(40))).toThrow(expect.objectContaining({ code: 'too-many' }))
    expect(parseBackup(of(5)).manifest.stored).toHaveLength(600)
  })

  for (const [name, k] of Object.entries(KINDS)) {
    it(`${name}: the copy has each one with its own record and its own file, and the count says two`, () => {
      const built = build(storing(k, [{ text: 'first-one' }, { text: 'second-one' }]).ctl)
      expect(built.items).toBe(2)
      expect(built.leftOut).toEqual([])
      expect([...built.ids.values()]).toEqual([k.id, `${k.id}#2`])
      const records = built.backup.manifest.stored as { id: string; storedPath: string; description: string }[]
      expect(records.map((r) => r.id)).toEqual([k.id, k.id])
      for (const [n, word] of ['first-one', 'second-one'].entries()) {
        const { storedPath: at, description } = records[n]!
        const mine = built.backup.files.filter((f) => f.path === at || f.path.startsWith(`${at}/`))
        expect(mine.map((f) => Buffer.from(f.data, 'base64').toString('utf8')).join()).toContain(word)
        expect(description).toContain(word)
      }
    })

    it(`${name}: the restore brings both, and the second time both are already here`, () => {
      const { ctl: from } = storing(k, [{ text: 'first-one' }, { text: 'second-one' }])
      const { text } = build(from)
      const { ctl, home } = empty(k)
      const other = [`${k.id}#2`, 'imported', undefined]
      const before = snapshot(home)
      const seen: string[] = []
      expect(rows(restoreBackup(ctl, parseBackup(text), { simulate: true, check: (_, c) => seen.push(...c.map((x) => x.id)) }))).toEqual([[k.id, 'imported', undefined], other])
      expect(seen).toEqual(name === 'connector' ? [k.id, `${k.id}#2`] : [])
      expect(snapshot(home)).toEqual(before)
      expect(rows(restoreBackup(ctl, parseBackup(text)))).toEqual([[k.id, 'imported', undefined], other])
      expect(inLibrary(ctl, k.id)).toEqual([expect.stringContaining('first-one'), expect.stringContaining('second-one')])
      const after = snapshot(home)
      expect(rows(restoreBackup(ctl, parseBackup(text)))).toEqual([[k.id, 'exists', undefined], [`${k.id}#2`, 'exists', undefined]])
      expect(snapshot(home)).toEqual(after)
      // Where both already are, both are said to be there.
      expect(restoreBackup(from, parseBackup(text), { simulate: true }).items.map((i) => i.status)).toEqual(['exists', 'exists'])
    })

    it(`${name}: a copy of 3.66.0, with one record for two files, says what is missing and loses nothing`, () => {
      const { ctl: from } = storing(k, [{ text: 'first-one' }, { text: 'second-one' }])
      const copy = JSON.parse(build(from).text)
      const [first] = copy.manifest.stored
      copy.manifest.stored = [first]
      const both = parseBackup(JSON.stringify(copy))
      expect((both.manifest.stored as { id: string; storedPath: string }[]).map((r) => [r.id, r.storedPath])).toEqual([[k.id, first.storedPath], [`${k.id}#2`, k.file.split('/').slice(0, 3).join('/')]])
      expect(rows(restoreBackup(empty(k).ctl, both))).toEqual([[k.id, 'imported', undefined], [`${k.id}#2`, 'imported', expect.stringContaining('sem o registro')]])
      // The first one left out for a secret: 3.66.0 sent its record with the file of the second one, and brought neither.
      copy.files = copy.files.filter((f: { path: string }) => f.path === k.file)
      const { ctl } = empty(k)
      expect(rows(restoreBackup(ctl, parseBackup(JSON.stringify(copy))))).toEqual([[k.id, 'refused', expect.any(String)], [`${k.id}#2`, 'imported', expect.stringContaining('sem o registro')]])
      expect(inLibrary(ctl, k.id)).toEqual([expect.stringContaining('second-one')])
      expect(ctl.library.read().stored[0]!.description).not.toContain('first-one')
    })
  }

  it('a secret in one of them leaves out only that one, by name, and nothing of it is in the copy', () => {
    const k = KINDS.skill
    const secret = { text: `hidden-word ${KEY}` }
    const clean = { text: 'clean-word' }
    for (const [versions, stays, goes] of [[[secret, clean], k.id, `${k.id}#2`], [[clean, secret], `${k.id}#2`, k.id]] as const) {
      const built = build(storing(k, versions).ctl)
      expect(built.items).toBe(1)
      expect(built.leftOut).toEqual([{ id: stays, ai: 'claude', reason: 'secretText' }])
      expect([...built.ids.values()]).toEqual([goes])
      for (const t of [built.text, decoded(built.text)]) for (const s of [KEY, 'hidden-word']) expect(t).not.toContain(s)
      const { ctl } = empty(k)
      expect(restoreBackup(ctl, parseBackup(built.text)).items.map((i) => i.status)).toEqual(['imported'])
      expect(inLibrary(ctl, k.id)).toEqual([expect.stringContaining('clean-word')])
    }
  })

  it('the emptied fields are the ones of each connector, and one with its value here is already here', () => {
    const k = KINDS.connector
    const { ctl } = storing(k, [{ text: 'first-one' }, { text: 'second-one', env: { DOCS_TOKEN: 'segredo-dois' } }])
    const built = build(ctl)
    expect(built.text + decoded(built.text)).not.toContain('segredo-dois')
    expect(built.backup.stripped).toEqual([{ id: `${k.id}#2`, ai: 'cursor', fields: ['env.DOCS_TOKEN'], path: k.file }])
    const back = parseBackup(built.text)
    expect(back.stripped[0]!.id).toBe(`${k.id}#2`)
    expect(restoreBackup(ctl, back, { simulate: true }).items.map((i) => i.status)).toEqual(['exists', 'exists'])
  })

  for (const [name, k] of Object.entries(KINDS))
    it(`${name}: another version of the only item of its name stays in the copy, unless the person asks for it (R14b)`, () => {
      const { text } = build(storing(k, [{ text: 'first-one' }]).ctl)
      const inUse = empty(k)
      k.put(inUse.home, { text: 'other-one' })
      for (const there of [storing(k, [{ text: 'other-one' }]), { ...inUse, ctl: open(inUse) }]) {
        const stored = inLibrary(there.ctl, k.id).length
        const before = snapshot(there.home)
        for (const simulate of [true, false]) expect(rows(restoreBackup(there.ctl, parseBackup(text), { simulate }))).toEqual([[k.id, 'different', undefined]])
        expect(snapshot(there.home)).toEqual(before)
        expect(rows(restoreBackup(there.ctl, parseBackup(text), { different: true }))).toEqual([[k.id, 'imported', undefined]])
        expect(inLibrary(there.ctl, k.id)).toHaveLength(stored + 1)
        expect(rows(restoreBackup(there.ctl, parseBackup(text), { different: true }))).toEqual([[k.id, 'exists', undefined]])
      }
    })

  it('a connector with its secret here is already here, stored or in use: no empty twin (R14b)', () => {
    const k = KINDS.connector
    const secret = { DOCS_TOKEN: 'segredo-dois' }
    const { text } = build(storing(k, [{ text: 'first-one', env: secret }]).ctl)
    const inUse = empty(k)
    k.put(inUse.home, { text: 'first-one', env: secret })
    for (const [there, stored] of [[storing(k, [{ text: 'first-one', env: secret }]), 1], [{ ...inUse, ctl: open(inUse) }, 0]] as const) {
      for (const different of [false, true]) expect(rows(restoreBackup(there.ctl, parseBackup(text), { different }))).toEqual([[k.id, 'exists', undefined]])
      expect(inLibrary(there.ctl, k.id)).toHaveLength(stored)
    }
    // Two of one name, only one of them with a secret, where only that one is.
    const both = build(storing(k, [{ text: 'first-one', env: secret }, { text: 'second-one' }]).ctl).text
    const one = storing(k, [{ text: 'first-one', env: secret }])
    expect(rows(restoreBackup(one.ctl, parseBackup(both))).sort(([a], [b]) => (a! < b! ? -1 : 1))).toEqual([[k.id, 'exists', undefined], [`${k.id}#2`, 'imported', undefined]])
    expect(inLibrary(one.ctl, k.id)).toEqual([expect.stringContaining('segredo-dois'), expect.stringContaining('second-one')])
  })

  it('a file with no record and no item of its name is said by its place, and two records of one file bring one', () => {
    const copy = JSON.parse(build(storing(KINDS.skill, [{ text: 'first-one' }]).ctl).text)
    copy.files.push({ path: 'claude/skill/other/SKILL.md', data: Buffer.from('x').toString('base64') })
    copy.manifest.stored.push({ ...copy.manifest.stored[0], description: 'another' })
    expect(rows(restoreBackup(empty(KINDS.skill).ctl, parseBackup(JSON.stringify(copy)), { simulate: true }))).toEqual([
      ['claude:skill:notes', 'imported', undefined],
      ['claude:skill:notes#2', 'refused', expect.stringContaining('mesmo arquivo')],
      ['claude/skill/other', 'refused', expect.stringContaining('sem o registro')],
    ])
  })
})
