// The core folder copy, which does not use Node's fs.cpSync.
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copiarPasta } from '../src/node/controlador/copiar.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-copiar-'))

describe('copiarPasta', () => {
  // On Windows, with Node 22.18 or 24.3, fs.cpSync crashes the process on this path: with it, this test does not even finish.
  it('copies the whole folder in a path with an accent and a space', () => {
    const base = join(tmp(), 'João Sá')
    const source = join(base, 'origem')
    mkdirSync(join(source, 'sub', 'fundo'), { recursive: true })
    writeFileSync(join(source, 'a.txt'), 'um')
    writeFileSync(join(source, 'sub', 'b.txt'), 'dois')
    writeFileSync(join(source, 'sub', 'fundo', 'ç.txt'), 'três')
    const dest = join(base, 'destino com espaço')
    copiarPasta(source, dest)
    expect(readFileSync(join(dest, 'a.txt'), 'utf8')).toBe('um')
    expect(readFileSync(join(dest, 'sub', 'b.txt'), 'utf8')).toBe('dois')
    expect(readFileSync(join(dest, 'sub', 'fundo', 'ç.txt'), 'utf8')).toBe('três')
    // The source stays as it was.
    expect(readFileSync(join(source, 'sub', 'fundo', 'ç.txt'), 'utf8')).toBe('três')
  })

  it('copies a single file, creating the destination folder', () => {
    const base = tmp()
    writeFileSync(join(base, 'LICENSE'), 'MIT')
    copiarPasta(join(base, 'LICENSE'), join(base, 'nova', 'pasta', 'LICENSE'))
    expect(readFileSync(join(base, 'nova', 'pasta', 'LICENSE'), 'utf8')).toBe('MIT')
  })

  it('an existing destination folder receives the content on top and keeps what only it had', () => {
    const base = tmp()
    mkdirSync(join(base, 'de'))
    mkdirSync(join(base, 'para'))
    writeFileSync(join(base, 'de', 'a.txt'), 'novo')
    writeFileSync(join(base, 'para', 'a.txt'), 'velho')
    writeFileSync(join(base, 'para', 'so-aqui.txt'), 'fica')
    copiarPasta(join(base, 'de'), join(base, 'para'))
    expect(readFileSync(join(base, 'para', 'a.txt'), 'utf8')).toBe('novo')
    expect(readFileSync(join(base, 'para', 'so-aqui.txt'), 'utf8')).toBe('fica')
  })

  it('a link to a folder goes as a link, without copying what is on the other side', () => {
    const base = tmp()
    const target = join(base, 'alvo')
    mkdirSync(target)
    writeFileSync(join(target, 'dentro.txt'), 'x')
    const source = join(base, 'de')
    mkdirSync(source)
    try {
      // Junction on Windows (does not need administrator); symbolic link on the other systems.
      symlinkSync(target, join(source, 'atalho'), process.platform === 'win32' ? 'junction' : undefined)
    } catch {
      return // file system without shortcuts
    }
    copiarPasta(source, join(base, 'para'))
    const copy = join(base, 'para', 'atalho')
    expect(lstatSync(copy).isSymbolicLink()).toBe(true)
    expect(readlinkSync(copy).replace(/[\\/]+$/, '')).toBe(readlinkSync(join(source, 'atalho')).replace(/[\\/]+$/, ''))
    expect(existsSync(join(copy, 'dentro.txt'))).toBe(true)
  })

  it('a link with a relative target keeps pointing to the same place inside the copy', () => {
    const base = tmp()
    const source = join(base, 'de')
    mkdirSync(join(source, 'alvo'), { recursive: true })
    writeFileSync(join(source, 'alvo', 'dentro.txt'), 'x')
    try {
      symlinkSync('alvo', join(source, 'atalho'), 'dir')
    } catch {
      return // Windows without folder shortcut permission: the junction of the previous test covers it
    }
    copiarPasta(source, join(base, 'para'))
    const copy = join(base, 'para', 'atalho')
    expect(lstatSync(copy).isSymbolicLink()).toBe(true)
    // On the other side of the shortcut is the copied folder, not the source one.
    writeFileSync(join(base, 'para', 'alvo', 'so-na-copia.txt'), 'y')
    expect(existsSync(join(copy, 'so-na-copia.txt'))).toBe(true)
  })

  it('with fsync, a read-only file is copied and stays read-only', () => {
    const base = tmp()
    const source = join(base, 'de')
    mkdirSync(join(source, 'sub'), { recursive: true })
    writeFileSync(join(source, 'sub', 'travado.txt'), 'x')
    chmodSync(join(source, 'sub', 'travado.txt'), 0o444)
    // On Windows fsync needs a write descriptor: without removing read-only first, it gives EPERM.
    copiarPasta(source, join(base, 'para'), { fsync: true })
    const copy = join(base, 'para', 'sub', 'travado.txt')
    expect(readFileSync(copy, 'utf8')).toBe('x')
    expect(statSync(copy).mode & 0o200).toBe(0)
    for (const f of [copy, join(source, 'sub', 'travado.txt')]) chmodSync(f, 0o644)
  })

  it('a source that does not exist is an error and does not create the destination', () => {
    const base = tmp()
    expect(() => copiarPasta(join(base, 'nao-existe'), join(base, 'para'))).toThrow(/ENOENT/)
    expect(existsSync(join(base, 'para'))).toBe(false)
  })
})
