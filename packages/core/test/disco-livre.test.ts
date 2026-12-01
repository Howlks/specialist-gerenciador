// My PC free disk: measures the disk of the requested folder (the base folder), even before it exists.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { discoLivreGB } from '../src/node/hardware.ts'

const GB = 2 ** 30

describe('discoLivreGB', () => {
  it('mede a pasta pedida, não a do usuário', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'sa-disco-'))
    const medidas: string[] = []
    const livre = discoLivreGB(pasta, (p) => (medidas.push(p), { bavail: 300, bsize: GB }))
    expect(livre).toBe(300)
    expect(medidas).toEqual([resolve(pasta)])
  })

  it('pasta que ainda não existe: mede a primeira acima dela que existe', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'sa-disco-'))
    const medidas: string[] = []
    const livre = discoLivreGB(join(pasta, 'ainda', 'nao', 'existe'), (p) => (medidas.push(p), { bavail: BigInt(5 * 4096), bsize: BigInt(GB / 4096) }))
    expect(livre).toBe(5)
    expect(medidas).toEqual([resolve(pasta)])
  })

  it('sem conseguir ler o disco: null', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'sa-disco-'))
    expect(
      discoLivreGB(pasta, () => {
        throw new Error('EPERM')
      }),
    ).toBeNull()
    // With the real disk, it gives a number.
    expect(discoLivreGB(pasta)).toBeTypeOf('number')
  })
})
