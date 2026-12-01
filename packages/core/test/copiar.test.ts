// The core folder copy, which does not use Node's fs.cpSync.
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { copiarPasta } from '../src/node/controlador/copiar.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-copiar-'))

describe('copiarPasta', () => {
  // On Windows, with Node 22.18 or 24.3, fs.cpSync crashes the process on this path: with it, this test does not even finish.
  it('copia a pasta inteira num caminho com acento e espaço', () => {
    const base = join(tmp(), 'João Sá')
    const de = join(base, 'origem')
    mkdirSync(join(de, 'sub', 'fundo'), { recursive: true })
    writeFileSync(join(de, 'a.txt'), 'um')
    writeFileSync(join(de, 'sub', 'b.txt'), 'dois')
    writeFileSync(join(de, 'sub', 'fundo', 'ç.txt'), 'três')
    const para = join(base, 'destino com espaço')
    copiarPasta(de, para)
    expect(readFileSync(join(para, 'a.txt'), 'utf8')).toBe('um')
    expect(readFileSync(join(para, 'sub', 'b.txt'), 'utf8')).toBe('dois')
    expect(readFileSync(join(para, 'sub', 'fundo', 'ç.txt'), 'utf8')).toBe('três')
    // The source stays as it was.
    expect(readFileSync(join(de, 'sub', 'fundo', 'ç.txt'), 'utf8')).toBe('três')
  })

  it('copia um arquivo só, criando a pasta do destino', () => {
    const base = tmp()
    writeFileSync(join(base, 'LICENSE'), 'MIT')
    copiarPasta(join(base, 'LICENSE'), join(base, 'nova', 'pasta', 'LICENSE'))
    expect(readFileSync(join(base, 'nova', 'pasta', 'LICENSE'), 'utf8')).toBe('MIT')
  })

  it('pasta de destino que já existe recebe o conteúdo por cima e guarda o que só ela tinha', () => {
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

  it('atalho para pasta vai como atalho, sem copiar o que está do outro lado', () => {
    const base = tmp()
    const alvo = join(base, 'alvo')
    mkdirSync(alvo)
    writeFileSync(join(alvo, 'dentro.txt'), 'x')
    const de = join(base, 'de')
    mkdirSync(de)
    try {
      // Junction on Windows (does not need administrator); symbolic link on the other systems.
      symlinkSync(alvo, join(de, 'atalho'), process.platform === 'win32' ? 'junction' : undefined)
    } catch {
      return // file system without shortcuts
    }
    copiarPasta(de, join(base, 'para'))
    const copia = join(base, 'para', 'atalho')
    expect(lstatSync(copia).isSymbolicLink()).toBe(true)
    expect(readlinkSync(copia).replace(/[\\/]+$/, '')).toBe(readlinkSync(join(de, 'atalho')).replace(/[\\/]+$/, ''))
    expect(existsSync(join(copia, 'dentro.txt'))).toBe(true)
  })

  it('atalho com alvo relativo continua apontando para o mesmo lugar dentro da cópia', () => {
    const base = tmp()
    const de = join(base, 'de')
    mkdirSync(join(de, 'alvo'), { recursive: true })
    writeFileSync(join(de, 'alvo', 'dentro.txt'), 'x')
    try {
      symlinkSync('alvo', join(de, 'atalho'), 'dir')
    } catch {
      return // Windows without folder shortcut permission: the junction of the previous test covers it
    }
    copiarPasta(de, join(base, 'para'))
    const copia = join(base, 'para', 'atalho')
    expect(lstatSync(copia).isSymbolicLink()).toBe(true)
    // On the other side of the shortcut is the copied folder, not the source one.
    writeFileSync(join(base, 'para', 'alvo', 'so-na-copia.txt'), 'y')
    expect(existsSync(join(copia, 'so-na-copia.txt'))).toBe(true)
  })

  it('com fsync, arquivo somente leitura é copiado e continua somente leitura', () => {
    const base = tmp()
    const de = join(base, 'de')
    mkdirSync(join(de, 'sub'), { recursive: true })
    writeFileSync(join(de, 'sub', 'travado.txt'), 'x')
    chmodSync(join(de, 'sub', 'travado.txt'), 0o444)
    // On Windows fsync needs a write descriptor: without removing read-only first, it gives EPERM.
    copiarPasta(de, join(base, 'para'), { fsync: true })
    const copia = join(base, 'para', 'sub', 'travado.txt')
    expect(readFileSync(copia, 'utf8')).toBe('x')
    expect(statSync(copia).mode & 0o200).toBe(0)
    for (const f of [copia, join(de, 'sub', 'travado.txt')]) chmodSync(f, 0o644)
  })

  it('origem que não existe dá erro e não cria o destino', () => {
    const base = tmp()
    expect(() => copiarPasta(join(base, 'nao-existe'), join(base, 'para'))).toThrow(/ENOENT/)
    expect(existsSync(join(base, 'para'))).toBe(false)
  })
})
