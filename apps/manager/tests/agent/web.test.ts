// "Na web": the .zip of each skill with the folder and SKILL.md, without .git.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { createWeb, crc32 } from '../../src/agent/web'
import { tempFolder } from '../temp-folder'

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
  const home = tempFolder('sa-web-')
  const ctx = { data: join(home, '.specialist-agent'), base: join(home, 'SpecialistAgent') }
  const dir = join(home, '.claude', 'skills', 'minha-skill')
  mkdirSync(join(dir, 'ref'), { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), '---\nname: minha-skill\ndescription: teste\n---\nOlá, mundo')
  writeFileSync(join(dir, 'ref', 'a.txt'), 'x'.repeat(5000))
  mkdirSync(join(dir, '.git'))
  writeFileSync(join(dir, '.git', 'HEAD'), 'ref: refs/heads/main')
  const web = createWeb(ctx)
  const r = web.exportSkills({ key: 'skill:minha-skill', source: 'skill', name: 'Minha skill', path: dir })
  if (!r.ok) throw new Error('não gerou')
  const buf = readFileSync(r.files[0]!.file)
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  expect(buf.readUInt16LE(end + 10), 'só SKILL.md e ref/a.txt; .git fica de fora').toBe(2)
  expect(zipNames(buf).sort()).toEqual(['minha-skill/SKILL.md', 'minha-skill/ref/a.txt'])
  expect(web.list().map((x) => x.key)).toEqual(['skill:minha-skill'])
  expect(web.forget('skill:minha-skill')).toEqual([])
  expect(existsSync(r.files[0]!.file)).toBe(false)
  expect(web.exportSkills({ key: 'mcp:x', source: 'mcp', path: dir }).ok).toBe(false)
  const plug = join(home, 'plug')
  mkdirSync(join(plug, 'skills', 'a'), { recursive: true })
  writeFileSync(join(plug, 'skills', 'a', 'SKILL.md'), '---\nname: a\n---')
  const p = web.exportSkills({ key: 'plugin:p@m', source: 'plugin', name: 'P', path: plug, inventory: { skills: ['a', 'nao-existe'], commands: [], agents: [], mcp: [] } })
  expect(p.ok && p.files.length).toBe(1)
})

test('on the web: skills with the same folder in different items build separate .zip files, and forgetting one does not delete the other', () => {
  const home = tempFolder('sa-web-')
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
  const a = web.exportSkills({ key: 'plugin:a@m', source: 'plugin', name: 'A', path: plugin('a'), inventory: inv })
  const b = web.exportSkills({ key: 'plugin:b@m', source: 'plugin', name: 'B', path: plugin('b'), inventory: inv })
  const c = web.exportSkills({ key: 'skill:review', source: 'skill', name: 'Review', path: loose })
  if (!a.ok || !b.ok || !c.ok) throw new Error('não gerou')
  const files = [a, b, c].map((r) => r.files[0]!.file)
  expect(new Set(files.map((f) => f.toLowerCase())).size).toBe(3)
  expect(readFileSync(files[0]!).includes(Buffer.from('review/SKILL.md'))).toBe(true)
  expect(zipNames(readFileSync(files[1]!))).toEqual(['review/SKILL.md'])
  // Building the same item again reuses the same .zip.
  const b2 = web.exportSkills({ key: 'plugin:b@m', source: 'plugin', name: 'B', path: plugin('b'), inventory: inv })
  expect(b2.ok && b2.files[0]!.file).toBe(files[1])
  web.forget('plugin:a@m')
  expect(existsSync(files[0]!)).toBe(false)
  expect(existsSync(files[1]!) && existsSync(files[2]!)).toBe(true)
})

function setup() {
  const home = tempFolder('sa-web-')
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
  const r = createWeb(ctx).exportSkills({ key: 'skill:minha-skill', source: 'skill', path: dir })
  if (!r.ok) throw new Error('não gerou')
  expect(readFileSync(join(folder, 'minha-skill.zip'), 'utf8')).toBe('da pessoa')
  expect(r.files[0]!.file).not.toBe(join(folder, 'minha-skill.zip'))
})

test('on the web: a large skill in the middle of the plugin leaves no loose .zip', () => {
  const { home, ctx, skill } = setup()
  const plug = join(home, 'plug')
  skill(join(plug, 'skills'), 'a')
  skill(join(plug, 'skills'), 'b', 31 * 1024 * 1024)
  const r = createWeb(ctx).exportSkills({ key: 'plugin:p@m', source: 'plugin', path: plug, inventory: { skills: ['a', 'b'], commands: [], agents: [], mcp: [] } })
  expect(r).toEqual({ ok: false, code: 'too-large', name: 'b' })
  expect(existsSync(join(ctx.base, 'Para a web', 'a.zip'))).toBe(false)
})

test('on the web: building again deletes the .zip that the previous record had and no longer counts', () => {
  const { home, ctx, skill } = setup()
  const plug = join(home, 'plug')
  skill(join(plug, 'skills'), 'a')
  skill(join(plug, 'skills'), 'b')
  const web = createWeb(ctx)
  const entry = { key: 'plugin:p@m', source: 'plugin' as const, path: plug }
  const r1 = web.exportSkills({ ...entry, inventory: { skills: ['a', 'b'], commands: [], agents: [], mcp: [] } })
  const r2 = web.exportSkills({ ...entry, inventory: { skills: ['a'], commands: [], agents: [], mcp: [] } })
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
    isPrivateEntry: () => false,
    web: {
      exportSkills: (e: typeof a) => ((records[e.key] = { key: e.key, itemId: e.itemId, files: [{ name: 'review' }] }), { ok: true, files: [{ name: 'review', file: 'x', size: 1 }] }),
      get: (k: string) => records[k],
      forget: () => [],
    },
  }
  const account = { webSent: (names: string[], _id: string | null, on: boolean) => void sent.push([names, on]) }
  const rpc = createRpc({ c, ctx: { base: '/b', home: '/h' }, settings: {}, registry: {}, selfUpdate: {}, account, system: {}, autoLang: () => 'pt' } as never)
  await rpc.call('webExport', [a.key], { confirmed: true } as never)
  await rpc.call('webExport', [b.key], { confirmed: true } as never)
  await rpc.call('webForget', [a.key], { confirmed: true } as never)
  expect(sent).toEqual([[['plugin:a@m/review'], true], [['plugin:b@m/review'], true], [['plugin:a@m/review'], false]])
})

test('on the web: a failure writing a plugin skill deletes the new .zip files of this run', () => {
  const { home, ctx, skill } = setup()
  const plug = join(home, 'plug')
  skill(join(plug, 'skills'), 'a')
  skill(join(plug, 'skills'), 'b')
  const web = createWeb(ctx)
  const entry = { key: 'plugin:p@m', source: 'plugin' as const, path: plug }
  const r1 = web.exportSkills({ ...entry, inventory: { skills: ['b'], commands: [], agents: [], mcp: [] } })
  if (!r1.ok) throw new Error('não gerou')
  // the registry .zip becomes a folder: writing b.zip fails after a.zip was already written
  rmSync(r1.files[0]!.file)
  mkdirSync(r1.files[0]!.file)
  expect(() => web.exportSkills({ ...entry, inventory: { skills: ['a', 'b'], commands: [], agents: [], mcp: [] } })).toThrow()
  expect(existsSync(join(ctx.base, 'Para a web', 'a.zip'))).toBe(false)
  expect(web.get(entry.key)?.files.map((x) => x.name)).toEqual(['b'])
})

test('on the web: a record path outside "Para a web" or without .zip is not deleted', () => {
  const { home, ctx } = setup()
  const outside = join(home, 'importante.txt')
  writeFileSync(outside, 'x')
  mkdirSync(ctx.data, { recursive: true })
  writeFileSync(join(ctx.data, 'web.json'), JSON.stringify({ version: 1, items: { k: { key: 'k', name: 'k', itemId: null, files: [{ name: 'x', file: outside, size: 1 }], at: '2026-01-01' } } }))
  createWeb(ctx).forget('k')
  expect(existsSync(outside)).toBe(true)
})

test('on the web: each .zip records the skill content hash, and sending again only rebuilds what is missing or out of date (R10, R18)', () => {
  const { home, ctx, skill } = setup()
  const dir = skill(join(home, 's'), 'revisar')
  const web = createWeb(ctx)
  const entry = { key: 'skill:revisar', source: 'skill' as const, path: dir }
  const r1 = web.exportSkills(entry)
  if (!r1.ok) throw new Error('não gerou')
  const file = r1.files[0]!
  expect(file.hash).toMatch(/^[0-9a-f]{64}$/)
  expect(web.skillHash(dir)).toBe(file.hash)
  // Up to date: the .zip on disk stays as it is (a marker written in it survives).
  writeFileSync(file.file, 'marca')
  const r2 = web.exportSkills(entry, { onlyIfStale: true })
  expect(r2.ok && r2.files[0]!.file).toBe(file.file)
  expect(readFileSync(file.file, 'utf8')).toBe('marca')
  // The skill changed: built again, with the new hash.
  writeFileSync(join(dir, 'SKILL.md'), '---\nname: revisar\n---\nOlá, mundo (2)')
  const r3 = web.exportSkills(entry, { onlyIfStale: true })
  if (!r3.ok) throw new Error('não gerou')
  expect(r3.files[0]!.hash).not.toBe(file.hash)
  expect(zipNames(readFileSync(file.file))).toEqual(['revisar/SKILL.md'])
  // The .zip was deleted: built again.
  rmSync(file.file)
  expect(web.exportSkills(entry, { onlyIfStale: true }).ok && existsSync(file.file)).toBe(true)
})

test('on the web: a record from before the hash is never up to date, and a new base folder gets a new .zip (R17, R18)', () => {
  const { home, ctx, skill } = setup()
  const dir = skill(join(home, 's'), 'revisar')
  const old = join(ctx.base, 'Para a web', 'revisar.zip')
  mkdirSync(join(ctx.base, 'Para a web'), { recursive: true })
  writeFileSync(old, 'antigo')
  mkdirSync(ctx.data, { recursive: true })
  writeFileSync(join(ctx.data, 'web.json'), JSON.stringify({ version: 1, items: { 'skill:revisar': { key: 'skill:revisar', name: 'r', itemId: null, files: [{ name: 'revisar', file: old, size: 6 }], at: '2026-01-01' } } }))
  const web = createWeb(ctx)
  const entry = { key: 'skill:revisar', source: 'skill' as const, path: dir }
  const r = web.exportSkills(entry, { onlyIfStale: true })
  expect(r.ok && r.files[0]!.hash).toBeTruthy()
  expect(readFileSync(old, 'utf8')).not.toBe('antigo')
  const moved = createWeb({ ...ctx, base: join(home, 'OutraBase') })
  const r2 = moved.exportSkills(entry, { onlyIfStale: true })
  expect(r2.ok && r2.files[0]!.file).toBe(join(home, 'OutraBase', 'Para a web', 'revisar.zip'))
  expect(existsSync(old)).toBe(false)
})

test('on the web: "Já enviei" marks the skill as sent; after an update it shows as changed until it is sent again (R19, R20)', () => {
  const { home, ctx, skill } = setup()
  const plug = join(home, 'plug')
  skill(join(plug, 'skills'), 'a')
  const b = skill(join(plug, 'skills'), 'b')
  let now = new Date('2026-12-01T10:00:00Z')
  const web = createWeb(ctx, { now: () => now })
  const entry = { key: 'plugin:p@m', source: 'plugin' as const, path: plug, inventory: { skills: ['a', 'b'], commands: [], agents: [], mcp: [] } }
  const entryOf = (k: string) => (k === entry.key ? entry : null)
  web.exportSkills(entry)
  const states = () => Object.fromEntries(web.list(entryOf)[0]!.files.map((f) => [f.name, f.state]))
  expect(states()).toEqual({ a: 'new', b: 'new' })
  const marked = web.markSent(entry.key, ['b'], true, entryOf)
  expect(marked[0]!.files.find((f) => f.name === 'b')).toMatchObject({ sentAt: '2026-12-01T10:00:00.000Z', state: 'sent' })
  expect(states()).toEqual({ a: 'new', b: 'sent' })
  // An update changes b on disk: the sent skill now differs from what went to Claude.ai.
  writeFileSync(join(b, 'SKILL.md'), '---\nname: b\n---\nOlá, mundo (versão 2)')
  expect(states()).toEqual({ a: 'new', b: 'changed' })
  // Building again keeps the upload mark: still changed until "Já enviei" again.
  now = new Date('2026-12-02T10:00:00Z')
  web.exportSkills(entry, { onlyIfStale: true })
  expect(states()).toEqual({ a: 'new', b: 'changed' })
  expect(web.get(entry.key)!.files.find((f) => f.name === 'b')!.sentAt).toBe('2026-12-01T10:00:00.000Z')
  web.markSent(entry.key, ['b'], true, entryOf)
  expect(states()).toEqual({ a: 'new', b: 'sent' })
  // The item left this computer: what was sent stays sent (it is still in Claude.ai).
  expect(web.list(() => null)[0]!.files.find((f) => f.name === 'b')!.state).toBe('sent')
  // Undoing the mark.
  web.markSent(entry.key, ['b'], false, entryOf)
  expect(states()).toEqual({ a: 'new', b: 'new' })
})

test('on the web: a record from before the hash takes the installed hash when marked as sent (R19)', () => {
  const { home, ctx, skill } = setup()
  const dir = skill(join(home, 's'), 'revisar')
  mkdirSync(ctx.data, { recursive: true })
  writeFileSync(join(ctx.data, 'web.json'), JSON.stringify({ version: 1, items: { 'skill:revisar': { key: 'skill:revisar', name: 'r', itemId: null, files: [{ name: 'revisar', file: join(ctx.base, 'Para a web', 'revisar.zip'), size: 6 }], at: '2026-01-01' } } }))
  const web = createWeb(ctx)
  const entry = { key: 'skill:revisar', source: 'skill' as const, path: dir }
  const [rec] = web.markSent(entry.key, ['revisar'], true, () => entry)
  expect(rec!.files[0]).toMatchObject({ sentHash: web.skillHash(dir), state: 'sent' })
})

test('on the web: "Tirar da lista" of one skill deletes only its .zip and keeps the item\'s others (R7)', () => {
  const { home, ctx, skill } = setup()
  const plug = join(home, 'plug')
  skill(join(plug, 'skills'), 'a')
  skill(join(plug, 'skills'), 'b')
  const web = createWeb(ctx)
  const entry = { key: 'plugin:p@m', source: 'plugin' as const, path: plug, inventory: { skills: ['a', 'b'], commands: [], agents: [], mcp: [] } }
  const r = web.exportSkills(entry)
  if (!r.ok) throw new Error('não gerou')
  const [a, b] = r.files
  const list = web.forget(entry.key, 'a')
  expect(list[0]!.files.map((f) => f.name)).toEqual(['b'])
  expect(existsSync(a!.file)).toBe(false)
  expect(existsSync(b!.file)).toBe(true)
  expect(web.forget(entry.key, 'b')).toEqual([])
  expect(existsSync(b!.file)).toBe(false)
})

test('on the web: webList compares with the installed items, webMarkSent and webForget pass the skill, and the profile only loses the forgotten skill', async () => {
  const { createRpc } = await import('../../src/agent/rpc')
  const calls: unknown[][] = []
  const sent: [string[], boolean][] = []
  const p = { key: 'plugin:p@m', source: 'plugin', itemId: 'p', name: 'P' }
  const c = {
    entryByKey: (k: string) => (k === p.key ? p : null),
    isPrivateEntry: () => false,
    web: {
      list: (entryOf: (k: string) => unknown) => (calls.push(['list', entryOf(p.key)]), []),
      markSent: (key: string, names: string[], on: boolean, entryOf: (k: string) => unknown) => (calls.push(['markSent', key, names, on, entryOf(p.key)]), []),
      get: () => ({ key: p.key, itemId: 'p', files: [{ name: 'a' }, { name: 'b' }] }),
      forget: (key: string, name: string | null) => (calls.push(['forget', key, name]), []),
    },
  }
  const account = { webSent: (names: string[], _id: string | null, on: boolean) => void sent.push([names, on]) }
  const rpc = createRpc({ c, ctx: { base: '/b', home: '/h' }, settings: {}, registry: {}, selfUpdate: {}, account, system: {}, autoLang: () => 'pt' } as never)
  await rpc.call('webList', [], {} as never)
  await rpc.call('webMarkSent', [p.key, ['a'], true], { confirmed: true } as never)
  await rpc.call('webForget', [p.key, 'a'], { confirmed: true } as never)
  await expect(rpc.call('webMarkSent', [p.key, 'a', true], { confirmed: true } as never)).rejects.toThrow()
  expect(calls).toEqual([['list', p], ['markSent', p.key, ['a'], true, p], ['forget', p.key, 'a']])
  expect(sent).toEqual([[['plugin:p@m/a'], false]])
})
test('on the web: the top folder inside the .zip is the SKILL.md name when Claude.ai accepts it, else the folder; a .zip with another top folder is rebuilt (R3, R10)', () => {
  const home = tempFolder('sa-web-raiz-')
  const ctx = { data: join(home, '.specialist-agent'), base: join(home, 'SpecialistAgent') }
  const skill = (folder: string, name: string) => {
    const dir = join(home, '.claude', 'skills', folder)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: teste\n---\nOlá, mundo`)
    return dir
  }
  const web = createWeb(ctx)
  const named = skill('Pasta Diferente', '"pdf-tools"')
  const r = web.exportSkills({ key: 'skill:Pasta Diferente', source: 'skill', name: 'PDF', path: named }, { onlyIfStale: true })
  if (!r.ok) throw new Error('não gerou')
  // The .zip file keeps the folder name; inside, the folder Claude.ai asks for.
  expect(r.files[0]).toMatchObject({ name: 'Pasta Diferente', root: 'pdf-tools' })
  expect(r.files[0]!.file.endsWith('Pasta Diferente.zip')).toBe(true)
  expect(zipNames(readFileSync(r.files[0]!.file))).toEqual(['pdf-tools/SKILL.md'])
  // Names Claude.ai refuses: the folder goes.
  for (const bad of ['Com Espaço', 'claude-helper', 'my-anthropic-kit', 'a--b', 'x'.repeat(65), '']) {
    const dir = skill('pasta-' + bad.length, bad)
    const b = web.exportSkills({ key: 'skill:pasta-' + bad.length, source: 'skill', name: 'B', path: dir })
    if (!b.ok) throw new Error('não gerou')
    expect(b.files[0]!.root, bad).toBe('pasta-' + bad.length)
  }
  // Up to date while the name stays; a new name in SKILL.md rebuilds it with the new top folder.
  const again = web.exportSkills({ key: 'skill:Pasta Diferente', source: 'skill', name: 'PDF', path: named }, { onlyIfStale: true })
  expect(again.ok && again.files[0]!.root).toBe('pdf-tools')
  writeFileSync(join(named, 'SKILL.md'), '---\nname: pdf-kit\n---\nOlá, mundo')
  const renamed = web.exportSkills({ key: 'skill:Pasta Diferente', source: 'skill', name: 'PDF', path: named }, { onlyIfStale: true })
  if (!renamed.ok) throw new Error('não gerou')
  expect(zipNames(readFileSync(renamed.files[0]!.file))).toEqual(['pdf-kit/SKILL.md'])
  // A record from before the field counts as the folder name: a skill whose name is the folder is not rebuilt for it.
  const plain = skill('plain', 'plain')
  const first = web.exportSkills({ key: 'skill:plain', source: 'skill', name: 'P', path: plain })
  if (!first.ok) throw new Error('não gerou')
  const db = JSON.parse(readFileSync(join(ctx.data, 'web.json'), 'utf8'))
  delete db.items['skill:plain'].files[0].root
  writeFileSync(join(ctx.data, 'web.json'), JSON.stringify(db))
  const before = readFileSync(first.files[0]!.file)
  const kept = web.exportSkills({ key: 'skill:plain', source: 'skill', name: 'P', path: plain }, { onlyIfStale: true })
  expect(kept.ok && kept.files[0]!.root).toBeUndefined()
  expect(readFileSync(first.files[0]!.file).equals(before)).toBe(true)
})