// Writing the agent's files: temporary file and rename, with nothing left on disk. All in a temporary folder.
import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { updateLoader, confirmVersion, createSelfUpdate } from '../../src/agent/update'
import { ensureToken, writeState, readState, clearProcess } from '../../src/agent/state'
import { ConfigError, EDIT_ATTEMPTS, editConfig, inOperation, listDirs, moveDir, writeJson } from '../../src/agent/files'
import { createLog } from '../../src/agent/log'
import { createOps } from '../../src/agent/ops'
import { SourceLeftError } from 'specialist-context'
import { sha256 } from '../../src/agent/agent-package'
import { createRpc } from '../../src/agent/rpc'
import { createWindows } from '../../src/agent/server'
import { createVault } from '../../src/agent/account/vault'
import { versionsFile, createVersions } from '../../src/agent/versions'
import type { Entry } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const tmp = () => tempFolder('sa-gravacao-')
const old = (file: string, seconds: number) => {
  const when = new Date(Date.now() - seconds * 1000)
  utimesSync(file, when, when)
}
/** A link to the current file: writing over it changes the link; a rename leaves the link with the previous content. */
const photoByLink = (file: string) => {
  const link = file + '.link'
  linkSync(file, link)
  return () => readFileSync(link, 'utf8')
}

const rmLink = (file: string) => rmSync(file + '.link')

/** .tgz in npm format, to test without depending on the system's tar. */
function createTgz(files: Record<string, string>): Buffer {
  const blocks: Buffer[] = []
  for (const [name, content] of Object.entries(files)) {
    const body = Buffer.from(content)
    const header = Buffer.alloc(512)
    header.write(name, 0, 100)
    header.write('0000644\0', 100)
    header.write('0000000\0', 108)
    header.write('0000000\0', 116)
    header.write(body.length.toString(8).padStart(11, '0') + '\0', 124)
    header.write('00000000000\0', 136)
    header.write('        ', 148)
    header.write('0', 156)
    header.write('ustar\0', 257)
    header.write('00', 263)
    let sum = 0
    for (const b of header) sum += b
    header.write(sum.toString(8).padStart(6, '0') + '\0 ', 148)
    blocks.push(header, body, Buffer.alloc((512 - (body.length % 512)) % 512))
  }
  blocks.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(blocks))
}

describe('writeJson: no leftover temporary file', () => {
  test('replaces the whole file and leaves no temporary file', () => {
    const dir = tmp()
    const file = join(dir, 'registry.json')
    writeFileSync(file, '{"antes":true}')
    const before = photoByLink(file)
    writeJson(file, { depois: true })
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ depois: true })
    expect(before()).toBe('{"antes":true}')
    expect(readdirSync(dir).sort()).toEqual(['registry.json', 'registry.json.link'])
  })

  test('if the rename fails, the temporary file is removed', () => {
    const dir = tmp()
    const file = join(dir, 'ocupado.json')
    mkdirSync(file)
    writeFileSync(join(file, 'dentro.txt'), 'x')
    expect(() => writeJson(file, { a: 1 })).toThrow()
    expect(readdirSync(dir)).toEqual(['ocupado.json'])
  })

  test('the temporary file a crashed process left is removed on the next write of the file', () => {
    const dir = tmp()
    const file = join(dir, 'status.json')
    // The previous name (.tmp) and the current one (.sa-tmp), both older than 1 minute.
    for (const f of [`${file}.999991.tmp`, `${file}.999992.sa-tmp`]) {
      writeFileSync(f, '{"version": 1, "it')
      old(f, 300)
    }
    // Recent: it may belong to another process writing right now. It stays.
    writeFileSync(`${file}.999993.tmp`, '{')
    writeJson(file, { version: 1 })
    expect(readdirSync(dir).sort()).toEqual(['status.json', 'status.json.999993.tmp'])
  })
})

describe('agent files written through a temporary file and a rename', () => {
  test('agent.json: the secret code, the port and the process replace the whole file, with mode 600', () => {
    const dir = tmp()
    const file = join(dir, 'agent.json')
    const token = ensureToken(file)
    const created = readFileSync(file, 'utf8')
    let before = photoByLink(file)
    writeState(file, { port: 4873, pid: 123 })
    expect(before()).toBe(created)
    expect(readState(file)).toMatchObject({ token, port: 4873, pid: 123 })
    const withProcess = readFileSync(file, 'utf8')
    rmLink(file)
    before = photoByLink(file)
    clearProcess(file, 123)
    expect(before()).toBe(withProcess)
    expect(readState(file)?.pid).toBeUndefined()
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(readdirSync(dir).sort()).toEqual(['agent.json', 'agent.json.link'])
  })

  test('windows.json: a new key replaces the whole file, with mode 600', () => {
    const dir = tmp()
    const file = join(dir, 'windows.json')
    const first = createWindows(file).create()
    const created = readFileSync(file, 'utf8')
    const before = photoByLink(file)
    const windows = createWindows(file)
    const second = windows.create()
    expect(before()).toBe(created)
    expect(windows.isValid(first) && windows.isValid(second)).toBe(true)
    expect(createWindows(file).isValid(second)).toBe(true)
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(readdirSync(dir).sort()).toEqual(['windows.json', 'windows.json.link'])
  })

  test('windows.json an older version saved (Portuguese keys): no key is valid, and nothing throws', () => {
    const file = join(tmp(), 'windows.json')
    const key = 'k'.repeat(43)
    writeFileSync(file, JSON.stringify({ janelas: [createHash('sha256').update(key).digest('hex')], de: 'x' }))
    const windows = createWindows(file, 't'.repeat(43))
    expect(windows.isValid(key)).toBe(false)
    expect(Object.keys(JSON.parse(readFileSync(file, 'utf8'))).sort()).toEqual(['fingerprint', 'windows'])
    expect(windows.isValid(windows.create())).toBe(true)
  })

  test('account/account.json: the refresh token replaces the whole file, with mode 600 even over a file left with 644', async () => {
    const dir = join(tmp(), 'account')
    const file = join(dir, 'account.json')
    mkdirSync(dir)
    writeFileSync(file, '{"refreshToken":"antes"}', { mode: 0o644 })
    const before = photoByLink(file)
    await createVault(file).write('{"refreshToken":"depois"}')
    expect(before()).toBe('{"refreshToken":"antes"}')
    expect(readFileSync(file, 'utf8')).toBe('{"refreshToken":"depois"}')
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(readdirSync(dir).sort()).toEqual(['account.json', 'account.json.link'])
  })

  test('current.json and start.mjs: confirming the version and rewriting the loader replace the whole file', () => {
    const dir = tmp()
    const current = join(dir, 'current.json')
    writeFileSync(current, '{"version":"3.3.0","previous":"3.2.0","proof":1,"proofAt":1}\n')
    const before = photoByLink(current)
    confirmVersion(dir, '3.3.0')
    expect(before()).toContain('"proof":1')
    expect(JSON.parse(readFileSync(current, 'utf8'))).toEqual({ version: '3.3.0', previous: '3.2.0' })

    const loader = join(dir, 'start.mjs')
    writeFileSync(loader, 'velho')
    const old = photoByLink(loader)
    expect(updateLoader(dir, 'novo')).toBe(true)
    expect(old()).toBe('velho')
    expect(readFileSync(loader, 'utf8')).toBe('novo')
  })

  test('installing the new version and undoing the switch write current.json by rename', async () => {
    const dir = tmp()
    const current = join(dir, 'current.json')
    writeFileSync(current, '{"version":"3.2.0"}\n')
    const pkg = createTgz({ 'package/dist/specialist-agent.mjs': 'export {}', 'package/package.json': '{"version":"3.3.0"}' })
    const url = 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz'
    const feed = { app: { version: '3.3.0', agent: { url, sha256: sha256(pkg) } } }
    const fakeFetch = (async (u: string) => (String(u).endsWith('.sigstore.json') ? new Response('', { status: 404 }) : String(u).endsWith('app.json') ? new Response(JSON.stringify(feed)) : new Response(pkg, { headers: { 'content-length': String(pkg.length) } }))) as unknown as typeof fetch
    let busy = false
    const a = createSelfUpdate({ signature: async () => undefined, version: '3.2.0', dir, auto: () => false, fetch: fakeFetch, emit: () => undefined, log: createLog({ dir: null }), restart: () => undefined, busy: () => busy })
    await a.check()
    await a.download()
    let before = photoByLink(current)
    expect(a.install()).toBe(true)
    expect(before()).toBe('{"version":"3.2.0"}\n')
    const swapped = readFileSync(current, 'utf8')
    expect(JSON.parse(swapped)).toEqual({ version: '3.3.0', previous: '3.2.0', proof: 0 })
    // A job started before the restart: the swap is undone, also by rename.
    rmLink(current)
    before = photoByLink(current)
    busy = true
    await new Promise((r) => setTimeout(r, 400))
    expect(before()).toBe(swapped)
    expect(readFileSync(current, 'utf8')).toBe('{"version":"3.2.0"}\n')
    expect(readdirSync(dir).filter((n) => n.includes('tmp'))).toEqual([])
  })
})
describe('previous-versions.json that cannot be written', () => {
  const can = { toggle: true, update: true, remove: true, open: true }
  const skill: Entry = { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit: '9f2c1ab3d4e5f60718293a4b5c6d7e8f90a1b2c3', path: '/casa/.claude/skills/roblox-game', can }
  /** In place of the file there is a folder with content: the rename fails on any system. */
  const withLockedFile = () => {
    const ctx = { data: tmp() }
    const blocker = versionsFile(ctx)
    mkdirSync(blocker)
    writeFileSync(join(blocker, 'dentro.txt'), 'x')
    return { ctx, blocker, unblock: () => rmSync(blocker, { recursive: true }) }
  }

  test('the stored version stays valid, the failure is shown and the next write takes everything', async () => {
    const { ctx, blocker, unblock } = withLockedFile()
    const v = createVersions({ ctx })
    expect(v.unsaved()).toBeNull()
    await v.beforeUpdate([skill], {})
    expect(v.previous(skill.key)?.commit).toBe(skill.commit)
    expect(v.unsaved()).toMatchObject({ file: blocker })
    expect(v.unsaved()!.error).not.toBe('')
    unblock()
    await v.beforeUpdate([{ ...skill, commit: '1'.repeat(40) }], {})
    expect(v.unsaved()).toBeNull()
    expect(JSON.parse(readFileSync(blocker, 'utf8')).previous[skill.key].map((x: { commit: string }) => x.commit)).toEqual(['1'.repeat(40), skill.commit])
  })

  test('skipping a version without being able to write gives an error and does not take effect', () => {
    const { ctx } = withLockedFile()
    const v = createVersions({ ctx })
    expect(() => v.ignore(skill.key, '2.0.0')).toThrow(/previous-versions\.json/)
    expect(v.ignored()).toEqual({})
  })

  test('the update job starts with the warning, in the log, that Voltar versão only works until a restart', async () => {
    const { ctx, blocker } = withLockedFile()
    const jobs: { steps: { k: string; label?: string; lenient?: boolean; run?: (log: (t: string) => void) => unknown }[] }[] = []
    const setup = (lang: string) => {
      const c = {
        index: { byId: {} }, installedIndex: { byId: {} },
        versions: createVersions({ ctx }),
        entryByKey: (k: string) => (k === skill.key ? skill : null),
        statusInfo: () => null, ops: { updateSteps: (e: Entry) => [{ k: 'header', key: e.key, label: e.name }, { k: 'exec', file: 'git', args: ['pull'] }] },
        jobs: { add: (j: (typeof jobs)[number]) => (jobs.push(j), { id: '1', ...j }) },
        pendingRequest: null,
      }
      const rpc = createRpc({ c, ctx: { home: '/no-home' }, settings: { get: () => ({ lang }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => lang } as never)
      return rpc.call('update', [[skill.key]], { languages: [], confirmed: true })
    }
    await setup('pt')
    const warning = jobs[0]!.steps[0]!
    expect(warning).toMatchObject({ k: 'fn', lenient: true })
    expect(jobs[0]!.steps.slice(1).map((s) => s.k)).toEqual(['header', 'exec'])
    const lines: string[] = []
    await warning.run!((t) => lines.push(t))
    expect(lines.join('')).toContain(blocker)
    expect(lines.join('')).toContain('até o agente reiniciar')
    // In English, the warning comes out in English.
    await setup('en')
    const inEnglish: string[] = []
    await jobs[1]!.steps[0]!.run!((t) => inEnglish.push(t))
    expect(inEnglish.join('')).toContain('until the agent restarts')
  })

  test('writing fine, the update job has no warning', async () => {
    const ctx = { data: tmp() }
    const jobs: { steps: { k: string }[] }[] = []
    const c = {
      index: { byId: {} }, installedIndex: { byId: {} },
      versions: createVersions({ ctx }),
      entryByKey: (k: string) => (k === skill.key ? skill : null),
      statusInfo: () => null, ops: { updateSteps: (e: Entry) => [{ k: 'header', key: e.key, label: e.name }, { k: 'exec', file: 'git', args: ['pull'] }] },
      jobs: { add: (j: (typeof jobs)[number]) => (jobs.push(j), { id: '1', ...j }) },
      pendingRequest: null,
    }
    const rpc = createRpc({ c, ctx: { home: '/no-home' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    await rpc.call('update', [[skill.key]], { languages: [], confirmed: true })
    expect(jobs[0]!.steps.map((s) => s.k)).toEqual(['header', 'exec'])
  })
})
describe('moveDir to another disk (disabling and enabling a skill)', () => {
  const error = (code: string) => Object.assign(new Error(code), { code })
  const crossDevice = (from: string, to: string) => {
    if (dirname(from) !== dirname(to)) throw error('EXDEV')
    renameSync(from, to)
  }

  test('a copy that fails midway leaves no half folder: the source stays and the next attempt does not hit "there is already something"', () => {
    const root = tmp()
    const from = join(root, 'skills', 'roblox')
    const to = join(root, 'disabled', 'skills', 'roblox')
    mkdirSync(from, { recursive: true })
    writeFileSync(join(from, 'SKILL.md'), 'inteira')
    const failingCopy = (_source: string, destination: string) => {
      mkdirSync(destination, { recursive: true })
      writeFileSync(join(destination, 'SKILL.md'), 'pela met')
      throw error('ENOSPC')
    }
    expect(() => moveDir(from, to, { rename: crossDevice, copy: failingCopy })).toThrow('ENOSPC')
    expect(readdirSync(dirname(to))).toEqual([])
    expect(readFileSync(join(from, 'SKILL.md'), 'utf8')).toBe('inteira')
    moveDir(from, to, { rename: crossDevice })
    expect(readFileSync(join(to, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(existsSync(from)).toBe(false)
    expect(() => moveDir(to, to)).toThrow(/^Já existe algo em .*; nada foi movido\. \/ There is already something at .*; nothing was moved\.$/)
  })

  test('the copy in progress does not show up as a skill in the folder list', () => {
    const root = tmp()
    const from = join(root, 'skills', 'roblox')
    const to = join(root, 'disabled', 'skills', 'roblox')
    mkdirSync(from, { recursive: true })
    writeFileSync(join(from, 'SKILL.md'), 'inteira')
    let during: string[] = ['não rodou']
    let onDisk: string[] = []
    const copy = (_source: string, destination: string) => {
      mkdirSync(destination, { recursive: true })
      writeFileSync(join(destination, 'SKILL.md'), 'inteira')
      during = listDirs(dirname(to))
      onDisk = readdirSync(dirname(to))
    }
    moveDir(from, to, { rename: crossDevice, copy })
    expect(onDisk).toHaveLength(1)
    expect(during).toEqual([])
    expect(listDirs(dirname(to))).toEqual(['roblox'])
  })

  test('source in use after the copy: SourceLeftError with the whole skill at the destination, and the step says what to delete', async () => {
    const root = tmp()
    const from = join(root, 'skills', 'roblox')
    const to = join(root, 'disabled', 'skills', 'roblox')
    mkdirSync(join(from, 'sub'), { recursive: true })
    writeFileSync(join(from, 'SKILL.md'), 'inteira')
    writeFileSync(join(from, 'sub', 'a.md'), 'regra')
    // Like Windows rmSync with a terminal open in sub: deletes part of it and stops with EPERM.
    const lockedSource = (p: string) => {
      rmSync(join(p, 'SKILL.md'))
      throw error('EPERM')
    }
    let e: unknown
    try {
      moveDir(from, to, { rename: crossDevice, removeSource: lockedSource })
    } catch (x) {
      e = x
    }
    expect(e).toBeInstanceOf(SourceLeftError)
    expect(readFileSync(join(to, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readFileSync(join(to, 'sub', 'a.md'), 'utf8')).toBe('regra')

    const setSkill = () => {
      throw e
    }
    const ops = createOps({ ctx: {} as never, claude: { setSkill } as never, exec: { has: () => false } as never, trash: async () => '/trash/x', registry: {} as never })
    for (const [lang, text] of [['pt', `apague ${from} à mão`], ['en', `delete ${from} by hand`]] as const) {
      const lines: string[] = []
      const step = ops.toggleSteps({ source: 'skill', id: 'roblox', key: 'skill:roblox', name: 'roblox' } as Entry, false, { lang })[1]!
      expect(await step.run!((l) => void lines.push(l), {} as never)).toEqual({ ok: false })
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain(text)
      expect(lines[0]).toContain(to)
    }
  })
})
describe('editConfig: Claude Code writes to the file between the read and the write', () => {
  const read = (p: string) => readFileSync(p, 'utf8')
  const setup = () => {
    const dir = tmp()
    const file = join(dir, '.claude.json')
    writeFileSync(file, JSON.stringify({ numStartups: 3, mcpServers: { playwright: { command: 'npx' }, postgres: { command: 'npx' } } }, null, 2) + '\n')
    return { dir, file }
  }
  /** What Claude Code would write in the middle: the current file with one more key. */
  const intruder = (file: string, key: string) => writeFileSync(file, JSON.stringify({ ...JSON.parse(read(file)), [key]: true }, null, 2) + '\n')
  const removePlaywright = (data: Record<string, unknown>) => delete (data.mcpServers as Record<string, unknown>).playwright

  test('the change is redone on top of the new file: Claude Code\'s stays and ours goes in', () => {
    const { dir, file } = setup()
    let turn = 0
    inOperation(() =>
      editConfig(file, (data) => {
        if (++turn === 1) intruder(file, 'fromClaude')
        removePlaywright(data)
      }),
    )
    expect(turn).toBe(2)
    expect(JSON.parse(read(file))).toEqual({ numStartups: 3, mcpServers: { postgres: { command: 'npx' } }, fromClaude: true })
    // The previous copy is the one of the file that was actually swapped: already with Claude Code's change.
    expect(JSON.parse(read(file + '.sa-bak')).fromClaude).toBe(true)
    expect(readdirSync(dir).sort()).toEqual(['.claude.json', '.claude.json.sa-bak'])
  })

  test('changing on every attempt, stops with the path in the error and the file stays as Claude Code left it', () => {
    const { dir, file } = setup()
    let turn = 0
    const change = (data: Record<string, unknown>) => {
      intruder(file, 'turn' + ++turn)
      removePlaywright(data)
    }
    expect(() => editConfig(file, change)).toThrow(ConfigError)
    expect(turn).toBe(EDIT_ATTEMPTS)
    const remained = JSON.parse(read(file))
    expect(remained.mcpServers.playwright).toBeDefined()
    expect(remained).toMatchObject({ turn1: true, turn2: true, turn3: true })
    expect(readdirSync(dir)).toEqual(['.claude.json'])
    expect(() => editConfig(file, change)).toThrow(file)
  })

  test('with nobody in between, writes on the first try; an unreadable file stops without changing anything', () => {
    const { file } = setup()
    let turn = 0
    editConfig(file, (data) => (turn++, removePlaywright(data)))
    expect(turn).toBe(1)
    expect(JSON.parse(read(file)).mcpServers).toEqual({ postgres: { command: 'npx' } })
    writeFileSync(file, '{ "mcpServers": {}, }')
    expect(() => editConfig(file, () => turn++)).toThrow(ConfigError)
    expect(turn).toBe(1)
    expect(read(file)).toBe('{ "mcpServers": {}, }')
  })
})