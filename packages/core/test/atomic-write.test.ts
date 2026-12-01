// Controller file writing: temporary file and rename, with no leftovers on disk. Everything in a temporary folder.
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, fsyncSync, linkSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErroMudouNoMeio, ErroOrigemFicou, gravarConfig, gravarJson, gravarTexto, listarPastas, mover } from '../src/node/controlador/arquivos.ts'
import { criarControlador } from '../src/node/controlador/controlador.ts'
import { createFakeHome } from './fake-home.ts'

// The real node:fs, with spies on some calls: the tests see their order and take one out of the way.
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>()
  return { ...real, chmodSync: vi.fn(real.chmodSync), fsyncSync: vi.fn(real.fsyncSync), openSync: vi.fn(real.openSync), readFileSync: vi.fn(real.readFileSync), renameSync: vi.fn(real.renameSync), rmSync: vi.fn(real.rmSync) }
})
const realFs = await vi.importActual<typeof import('node:fs')>('node:fs')

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-gravacao-'))
const age = (file: string, seconds: number) => {
  const when = new Date(Date.now() - seconds * 1000)
  utimesSync(file, when, when)
}

describe('gravarTexto: temporary file and rename', () => {
  it('replaces the whole file: a link to the previous file keeps the previous content', () => {
    const dir = tmp()
    const file = join(dir, 'dados.json')
    writeFileSync(file, 'antes')
    linkSync(file, join(dir, 'link'))
    gravarTexto(file, 'depois')
    expect(readFileSync(file, 'utf8')).toBe('depois')
    expect(readFileSync(join(dir, 'link'), 'utf8')).toBe('antes')
    expect(readdirSync(dir).sort()).toEqual(['dados.json', 'link'])
  })

  it('when the rename fails, the temporary file goes away and the error is thrown', () => {
    const dir = tmp()
    // The destination is a folder with content: the rename fails on any system.
    const file = join(dir, 'ocupado')
    mkdirSync(file)
    writeFileSync(join(file, 'dentro.txt'), 'x')
    expect(() => gravarTexto(file, 'novo')).toThrow()
    expect(readdirSync(dir)).toEqual(['ocupado'])
    expect(readFileSync(join(file, 'dentro.txt'), 'utf8')).toBe('x')
  })

  it('the next write deletes another process\'s orphan temporary file older than 1 minute', () => {
    const dir = tmp()
    const file = join(dir, 'dados.json')
    const orphans = [`${file}.999991.sa-tmp`, `${file}.999992.tmp`]
    const recent = `${file}.999993.sa-tmp`
    // They are not temporary files of this file: they stay.
    const foreign = [join(dir, 'dados.json.bak'), join(dir, 'outro.json.999991.sa-tmp'), join(dir, 'dados.json.abc.tmp')]
    for (const f of [...orphans, recent, ...foreign]) writeFileSync(f, '{"pela met')
    for (const f of [...orphans, ...foreign]) age(f, 300)
    gravarJson(file, { a: 1 })
    expect(readdirSync(dir).sort()).toEqual(['dados.json', 'dados.json.999993.sa-tmp', 'dados.json.abc.tmp', 'dados.json.bak', 'outro.json.999991.sa-tmp'])
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ a: 1 })
  })

  it.skipIf(process.platform === 'win32')('the temporary file is created with the requested mode', () => {
    const dir = tmp()
    const file = join(dir, 'segredo.json')
    // Without the chmod after the write, the mode can only come from the creation of the temporary file.
    vi.mocked(chmodSync).mockImplementationOnce(() => undefined)
    gravarJson(file, { token: 'x' }, { modo: 0o600 })
    expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('the text goes to the disk (fsync) before the rename', () => {
    const dir = tmp()
    const file = join(dir, 'dados.json')
    for (const spy of [openSync, fsyncSync, renameSync]) vi.mocked(spy).mockClear()
    gravarJson(file, { a: 1 })
    const temp = `${file}.${process.pid}.sa-tmp`
    expect(vi.mocked(renameSync).mock.calls).toEqual([[temp, file]])
    // The fsync is on the temporary file (the descriptor openSync returned) and comes before the rename.
    expect(vi.mocked(openSync).mock.calls.map((c) => c[0])).toEqual([temp])
    expect(vi.mocked(fsyncSync).mock.calls).toEqual([[vi.mocked(openSync).mock.results[0]!.value]])
    expect(vi.mocked(fsyncSync).mock.invocationCallOrder[0]!).toBeLessThan(vi.mocked(renameSync).mock.invocationCallOrder[0]!)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ a: 1 })
  })

  it('when fsync fails, the rename does not happen, the temporary file goes away and the previous file stays', () => {
    const dir = tmp()
    const file = join(dir, 'dados.json')
    writeFileSync(file, 'antes')
    vi.mocked(fsyncSync).mockImplementationOnce(() => {
      throw Object.assign(new Error('EIO'), { code: 'EIO' })
    })
    expect(() => gravarTexto(file, 'depois')).toThrow('EIO')
    expect(readFileSync(file, 'utf8')).toBe('antes')
    expect(readdirSync(dir)).toEqual(['dados.json'])
  })
})

describe('move to another disk', () => {
  const error = (code: string) => Object.assign(new Error(code), { code })
  /** Renaming across different folders fails as between two disks (EXDEV); in the same folder, it works. */
  const crossDevice = (source: string, dest: string) => {
    if (dirname(source) !== dirname(dest)) throw error('EXDEV')
    renameSync(source, dest)
  }
  /** Copies a file and stops, as on a disk that filled up. */
  const failingCopy = (_source: string, dest: string) => {
    mkdirSync(dest, { recursive: true })
    writeFileSync(join(dest, 'SKILL.md'), 'pela met')
    throw error('ENOSPC')
  }
  function build() {
    const root = tmp()
    const de = join(root, 'origem', 'minha-skill')
    mkdirSync(join(de, 'rules'), { recursive: true })
    writeFileSync(join(de, 'SKILL.md'), 'inteira')
    writeFileSync(join(de, 'rules', 'a.md'), 'regra')
    return { de, para: join(root, 'biblioteca', 'minha-skill') }
  }

  it('copies and only then removes the source', () => {
    const { de, para } = build()
    mover(de, para, { renomear: crossDevice })
    expect(readFileSync(join(para, 'rules', 'a.md'), 'utf8')).toBe('regra')
    expect(existsSync(de)).toBe(false)
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  // On Windows, with Node 22.18 or 24.3, fs.cpSync crashes the process on this path: with it, this test does not even finish.
  it('copies in a path with an accent and a space (the home folder of João Sá)', () => {
    const root = join(tmp(), 'João Sá')
    const source = join(root, '.claude', 'skills', 'minha skill')
    mkdirSync(join(source, 'regras ç'), { recursive: true })
    writeFileSync(join(source, 'SKILL.md'), 'inteira')
    writeFileSync(join(source, 'regras ç', 'á.md'), 'regra')
    const dest = join(root, '.specialist-agent', 'disabled', 'skills', 'minha skill')
    mover(source, dest, { renomear: crossDevice })
    expect(readFileSync(join(dest, 'regras ç', 'á.md'), 'utf8')).toBe('regra')
    expect(existsSync(source)).toBe(false)
  })

  it('a copy that fails halfway leaves nothing at the destination, the source stays whole and the next attempt passes', () => {
    const { de, para } = build()
    expect(() => mover(de, para, { renomear: crossDevice, copiar: failingCopy })).toThrow('ENOSPC')
    expect(readdirSync(dirname(para))).toEqual([])
    expect(readFileSync(join(de, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readFileSync(join(de, 'rules', 'a.md'), 'utf8')).toBe('regra')
    mover(de, para, { renomear: crossDevice })
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(existsSync(de)).toBe(false)
  })

  /** The partial folder of a `mover` to `para`, like the one of another process (`pid`). */
  const partialOf = (dest: string, pid: number) => join(dirname(dest), `.minha-skill.${pid}.1.sa-movendo`)
  /** The pid of a process that has already finished. */
  const deadPid = () => spawnSync(process.execPath, ['-e', '']).pid

  it('the leftover of a copy a crashed process left goes away before the new copy', () => {
    const { de, para } = build()
    const leftover = partialOf(para, deadPid())
    mkdirSync(leftover, { recursive: true })
    writeFileSync(join(leftover, 'lixo.txt'), 'de antes')
    mover(de, para, { renomear: crossDevice, copiar: (a, b) => cpSync(a, b, { recursive: true }) })
    expect(readdirSync(para).sort()).toEqual(['SKILL.md', 'rules'])
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  it('the partial copy of a process that still exists is not deleted', () => {
    const { de, para } = build()
    const inProgress = partialOf(para, process.ppid)
    mkdirSync(inProgress, { recursive: true })
    writeFileSync(join(inProgress, 'SKILL.md'), 'pela met')
    mover(de, para, { renomear: crossDevice })
    expect(readFileSync(join(inProgress, 'SKILL.md'), 'utf8')).toBe('pela met')
    expect(readdirSync(para).sort()).toEqual(['SKILL.md', 'rules'])
  })

  it('two moves to the same destination: the second one, which fails, does not delete the first one\'s copy in progress', () => {
    const { de, para } = build()
    let second = ''
    // The copy of the first mover stops in the middle; another mover of the same item starts, fails and cleans up its part.
    const copyWithOtherInBetween = (a: string, b: string) => {
      mkdirSync(b, { recursive: true })
      writeFileSync(join(b, 'SKILL.md'), readFileSync(join(a, 'SKILL.md'), 'utf8'))
      try {
        mover(de, para, { renomear: crossDevice, copiar: failingCopy })
      } catch (e) {
        second = (e as Error).message
      }
      cpSync(join(a, 'rules'), join(b, 'rules'), { recursive: true })
    }
    mover(de, para, { renomear: crossDevice, copiar: copyWithOtherInBetween })
    expect(second).toBe('ENOSPC')
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readFileSync(join(para, 'rules', 'a.md'), 'utf8')).toBe('regra')
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
    expect(existsSync(de)).toBe(false)
  })

  it('the destination another process created during the copy is not replaced, and the source stays', () => {
    const { de, para } = build()
    const copyAndOtherFinishes = (a: string, b: string) => {
      cpSync(a, b, { recursive: true })
      mkdirSync(para)
      writeFileSync(join(para, 'SKILL.md'), 'do outro processo')
    }
    expect(() => mover(de, para, { renomear: crossDevice, copiar: copyAndOtherFinishes })).toThrow(/já existe/)
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('do outro processo')
    expect(readFileSync(join(de, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  it('the partial copy has a hidden name: it does not show up as a folder in the listing while the copy runs', () => {
    const { de, para } = build()
    let during: string[] = []
    let onDisk: string[] = []
    mover(de, para, {
      renomear: crossDevice,
      copiar: (a, b) => {
        cpSync(a, b, { recursive: true })
        during = listarPastas(dirname(para))
        onDisk = readdirSync(dirname(para))
      },
    })
    expect(during).toEqual([])
    expect(onDisk).toHaveLength(1)
    expect(onDisk[0]).toMatch(/^\.minha-skill\.\d+\.\d+\.sa-movendo$/)
    expect(listarPastas(dirname(para))).toEqual(['minha-skill'])
  })

  it('an existing destination is still refused, without touching anything', () => {
    const { de, para } = build()
    mkdirSync(para, { recursive: true })
    expect(() => mover(de, para, { renomear: crossDevice })).toThrow(/já existe/)
    expect(readFileSync(join(de, 'SKILL.md'), 'utf8')).toBe('inteira')
  })

  it('a source that does not go away after the complete destination: ErroOrigemFicou, with the whole destination and the leftover named', () => {
    const { de, para } = build()
    let e: unknown
    try {
      mover(de, para, { renomear: crossDevice, apagarOrigem: lockedSource })
    } catch (x) {
      e = x
    }
    expect(e).toBeInstanceOf(ErroOrigemFicou)
    expect(e).toMatchObject({ origem: de, destino: para, causa: 'EPERM' })
    expect((e as Error).message).toContain(`apague ${de} à mão`)
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readFileSync(join(para, 'rules', 'a.md'), 'utf8')).toBe('regra')
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  it('the copy goes to the disk (fsync) before the source goes away', () => {
    const { de, para } = build()
    for (const spy of [openSync, fsyncSync]) vi.mocked(spy).mockClear()
    let fsyncsBefore = -1
    const apagarOrigem = (p: string) => {
      fsyncsBefore = vi.mocked(fsyncSync).mock.calls.length
      realFs.rmSync(p, { recursive: true, force: true })
    }
    mover(de, para, { renomear: crossDevice, apagarOrigem })
    const opened = vi.mocked(openSync).mock.calls.map((c) => String(c[0]))
    const inCopy = (end: string) => opened.some((p) => /\.minha-skill\.\d+\.\d+\.sa-movendo/.test(p) && p.endsWith(end))
    expect(inCopy('SKILL.md')).toBe(true)
    expect(inCopy(join('rules', 'a.md'))).toBe(true)
    // On Mac and Linux, the folders too: the ones of the copy and the one of the destination, after the rename.
    if (process.platform !== 'win32') expect(opened).toContain(dirname(para))
    // One fsync per opened path, all before the source goes away.
    expect(fsyncsBefore).toBe(opened.length)
    expect(vi.mocked(fsyncSync).mock.calls).toHaveLength(opened.length)
    expect(readFileSync(join(para, 'rules', 'a.md'), 'utf8')).toBe('regra')
    expect(existsSync(de)).toBe(false)
  })
})

/** Deletes part of the source and stops, like the Windows rmSync with a terminal open in a subfolder of it (EPERM). */
function lockedSource(source: string): never {
  realFs.rmSync(join(source, 'SKILL.md'))
  throw Object.assign(new Error('EPERM'), { code: 'EPERM' })
}

describe('stash and restore on another disk, with the source in use', () => {
  const EXDEV = () => Object.assign(new Error('EXDEV'), { code: 'EXDEV' })
  afterEach(() => {
    vi.mocked(renameSync).mockImplementation(realFs.renameSync)
    vi.mocked(rmSync).mockImplementation(realFs.rmSync)
  })
  /** The rename that leaves `origem` fails as between two disks; the rmSync of `origem` stops in the middle. */
  function locked(lockedPath: string) {
    vi.mocked(renameSync).mockImplementation((source, dest) => {
      if (String(source) === lockedPath) throw EXDEV()
      realFs.renameSync(source, dest)
    })
    vi.mocked(rmSync).mockImplementation((p, o) => {
      if (String(p) === lockedPath) lockedSource(lockedPath)
      realFs.rmSync(p, o)
    })
  }
  function build() {
    const casa = createFakeHome()
    const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog: null, agora: () => new Date('2026-11-09T12:00:00Z') })
    const item = ctl.universo('claude').find((i) => i.id === 'claude:skill:remotion-video')!
    return { casa, bib: ctl.biblioteca, item, origem: join(casa.home, '.claude', 'skills', 'remotion-video') }
  }

  it('stash: the entry stays (the skill is whole in the library) and the error names the leftover', () => {
    const t = build()
    locked(t.origem)
    expect(() => t.bib.guardar(t.item)).toThrow(ErroOrigemFicou)
    const [g, ...others] = t.bib.ler().guardados
    expect(others).toEqual([])
    expect(g!.id).toBe('claude:skill:remotion-video')
    expect(readFileSync(join(g!.para!, 'rules', 'timing.md'), 'utf8')).toBe('Use frames, not seconds.')
    expect(existsSync(join(g!.para!, 'SKILL.md'))).toBe(true)
    expect(readdirSync(dirname(g!.para!))).toEqual(['remotion-video'])
  })

  it('restore: the skill comes back whole, the entry goes away and the error names the leftover in the library', () => {
    const t = build()
    const g = t.bib.guardar(t.item)
    locked(g.para!)
    let e: unknown
    try {
      t.bib.devolver(g)
    } catch (x) {
      e = x
    }
    expect(e).toBeInstanceOf(ErroOrigemFicou)
    expect(e).toMatchObject({ origem: g.para, destino: t.origem })
    expect(t.bib.ler().guardados).toEqual([])
    expect(readFileSync(join(t.origem, 'rules', 'timing.md'), 'utf8')).toBe('Use frames, not seconds.')
    expect(existsSync(join(t.origem, 'SKILL.md'))).toBe(true)
  })
})
describe('another tool\'s file that changed between the read and the write', () => {
  const read = (p: string) => readFileSync(p, 'utf8')

  it('gravarConfig with the text read: writes when the file is still the same, refuses when it changed, without a copy or a temporary file', () => {
    const dir = tmp()
    const file = join(dir, '.claude.json')
    writeFileSync(file, '{"a":1}')
    gravarConfig(file, '{"a":2}', new Set(), { esperado: '{"a":1}' })
    expect(read(file)).toBe('{"a":2}')
    expect(read(file + '.sa-bak')).toBe('{"a":1}')
    // Another program wrote after the read: the change does not go in and the file stays as the other one left it.
    writeFileSync(file, '{"a":2,"doClaude":true}')
    expect(() => gravarConfig(file, '{"a":3}', new Set(), { esperado: '{"a":2}' })).toThrow(ErroMudouNoMeio)
    expect(() => gravarConfig(file, '{"a":3}', new Set(), { esperado: '{"a":2}' })).toThrow(file)
    expect(read(file)).toBe('{"a":2,"doClaude":true}')
    expect(read(file + '.sa-bak')).toBe('{"a":1}')
    expect(readdirSync(dir).sort()).toEqual(['.claude.json', '.claude.json.sa-bak'])
  })

  it('a file that did not exist at the read and showed up, or existed and went away, is also refused', () => {
    const dir = tmp()
    const file = join(dir, 'mcp.json')
    gravarConfig(file, '{}', new Set(), { esperado: null })
    expect(read(file)).toBe('{}')
    expect(() => gravarConfig(file, '{"x":1}', new Set(), { esperado: null })).toThrow(ErroMudouNoMeio)
    expect(read(file)).toBe('{}')
    const gone = join(dir, 'sumiu.json')
    expect(() => gravarTexto(gone, '{"x":1}', { esperado: '{}' })).toThrow(ErroMudouNoMeio)
    expect(existsSync(gone)).toBe(false)
  })

  /** A controller in which another program rewrites the file right after the library reads it (only once). */
  function withIntruder(file: (home: string) => string, fresh: (before: string) => string) {
    const casa = createFakeHome()
    const alvo = file(casa.home)
    let armed = false
    let written = ''
    const agora = () => {
      if (armed) {
        armed = false
        written = fresh(read(alvo))
        writeFileSync(alvo, written)
      }
      return new Date('2026-11-09T12:00:00Z')
    }
    const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog: null, agora })
    const item = (id: string) => ctl.universo(id.split(':')[0] as 'claude').find((i) => i.id === id)!
    return { casa, ctl, alvo, item, armar: () => (armed = true), gravado: () => written }
  }
  const withKey = (before: string) => JSON.stringify({ ...JSON.parse(before), oauthAccount: { doClaude: true } }, null, 2) + '\n'

  it('stash a connector (json): the other program\'s change stays, the connector does not leave and nothing is left in the library', () => {
    const t = withIntruder((home) => join(home, '.claude.json'), withKey)
    const item = t.item('claude:mcp:playwright')
    t.armar()
    expect(() => t.ctl.biblioteca.guardar(item)).toThrow(ErroMudouNoMeio)
    expect(read(t.alvo)).toBe(t.gravado())
    expect(JSON.parse(read(t.alvo)).mcpServers.playwright).toBeDefined()
    expect(t.ctl.biblioteca.ler().guardados).toEqual([])
    expect(existsSync(join(t.casa.home, '.specialist-agent', 'biblioteca', 'claude', 'mcp', 'playwright.json'))).toBe(false)
    // With nobody in between, the next attempt passes and takes the other program's change along.
    t.ctl.biblioteca.guardar(t.item('claude:mcp:playwright'))
    const after = JSON.parse(read(t.alvo))
    expect(after.mcpServers.playwright).toBeUndefined()
    expect(after.oauthAccount).toEqual({ doClaude: true })
  })

  it('stash a plugin (settings.json flag) and a Codex connector (toml): same refusal', () => {
    const s = withIntruder((home) => join(home, '.claude', 'settings.json'), withKey)
    const plugin = s.item('claude:plugin:vid@mkt')
    s.armar()
    expect(() => s.ctl.biblioteca.guardar(plugin)).toThrow(ErroMudouNoMeio)
    expect(read(s.alvo)).toBe(s.gravado())
    expect(s.ctl.biblioteca.ler().guardados).toEqual([])

    const c = withIntruder((home) => join(home, '.codex', 'config.toml'), (before) => before + '\n# linha do Codex\n')
    const connector = c.item('codex:mcp:blender')
    c.armar()
    expect(() => c.ctl.biblioteca.guardar(connector)).toThrow(ErroMudouNoMeio)
    expect(read(c.alvo)).toBe(c.gravado())
    expect(c.ctl.biblioteca.ler().guardados).toEqual([])
  })

  describe('besides stash: restore, create, atualizarConector and removerCriados', () => {
    afterEach(() => void vi.mocked(readFileSync).mockImplementation(realFs.readFileSync))

    /**
     * Another program writes to the file right after the n-th read of it by the library (only once): the last
     * read before the change. Returns the text the other program left.
     */
    function intruderOnRead(target: string, n: number, fresh: (before: string | null) => string): () => string | null {
      let missing = n
      let written: string | null = null
      const realRead = realFs.readFileSync as (...args: unknown[]) => string | Buffer
      vi.mocked(readFileSync).mockImplementation(((...args: unknown[]) => {
        const now = args[0] === target && missing > 0 && --missing === 0
        let readText: string | null = null
        try {
          const r = realRead(...args)
          readText = String(r)
          return r
        } finally {
          if (now) {
            written = fresh(readText)
            realFs.writeFileSync(target, written)
          }
        }
      }) as typeof readFileSync)
      return () => written
    }
    function build() {
      const casa = createFakeHome()
      const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog: null, agora: () => new Date('2026-11-09T12:00:00Z') })
      const item = (id: string) => ctl.universo(id.split(':')[0] as 'claude').find((i) => i.id === id)!
      return { casa, ctl, bib: ctl.biblioteca, item }
    }
    const withLine = (before: string | null) => '# linha do Codex\n' + (before ?? '')
    const withKeyOrNew = (before: string | null) => withKey(before ?? '{}')
    const SA = ['mcpServers', 'specialist-agent']
    const NPX = { command: 'npx', args: ['-y', 'specialist-agent', 'mcp'] }

    it('restore a connector (json), a plugin (flag) and a Codex connector (toml): refusal and the item stays stashed', () => {
      const cases = [
        { id: 'claude:mcp:playwright', arquivo: ['.claude.json'], novo: withKeyOrNew },
        { id: 'claude:plugin:vid@mkt', arquivo: ['.claude', 'settings.json'], novo: withKeyOrNew },
        { id: 'codex:mcp:blender', arquivo: ['.codex', 'config.toml'], novo: withLine },
      ]
      for (const testCase of cases) {
        const t = build()
        const target = join(t.casa.home, ...testCase.arquivo)
        const g = t.bib.guardar(t.item(testCase.id))
        const written = intruderOnRead(target, 1, testCase.novo)
        expect(() => t.bib.devolver(g), testCase.id).toThrow(ErroMudouNoMeio)
        expect(read(target), testCase.id).toBe(written())
        expect(t.bib.ler().guardados.map((x) => x.id)).toEqual([testCase.id])
        if (g.para) expect(existsSync(g.para), testCase.id).toBe(true)
        // With nobody in between, the next attempt restores and takes the other program's change along.
        t.bib.devolver(g)
        expect(t.bib.ler().guardados).toEqual([])
        expect(read(target), testCase.id).toContain(testCase.novo === withLine ? '# linha do Codex' : '"doClaude": true')
      }
    })

    it('create the connector registration (json and toml, in an existing file and in a new file): refusal and nothing is recorded', () => {
      const t = build()
      const cases = [
        { ia: 'cursor' as const, alavanca: { modo: 'json' as const, arquivo: join(t.casa.home, '.cursor', 'mcp.json'), chave: SA }, novo: withKeyOrNew },
        { ia: 'cursor' as const, alavanca: { modo: 'json' as const, arquivo: join(t.casa.home, '.cursor', 'novo.json'), chave: SA }, novo: withKeyOrNew },
        { ia: 'codex' as const, alavanca: { modo: 'toml' as const, arquivo: join(t.casa.home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'specialist-agent'] }, novo: withLine },
        { ia: 'codex' as const, alavanca: { modo: 'toml' as const, arquivo: join(t.casa.home, '.codex', 'novo.toml'), tabela: ['mcp_servers', 'specialist-agent'] }, novo: withLine },
      ]
      for (const { ia, alavanca, novo } of cases) {
        const written = intruderOnRead(alavanca.arquivo, 1, novo)
        expect(() => t.bib.criar({ ia, alavanca, valor: NPX }), alavanca.arquivo).toThrow(ErroMudouNoMeio)
        expect(read(alavanca.arquivo), alavanca.arquivo).toBe(written())
        expect(existsSync(alavanca.arquivo + '.sa-bak'), alavanca.arquivo).toBe(false)
      }
      expect(t.bib.ler().criados).toEqual([])
    })

    it('atualizarConector: refusal and the manifest keeps the previous registration', () => {
      const t = build()
      const cursor = { modo: 'json' as const, arquivo: join(t.casa.home, '.cursor', 'mcp.json'), chave: SA }
      const codex = { modo: 'toml' as const, arquivo: join(t.casa.home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'specialist-agent'] }
      const CMD = { command: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp'] }
      t.bib.criar({ ia: 'cursor', alavanca: cursor, valor: NPX })
      t.bib.criar({ ia: 'codex', alavanca: codex, valor: NPX })
      for (const [ia, alavanca, fresh] of [['cursor', cursor, withKeyOrNew], ['codex', codex, withLine]] as const) {
        const written = intruderOnRead(alavanca.arquivo, 1, fresh)
        expect(() => t.bib.atualizarConector(ia, { alavanca, valor: CMD }), ia).toThrow(ErroMudouNoMeio)
        expect(read(alavanca.arquivo), ia).toBe(written())
        expect(read(alavanca.arquivo), ia).not.toContain('"cmd"')
      }
      expect(t.bib.ler().criados.map((c) => c.valor)).toEqual([NPX, NPX])
    })

    it('removerCriados: does not rewrite or delete the file another program wrote after the read', () => {
      const cases = [
        // The file already existed: only the entry would leave, by rewriting.
        { ia: 'cursor' as const, alavanca: (home: string) => ({ modo: 'json' as const, arquivo: join(home, '.cursor', 'mcp.json'), chave: SA }), novo: withKeyOrNew },
        { ia: 'codex' as const, alavanca: (home: string) => ({ modo: 'toml' as const, arquivo: join(home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'specialist-agent'] }), novo: withLine },
        // The file belongs to Specialist Agent and would end up empty: it would be deleted, with the other program's change inside.
        { ia: 'cursor' as const, alavanca: (home: string) => ({ modo: 'json' as const, arquivo: join(home, '.cursor', 'novo.json'), chave: SA }), novo: withKeyOrNew },
        { ia: 'codex' as const, alavanca: (home: string) => ({ modo: 'toml' as const, arquivo: join(home, '.codex', 'novo.toml'), tabela: ['mcp_servers', 'specialist-agent'] }), novo: withLine },
      ]
      for (const testCase of cases) {
        const t = build()
        const alavanca = testCase.alavanca(t.casa.home)
        expect(t.bib.criar({ ia: testCase.ia, alavanca, valor: NPX })).toBe(true)
        // The first read is the check that it can be read; the second, the one before the change.
        const written = intruderOnRead(alavanca.arquivo, 2, testCase.novo)
        expect(() => t.bib.removerCriados(testCase.ia), alavanca.arquivo).toThrow(ErroMudouNoMeio)
        expect(existsSync(alavanca.arquivo), alavanca.arquivo).toBe(true)
        expect(read(alavanca.arquivo), alavanca.arquivo).toBe(written())
        expect(read(alavanca.arquivo), alavanca.arquivo).toContain('specialist-agent')
        expect(t.bib.ler().criados).toHaveLength(1)
        // With nobody in between, the entry leaves and the other program's change stays.
        expect(t.bib.removerCriados(testCase.ia).removidos).toHaveLength(1)
        expect(read(alavanca.arquivo), alavanca.arquivo).not.toContain('specialist-agent')
        expect(read(alavanca.arquivo), alavanca.arquivo).toContain(testCase.novo === withLine ? '# linha do Codex' : '"doClaude": true')
      }
    })
  })
})