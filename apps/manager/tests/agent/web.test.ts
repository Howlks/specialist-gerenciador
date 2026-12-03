// "Na web": the .zip of each skill with the folder and SKILL.md, without .git.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { createWeb, crc32 } from '../../src/agent/web'

function zipNames(buf: Buffer) {
  const names: string[] = []
  let o = 0
  while (buf.readUInt32LE(o) === 0x04034b50) {
    const method = buf.readUInt16LE(o + 8)
    const size = buf.readUInt32LE(o + 18)
    const n = buf.readUInt16LE(o + 26)
    const name = buf.subarray(o + 30, o + 30 + n).toString('utf8')
    const body = buf.subarray(o + 30 + n, o + 30 + n + size)
    const data = method === 8 ? inflateRawSync(body) : body
    expect(crc32(data), name).toBe(buf.readUInt32LE(o + 14))
    if (name.endsWith('SKILL.md')) expect(data.toString('utf8')).toContain('Olá, mundo')
    names.push(name)
    o += 30 + n + size
  }
  return names
}

test('on the web: builds the skill .zip with the folder and SKILL.md, without .git', () => {
  const home = mkdtempSync(join(tmpdir(), 'sa-web-'))
  const ctx = { data: join(home, '.specialist-agent'), base: join(home, 'SpecialistAgent') }
  const dir = join(home, '.claude', 'skills', 'minha-skill')
  mkdirSync(join(dir, 'ref'), { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), '---\nname: minha-skill\ndescription: teste\n---\nOlá, mundo')
  writeFileSync(join(dir, 'ref', 'a.txt'), 'x'.repeat(5000))
  mkdirSync(join(dir, '.git'))
  writeFileSync(join(dir, '.git', 'HEAD'), 'ref: refs/heads/main')
  const web = createWeb(ctx)
  const r = web.exportar({ key: 'skill:minha-skill', source: 'skill', name: 'Minha skill', path: dir })
  if (!r.ok) throw new Error('não gerou')
  const buf = readFileSync(r.files[0]!.file)
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  expect(buf.readUInt16LE(end + 10), 'só SKILL.md e ref/a.txt; .git fica de fora').toBe(2)
  expect(zipNames(buf).sort()).toEqual(['minha-skill/SKILL.md', 'minha-skill/ref/a.txt'])
  expect(web.list().map((x) => x.key)).toEqual(['skill:minha-skill'])
  expect(web.forget('skill:minha-skill')).toEqual([])
  expect(existsSync(r.files[0]!.file)).toBe(false)
  expect(web.exportar({ key: 'mcp:x', source: 'mcp', path: dir }).ok).toBe(false)
  const plug = join(home, 'plug')
  mkdirSync(join(plug, 'skills', 'a'), { recursive: true })
  writeFileSync(join(plug, 'skills', 'a', 'SKILL.md'), '---\nname: a\n---')
  const p = web.exportar({ key: 'plugin:p@m', source: 'plugin', name: 'P', path: plug, inventory: { skills: ['a', 'nao-existe'], commands: [], agents: [], mcp: [] } })
  expect(p.ok && p.files.length).toBe(1)
})

test('on the web: skills with the same folder in different items build separate .zip files, and forgetting one does not delete the other', () => {
  const home = mkdtempSync(join(tmpdir(), 'sa-web-'))
  const ctx = { data: join(home, '.specialist-agent'), base: join(home, 'SpecialistAgent') }
  const plugin = (name: string) => {
    const dir = join(home, name)
    mkdirSync(join(dir, 'skills', 'review'), { recursive: true })
    writeFileSync(join(dir, 'skills', 'review', 'SKILL.md'), `---\nname: review\n---\nOlá, mundo (${name})`)
    return dir
  }
  const inv = { skills: ['review'], commands: [], agents: [], mcp: [] }
  const loose = join(home, '.claude', 'skills', 'review')
  mkdirSync(loose, { recursive: true })
  writeFileSync(join(loose, 'SKILL.md'), '---\nname: review\n---\nOlá, mundo (solta)')
  const web = createWeb(ctx)
  const a = web.exportar({ key: 'plugin:a@m', source: 'plugin', name: 'A', path: plugin('a'), inventory: inv })
  const b = web.exportar({ key: 'plugin:b@m', source: 'plugin', name: 'B', path: plugin('b'), inventory: inv })
  const c = web.exportar({ key: 'skill:review', source: 'skill', name: 'Review', path: loose })
  if (!a.ok || !b.ok || !c.ok) throw new Error('não gerou')
  const files = [a, b, c].map((r) => r.files[0]!.file)
  expect(new Set(files.map((f) => f.toLowerCase())).size).toBe(3)
  expect(readFileSync(files[0]!).includes(Buffer.from('review/SKILL.md'))).toBe(true)
  expect(zipNames(readFileSync(files[1]!))).toEqual(['review/SKILL.md'])
  // Building the same item again reuses the same .zip.
  const b2 = web.exportar({ key: 'plugin:b@m', source: 'plugin', name: 'B', path: plugin('b'), inventory: inv })
  expect(b2.ok && b2.files[0]!.file).toBe(files[1])
  web.forget('plugin:a@m')
  expect(existsSync(files[0]!)).toBe(false)
  expect(existsSync(files[1]!) && existsSync(files[2]!)).toBe(true)
})

function setup() {
  const home = mkdtempSync(join(tmpdir(), 'sa-web-'))
  const ctx = { data: join(home, '.specialist-agent'), base: join(home, 'SpecialistAgent') }
  const skill = (dir: string, name: string, extra = 0) => {
    const d = join(dir, name)
    mkdirSync(d, { recursive: true })
    writeFileSync(join(d, 'SKILL.md'), `---
name: ${name}
---
Olá, mundo`)
    if (extra) writeFileSync(join(d, 'grande.bin'), Buffer.alloc(extra))
    return d
  }
  return { home, ctx, skill }
}

test('on the web: the person\'s .zip in the folder is not rewritten', () => {
  const { home, ctx, skill } = setup()
  const dir = skill(join(home, 's'), 'minha-skill')
  const folder = join(ctx.base, 'Para a web')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'minha-skill.zip'), 'da pessoa')
  const r = createWeb(ctx).exportar({ key: 'skill:minha-skill', source: 'skill', path: dir })
  if (!r.ok) throw new Error('não gerou')
  expect(readFileSync(join(folder, 'minha-skill.zip'), 'utf8')).toBe('da pessoa')
  expect(r.files[0]!.file).not.toBe(join(folder, 'minha-skill.zip'))
})

test('on the web: a large skill in the middle of the plugin leaves no loose .zip', () => {
  const { home, ctx, skill } = setup()
  const plug = join(home, 'plug')
  skill(join(plug, 'skills'), 'a')
  skill(join(plug, 'skills'), 'b', 31 * 1024 * 1024)
  const r = createWeb(ctx).exportar({ key: 'plugin:p@m', source: 'plugin', path: plug, inventory: { skills: ['a', 'b'], commands: [], agents: [], mcp: [] } })
  expect(r).toEqual({ ok: false, code: 'grande', name: 'b' })
  expect(existsSync(join(ctx.base, 'Para a web', 'a.zip'))).toBe(false)
})

test('on the web: building again deletes the .zip that the previous record had and no longer counts', () => {
  const { home, ctx, skill } = setup()
  const plug = join(home, 'plug')
  skill(join(plug, 'skills'), 'a')
  skill(join(plug, 'skills'), 'b')
  const web = createWeb(ctx)
  const entry = { key: 'plugin:p@m', source: 'plugin' as const, path: plug }
  const r1 = web.exportar({ ...entry, inventory: { skills: ['a', 'b'], commands: [], agents: [], mcp: [] } })
  const r2 = web.exportar({ ...entry, inventory: { skills: ['a'], commands: [], agents: [], mcp: [] } })
  if (!r1.ok || !r2.ok) throw new Error('não gerou')
  expect(existsSync(r1.files[0]!.file)).toBe(true)
  expect(existsSync(r1.files[1]!.file)).toBe(false)
})

test('on the web: the upload stored in the profile carries the item key, not only the skill name', async () => {
  const { createRpc } = await import('../../src/agent/rpc')
  const sent: [string[], boolean][] = []
  const a = { key: 'plugin:a@m', source: 'plugin', itemId: 'a', name: 'A' }
  const b = { key: 'plugin:b@m', source: 'plugin', itemId: 'b', name: 'B' }
  const records: Record<string, { key: string; itemId: string; files: { name: string }[] }> = {}
  const c = {
    entryByKey: (k: string) => (k === a.key ? a : k === b.key ? b : null),
    web: {
      exportar: (e: typeof a) => ((records[e.key] = { key: e.key, itemId: e.itemId, files: [{ name: 'review' }] }), { ok: true, files: [{ name: 'review', file: 'x', size: 1 }] }),
      get: (k: string) => records[k],
      forget: () => [],
    },
  }
  const account = { webSent: (names: string[], _id: string | null, on: boolean) => void sent.push([names, on]) }
  const rpc = createRpc({ c, ctx: { base: '/b', home: '/h' }, settings: {}, registry: {}, atualizacao: {}, account, sistema: {}, autoLang: () => 'pt' } as never)
  await rpc.chamar('webExport', [a.key], { confirmado: true } as never)
  await rpc.chamar('webExport', [b.key], { confirmado: true } as never)
  await rpc.chamar('webForget', [a.key], { confirmado: true } as never)
  expect(sent).toEqual([[['plugin:a@m/review'], true], [['plugin:b@m/review'], true], [['plugin:a@m/review'], false]])
})

test('on the web: a failure writing a plugin skill deletes the new .zip files of this run', () => {
  const { home, ctx, skill } = setup()
  const plug = join(home, 'plug')
  skill(join(plug, 'skills'), 'a')
  skill(join(plug, 'skills'), 'b')
  const web = createWeb(ctx)
  const entry = { key: 'plugin:p@m', source: 'plugin' as const, path: plug }
  const r1 = web.exportar({ ...entry, inventory: { skills: ['b'], commands: [], agents: [], mcp: [] } })
  if (!r1.ok) throw new Error('não gerou')
  // the registry .zip becomes a folder: writing b.zip fails after a.zip was already written
  rmSync(r1.files[0]!.file)
  mkdirSync(r1.files[0]!.file)
  expect(() => web.exportar({ ...entry, inventory: { skills: ['a', 'b'], commands: [], agents: [], mcp: [] } })).toThrow()
  expect(existsSync(join(ctx.base, 'Para a web', 'a.zip'))).toBe(false)
  expect(web.get(entry.key)?.files.map((x) => x.name)).toEqual(['b'])
})

test('on the web: a record path outside "Para a web" or without .zip is not deleted', () => {
  const { home, ctx } = setup()
  const outside = join(home, 'importante.txt')
  writeFileSync(outside, 'x')
  mkdirSync(ctx.data, { recursive: true })
  writeFileSync(join(ctx.data, 'web.json'), JSON.stringify({ versao: 1, itens: { k: { key: 'k', name: 'k', itemId: null, files: [{ name: 'x', file: outside, size: 1 }], at: '2026-01-01' } } }))
  createWeb(ctx).forget('k')
  expect(existsSync(outside)).toBe(true)
})
