// "Na web": o .zip de cada skill com a pasta e o SKILL.md, sem .git.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { createWeb, crc32 } from '../../src/agente/web'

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

test('na web: gera o .zip da skill com a pasta e o SKILL.md, sem .git', () => {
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

test('na web: skills com a mesma pasta em itens diferentes geram .zip separados, e esquecer um não apaga o outro', () => {
  const home = mkdtempSync(join(tmpdir(), 'sa-web-'))
  const ctx = { data: join(home, '.specialist-agent'), base: join(home, 'SpecialistAgent') }
  const plugin = (nome: string) => {
    const dir = join(home, nome)
    mkdirSync(join(dir, 'skills', 'review'), { recursive: true })
    writeFileSync(join(dir, 'skills', 'review', 'SKILL.md'), `---\nname: review\n---\nOlá, mundo (${nome})`)
    return dir
  }
  const inv = { skills: ['review'], commands: [], agents: [], mcp: [] }
  const solta = join(home, '.claude', 'skills', 'review')
  mkdirSync(solta, { recursive: true })
  writeFileSync(join(solta, 'SKILL.md'), '---\nname: review\n---\nOlá, mundo (solta)')
  const web = createWeb(ctx)
  const a = web.exportar({ key: 'plugin:a@m', source: 'plugin', name: 'A', path: plugin('a'), inventory: inv })
  const b = web.exportar({ key: 'plugin:b@m', source: 'plugin', name: 'B', path: plugin('b'), inventory: inv })
  const c = web.exportar({ key: 'skill:review', source: 'skill', name: 'Review', path: solta })
  if (!a.ok || !b.ok || !c.ok) throw new Error('não gerou')
  const arquivos = [a, b, c].map((r) => r.files[0]!.file)
  expect(new Set(arquivos.map((f) => f.toLowerCase())).size).toBe(3)
  expect(readFileSync(arquivos[0]!).includes(Buffer.from('review/SKILL.md'))).toBe(true)
  expect(zipNames(readFileSync(arquivos[1]!))).toEqual(['review/SKILL.md'])
  // Gerar de novo o mesmo item reaproveita o mesmo .zip.
  const b2 = web.exportar({ key: 'plugin:b@m', source: 'plugin', name: 'B', path: plugin('b'), inventory: inv })
  expect(b2.ok && b2.files[0]!.file).toBe(arquivos[1])
  web.forget('plugin:a@m')
  expect(existsSync(arquivos[0]!)).toBe(false)
  expect(existsSync(arquivos[1]!) && existsSync(arquivos[2]!)).toBe(true)
})
