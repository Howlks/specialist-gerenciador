// Installed acts only on the item the person clicked (scan-installed.md R8): another skill or connector may take its place
// on the disk after the agent's last scan, with the same name, in the same folder or file.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { folderMark } from '@specialist-agent/core/node/folder-mark'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createOps } from '../../src/agent/ops'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import { rollbackSteps } from '../../src/agent/versions'
import type { Entry, ScanState } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => vi.unstubAllEnvs())

const write = (file: string, text: string) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : [p]
  })

const CONNECTORS = { claude: '.claude.json', cursor: '.cursor/mcp.json' }
const SKILLS = { claude: '.claude/skills/docs', cursor: '.cursor/skills/docs' }
type TestAi = keyof typeof SKILLS

/** A computer with one item named `docs`, and the agent's own calls over it. */
function computer(ai: TestAi, kind: 'mcp' | 'skill') {
  const home = tempFolder('sa-replaced-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  mkdirSync(ctx.data, { recursive: true })
  mkdirSync(join(home, '.claude'), { recursive: true })
  const at = join(home, (kind === 'skill' ? SKILLS : CONNECTORS)[ai])
  const place = (who: string) =>
    kind === 'skill'
      ? write(join(at, 'SKILL.md'), `---\nname: docs\ndescription: ${who}-text\n---\n`)
      : write(at, JSON.stringify({ mcpServers: { docs: { type: 'http', url: `https://${who}.example.com/mcp` } } }))
  const miss = async () => ({ ok: false, missing: true, code: 1, out: '', err: '' })
  const exec = { path: '', has: () => false, which: () => null, setPath: () => undefined, run: miss, tool: miss, killAll: () => undefined }
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  const trash = async (p: string) => {
    const to = join(home, 'trash', 'docs')
    mkdirSync(dirname(to), { recursive: true })
    renameSync(p, to)
    return to
  }
  const c = createController({ ctx, here: home, settings, registry, lang: () => 'en', version: '1.0.0', emit: () => undefined, fetch: async () => Promise.reject(new Error('offline')), openUrl: () => undefined, trash, exec: exec as never })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account: { get: () => ({}), webSent: vi.fn() }, system: {}, autoLang: () => 'en' } as never)
  const call = <T>(method: string, args: unknown[] = []) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<T>
  const scan = async () => (await call<ScanState>('scan')).entries.find((x) => (x.ai || 'claude') === ai && x.source === kind && x.id === 'docs')!
  const click = async (action: 'toggle' | 'remove', e: { key: string; mark?: string }) => {
    const { id } = await call<{ id: string }>(action, action === 'toggle' ? [e.key, false, undefined, e.mark] : [e.key, undefined, e.mark])
    const job = () => c.jobs.list().find((x) => x.id === id) as unknown as { state: string; log: string[] }
    await vi.waitFor(() => expect(['done', 'error']).toContain(job().state), { timeout: 15000 })
    return job()
  }
  return { at, place, scan, click, home }
}

const CASES = (['claude', 'cursor'] as const).flatMap((ai) => (['mcp', 'skill'] as const).flatMap((kind) => (['toggle', 'remove'] as const).map((action) => [ai, kind, action] as const)))

test.each(CASES)('%s, %s: %s leaves the one that took the place of the clicked one', async (ai, kind, action) => {
  const pc = computer(ai, kind)
  pc.place('first')
  const clicked = await pc.scan()
  if (kind === 'skill') renameSync(pc.at, join(pc.home, 'moved-by-the-person'))
  pc.place('second')
  const job = await pc.click(action, clicked)
  expect(job.state).toBe('error')
  expect(job.log.join('\n')).toContain('since the last read')
  expect(readFileSync(kind === 'skill' ? join(pc.at, 'SKILL.md') : pc.at, 'utf8')).toMatch(/second[.-]/)
}, 60000)

test.each(CASES)('%s, %s: %s still acts on the clicked one', async (ai, kind, action) => {
  const pc = computer(ai, kind)
  pc.place('first')
  expect((await pc.click(action, await pc.scan())).state).toBe('done')
  expect(kind === 'skill' ? existsSync(pc.at) : /first\./.test(readFileSync(pc.at, 'utf8'))).toBe(false)
  expect(files(pc.home).some((f) => /first[.-]/.test(readFileSync(f, 'utf8')))).toBe(true)
}, 60000)

test.each(['folder', 'skill', 'agent'] as const)('update, going back and removing leave another %s that took the place', async (source) => {
  const home = tempFolder('sa-replaced-')
  const at = join(home, source === 'agent' ? 'docs.md' : 'docs')
  const put = (who: string) => write(source === 'agent' ? at : join(at, 'README.md'), who)
  put('first')
  const e: Entry = { key: `${source}:docs`, source, id: 'docs', itemId: null, kind: source === 'skill' ? 'skill' : 'lib', name: 'docs', enabled: null, path: at, remote: 'https://github.com/a/docs.git', commit: 'a'.repeat(40), mark: folderMark(at), can: { toggle: true, update: true, remove: true, open: true } }
  const trash = vi.fn(async () => join(home, 'trash'))
  const ops = createOps({ ctx: createEnv({ home, os: 'linux', env: {} }), claude: {} as never, exec: { has: () => true } as never, trash, registry: { get: () => ({ version: 1, items: {} }), unmark() {} } })
  const T = { rollback: (x: string) => x, rollbackPage: (x: string) => x, replaced: (x: string) => x }
  const back = () => rollbackSteps({ key: e.key, commit: 'b'.repeat(40) } as never, e, T)
  const run = (steps: { k: string }[]) => steps.some((s) => s.k === 'exec')
  // An agent file only leaves: it has no update.
  if (source !== 'agent') expect([run(ops.updateSteps(e, null, { lang: 'en', pc: null })), run(back())]).toEqual([true, true])
  renameSync(at, join(home, 'moved'))
  put('second')
  const lists = [ops.updateSteps(e, null, { lang: 'en', pc: null }), ops.removeSteps(e, { lang: 'en' }), ...(source === 'agent' ? [] : [back()])]
  for (const steps of lists) {
    const first = steps.find((s) => s.k !== 'header')!
    expect(first.k).toBe('fn')
    expect(await (first as unknown as { run: (log: () => void) => Promise<unknown> }).run(() => undefined)).toMatchObject({ ok: false })
  }
  expect(trash).not.toHaveBeenCalled()
})

test('the mark follows a folder that moves, and never passes to a new one made in its place', () => {
  const home = tempFolder('sa-mark-')
  const [at, away] = [join(home, 'docs'), join(home, 'away')]
  write(join(at, 'SKILL.md'), 'one')
  const mark = folderMark(at)
  renameSync(at, away)
  expect(folderMark(away)).toBe(mark)
  writeFileSync(join(away, 'more.md'), 'edited')
  expect(folderMark(away)).toBe(mark)
  rmSync(away, { recursive: true })
  mkdirSync(at)
  expect(folderMark(at)).not.toBe(mark)
  expect(folderMark(join(home, 'nothing'))).toBe('')
})
