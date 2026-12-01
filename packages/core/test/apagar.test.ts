// The core delete, which checks after fs.rmSync.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { apagar } from '../src/node/controlador/apagar.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-apagar-'))
/** The Node 24.3 rmSync on Windows with an accent in the path: returns without error and without deleting anything. */
const rmQueNaoApaga = () => undefined

function arvore(raiz: string) {
  mkdirSync(join(raiz, 'sub', 'fundo'), { recursive: true })
  writeFileSync(join(raiz, 'a.txt'), 'um')
  writeFileSync(join(raiz, 'sub', 'b.txt'), 'dois')
  writeFileSync(join(raiz, 'sub', 'fundo', 'ç.txt'), 'três')
}

describe('apagar', () => {
  it('apaga a pasta inteira num caminho com acento e espaço', () => {
    const p = join(tmp(), 'João Sá', 'pasta com espaço')
    arvore(p)
    apagar(p)
    expect(existsSync(p)).toBe(false)
  })

  it('com o rmSync que não apaga, apaga item por item, arquivo somente leitura inclusive', () => {
    const p = join(tmp(), 'João Sá')
    arvore(p)
    chmodSync(join(p, 'sub', 'b.txt'), 0o444)
    apagar(p, { rm: rmQueNaoApaga })
    expect(existsSync(p)).toBe(false)
  })

  it('com o rmSync que não apaga, apaga um arquivo só', () => {
    const base = tmp()
    writeFileSync(join(base, 'arquivo.json'), '{}')
    apagar(join(base, 'arquivo.json'), { rm: rmQueNaoApaga })
    expect(existsSync(join(base, 'arquivo.json'))).toBe(false)
    expect(existsSync(base)).toBe(true)
  })

  it('caminho que não existe não é erro', () => {
    const base = tmp()
    expect(() => apagar(join(base, 'nao-existe'))).not.toThrow()
    expect(() => apagar(join(base, 'nao-existe'), { rm: rmQueNaoApaga })).not.toThrow()
  })

  it('atalho para fora sai como atalho: o que está do outro lado fica', () => {
    const base = tmp()
    const fora = join(base, 'fora')
    mkdirSync(fora)
    writeFileSync(join(fora, 'importante.txt'), 'fica')
    const p = join(base, 'João')
    arvore(p)
    try {
      // Junction on Windows (does not need administrator); symbolic link on the other systems.
      symlinkSync(fora, join(p, 'sub', 'atalho'), process.platform === 'win32' ? 'junction' : undefined)
    } catch {
      return // file system without shortcuts
    }
    apagar(p, { rm: rmQueNaoApaga })
    expect(existsSync(p)).toBe(false)
    expect(readFileSync(join(fora, 'importante.txt'), 'utf8')).toBe('fica')
  })
})
