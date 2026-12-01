// The core delete, which checks after fs.rmSync.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { apagar } from '../src/node/controlador/apagar.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-apagar-'))
/** The Node 24.3 rmSync on Windows with an accent in the path: returns without error and without deleting anything. */
const rmThatKeepsFiles = () => undefined

function makeTree(root: string) {
  mkdirSync(join(root, 'sub', 'fundo'), { recursive: true })
  writeFileSync(join(root, 'a.txt'), 'um')
  writeFileSync(join(root, 'sub', 'b.txt'), 'dois')
  writeFileSync(join(root, 'sub', 'fundo', 'ç.txt'), 'três')
}

describe('apagar', () => {
  it('deletes the whole folder in a path with an accent and a space', () => {
    const p = join(tmp(), 'João Sá', 'pasta com espaço')
    makeTree(p)
    apagar(p)
    expect(existsSync(p)).toBe(false)
  })

  it('with an rmSync that does not delete, deletes item by item, read-only files included', () => {
    const p = join(tmp(), 'João Sá')
    makeTree(p)
    chmodSync(join(p, 'sub', 'b.txt'), 0o444)
    apagar(p, { rm: rmThatKeepsFiles })
    expect(existsSync(p)).toBe(false)
  })

  it('with an rmSync that does not delete, deletes a single file', () => {
    const base = tmp()
    writeFileSync(join(base, 'arquivo.json'), '{}')
    apagar(join(base, 'arquivo.json'), { rm: rmThatKeepsFiles })
    expect(existsSync(join(base, 'arquivo.json'))).toBe(false)
    expect(existsSync(base)).toBe(true)
  })

  it('a path that does not exist is not an error', () => {
    const base = tmp()
    expect(() => apagar(join(base, 'nao-existe'))).not.toThrow()
    expect(() => apagar(join(base, 'nao-existe'), { rm: rmThatKeepsFiles })).not.toThrow()
  })

  it('a link pointing outside is removed as a link: what is on the other side stays', () => {
    const base = tmp()
    const outside = join(base, 'fora')
    mkdirSync(outside)
    writeFileSync(join(outside, 'importante.txt'), 'fica')
    const p = join(base, 'João')
    makeTree(p)
    try {
      // Junction on Windows (does not need administrator); symbolic link on the other systems.
      symlinkSync(outside, join(p, 'sub', 'atalho'), process.platform === 'win32' ? 'junction' : undefined)
    } catch {
      return // file system without shortcuts
    }
    apagar(p, { rm: rmThatKeepsFiles })
    expect(existsSync(p)).toBe(false)
    expect(readFileSync(join(outside, 'importante.txt'), 'utf8')).toBe('fica')
  })
})
