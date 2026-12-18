// current.json and the loader (start.mjs): written via temporary file and rename, and the loader repairs an
// current.json that cannot be read. Everything in a temporary folder, with fake versions.
import { spawnSync } from 'node:child_process'
import { linkSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LOADER, agentPaths } from '../src/agent/paths.ts'
import { markVersion } from '../src/agent/installation.ts'
import { tempFolder } from './temp-folder.ts'

const tmp = () => tempFolder('sa-gravacao-')
/** A link to the current file: overwriting changes the link; a rename leaves the link with the previous content. */
const photoByLink = (file: string) => {
  const link = file + '.link'
  linkSync(file, link)
  return () => readFileSync(link, 'utf8')
}

/** An agent folder with fake versions and the real loader. `state` is the text of agent.json, next to it. */
function build(versions: Record<string, string>, current: string | null, state: string | null = null) {
  const root = tmp()
  const dir = join(root, 'agent')
  mkdirSync(join(dir, 'versions'), { recursive: true })
  if (state !== null) writeFileSync(join(root, 'agent.json'), state)
  for (const [v, code] of Object.entries(versions)) {
    mkdirSync(join(dir, 'versions', v, 'dist'), { recursive: true })
    writeFileSync(join(dir, 'versions', v, 'dist', 'specialist-agent.mjs'), code)
  }
  writeFileSync(join(dir, 'start.mjs'), LOADER)
  if (current !== null) writeFileSync(join(dir, 'current.json'), current)
  const run = ({ preload = [], proof = '' }: { preload?: string[]; proof?: string } = {}) => spawnSync(process.execPath, [...preload, join(dir, 'start.mjs')], { encoding: 'utf8', env: { ...process.env, SA_PROOF: proof } })
  return { dir, root, run, currentJson: () => JSON.parse(readFileSync(join(dir, 'current.json'), 'utf8')) }
}

/** What the spy logs for one write of current.json: the file to disk, the rename and, on Mac and Linux, the folder to disk. */
const ONE_WRITE = ['[fsync]', '[troca current.json]', ...(process.platform === 'win32' ? [] : ['[fsync pasta]'])]

/** A module loaded before the loader (`--require`) that logs to stderr each fsync (of a file or a folder) and each rename. */
function diskSpy(folder: string): string[] {
  const file = join(folder, 'espiao.cjs')
  writeFileSync(
    file,
    [
      "const fs = require('node:fs')",
      "const { basename } = require('node:path')",
      'const { fsyncSync, renameSync } = fs',
      "fs.fsyncSync = (fd) => (process.stderr.write(fs.fstatSync(fd).isDirectory() ? '[fsync pasta]\\n' : '[fsync]\\n'), fsyncSync(fd))",
      "fs.renameSync = (de, para) => (process.stderr.write('[troca ' + basename(String(para)) + ']\\n'), renameSync(de, para))",
      "require('node:module').syncBuiltinESMExports()",
    ].join('\n'),
  )
  return ['--require', file]
}

describe('markVersion writes through a temporary file and a rename', () => {
  it('current.json and the loader are replaced whole and no temporary file is left', () => {
    const c = agentPaths('linux', tmp())
    markVersion(c, '3.1.0')
    writeFileSync(c.launcher, '// carregador antigo')
    const currentBefore = photoByLink(c.current)
    const loaderBefore = photoByLink(c.launcher)
    markVersion(c, '3.2.0')
    expect(JSON.parse(currentBefore())).toEqual({ version: '3.1.0' })
    expect(loaderBefore()).toBe('// carregador antigo')
    expect(JSON.parse(readFileSync(c.current, 'utf8'))).toEqual({ version: '3.2.0', previous: '3.1.0' })
    expect(readFileSync(c.launcher, 'utf8')).toBe(LOADER)
    expect(readdirSync(c.agent).sort()).toEqual(['current.json', 'current.json.link', 'start.mjs', 'start.mjs.link'])
  })
})

describe('loader: a current.json that cannot be read', { timeout: 30000 }, () => {
  const VERSIONS = { '3.2.0': "console.log('SUBIU 3.2.0')", '3.10.0': "console.log('SUBIU 3.10.0')", '3.9.0.downloading': "console.log('SUBIU baixando')" }

  it('cut in the middle: opens the newest installed version and rewrites current.json', () => {
    const m = build(VERSIONS, '{"version":"3.10')
    const r = m.run()
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('SUBIU 3.10.0')
    expect(r.stderr).toContain('current.json')
    expect(m.currentJson()).toEqual({ version: '3.10.0', previous: '3.2.0' })
    // Repaired: the next start opens without a warning.
    const again = m.run()
    expect(again.stdout).toContain('SUBIU 3.10.0')
    expect(again.stderr).toBe('')
  })

  it('empty, without the version, missing or as an older version wrote it (Portuguese keys): also repairs', () => {
    for (const current of ['', '{"previous":"3.2.0"}', '[]', null, '{"versao":"3.2.0","anterior":"3.1.0","prova":1,"provaEm":1}']) {
      const m = build(VERSIONS, current)
      expect(m.run().stdout).toContain('SUBIU 3.10.0')
      expect(m.currentJson().version).toBe('3.10.0')
    }
  })

  it('a repaired version that does not even load rolls back to the other installed one', () => {
    const m = build({ '3.2.0': "console.log('SUBIU 3.2.0')", '3.3.0': "throw new Error('quebrou')" }, '{"ver')
    expect(m.run().stdout).toContain('SUBIU 3.2.0')
    expect(m.currentJson()).toEqual({ version: '3.2.0', failed: ['3.3.0'] })
  })

  describe('with a downloaded version still waiting to install', () => {
    const DOWNLOADED = { '3.1.0': "console.log('SUBIU 3.1.0')", '3.2.0': "console.log('SUBIU 3.2.0')", '3.3.0': "console.log('SUBIU 3.3.0')" }
    const state = (version: unknown) => JSON.stringify({ token: 'x'.repeat(43), generation: 2, version })

    it('opens the last version that started (the one in agent.json), not the downloaded one, and the previous one is the installed one below it', () => {
      const m = build(DOWNLOADED, '{"version":"3.2', state('3.2.0'))
      const r = m.run()
      expect(r.stdout).toContain('SUBIU 3.2.0')
      expect(r.stderr).toContain('a última versão que subiu, a 3.2.0')
      expect(m.currentJson()).toEqual({ version: '3.2.0', previous: '3.1.0' })
    })

    it('the oldest installed version that started has no previous one', () => {
      const m = build(DOWNLOADED, '', state('3.1.0'))
      expect(m.run().stdout).toContain('SUBIU 3.1.0')
      expect(m.currentJson()).toEqual({ version: '3.1.0' })
    })

    it('agent.json without a version, with a version that is not installed or unreadable: the newest installed one counts', () => {
      for (const e of [state(undefined), state('9.9.9'), state(3), '{"version":"3.1', 'null']) {
        const m = build(DOWNLOADED, '{"version":"3.2', e)
        const r = m.run()
        expect(r.stdout, e).toContain('SUBIU 3.3.0')
        expect(r.stderr, e).toContain('a versão instalada mais nova, a 3.3.0')
        expect(m.currentJson(), e).toEqual({ version: '3.3.0', previous: '3.2.0' })
      }
    })
  })

  it('if even rewriting fails, it opens the chosen version anyway and warns with the error code', () => {
    const m = build(VERSIONS, null)
    // current.json is a folder with content: it cannot be read and the rename fails on any system.
    mkdirSync(join(m.dir, 'current.json'))
    writeFileSync(join(m.dir, 'current.json', 'dentro.txt'), 'x')
    const r = m.run()
    expect(r.stdout).toContain('SUBIU 3.10.0')
    expect(r.status).toBe(0)
    expect(r.stderr).toMatch(/current\.json nem regravar \(E[A-Z]+\)/)
    expect(readdirSync(m.dir).sort()).toEqual(['current.json', 'start.mjs', 'versions'])
    expect(readFileSync(join(m.dir, 'current.json', 'dentro.txt'), 'utf8')).toBe('x')
  })

  it('with no installed version: exits with an error that says what to do, without creating current.json', () => {
    const m = build({}, '{"ver')
    const r = m.run()
    expect(r.status).not.toBe(0)
    expect(r.stderr).toContain('npx specialist-agent open')
    expect(readFileSync(join(m.dir, 'current.json'), 'utf8')).toBe('{"ver')
  })

  it('the repair flushes current.json to disk (fsync) before the rename, and the folder after it on Mac and Linux', () => {
    const m = build(VERSIONS, '{"version":"3.10')
    const r = m.run({ preload: diskSpy(m.root) })
    expect(r.stdout).toContain('SUBIU 3.10.0')
    expect(r.stderr.split(/\r?\n/).filter((l) => l.startsWith('['))).toEqual(ONE_WRITE)
  })

  it('the proof spent on the update restart replaces current.json whole, with fsync, and leaves no temporary file', () => {
    const before = '{"version":"3.3.0","previous":"3.2.0","proof":0}'
    const m = build({ '3.2.0': "console.log('SUBIU 3.2.0')", '3.3.0': "console.log('SUBIU 3.3.0')" }, before)
    const photo = photoByLink(join(m.dir, 'current.json'))
    const r = m.run({ preload: diskSpy(m.root), proof: '1' })
    expect(r.stdout).toContain('SUBIU 3.3.0')
    expect(r.stderr.split(/\r?\n/).filter((l) => l.startsWith('['))).toEqual(ONE_WRITE)
    expect(photo()).toBe(before)
    expect(m.currentJson()).toEqual({ version: '3.3.0', previous: '3.2.0', proof: 1, proofAt: expect.any(Number) })
    expect(readdirSync(m.dir).sort()).toEqual(['current.json', 'current.json.link', 'start.mjs', 'versions'])
    // Another start (command, MCP, link) does not use up the proof: nothing is written.
    expect(m.run({ preload: diskSpy(m.root) }).stderr).toBe('')
  })

  it('the rollback to the previous one replaces current.json whole and leaves no temporary file', () => {
    const before = '{"version":"3.3.0","previous":"3.2.0","proof":0}'
    const m = build({ '3.2.0': "console.log('SUBIU 3.2.0')", '3.3.0': "throw new Error('quebrou')" }, before)
    const photo = photoByLink(join(m.dir, 'current.json'))
    expect(m.run().stdout).toContain('SUBIU 3.2.0')
    expect(photo()).toBe(before)
    expect(m.currentJson()).toEqual({ version: '3.2.0', failed: ['3.3.0'] })
    expect(readdirSync(m.dir).sort()).toEqual(['current.json', 'current.json.link', 'start.mjs', 'versions'])
  })
})
