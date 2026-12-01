// My PC free disk: measures the disk of the requested folder (the base folder), even before it exists.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { freeDiskGB } from '../src/node/hardware.ts'

const GB = 2 ** 30

describe('freeDiskGB', () => {
  it('measures the requested folder, not the home folder', () => {
    const folder = mkdtempSync(join(tmpdir(), 'sa-disco-'))
    const measured: string[] = []
    const free = freeDiskGB(folder, (p) => (measured.push(p), { bavail: 300, bsize: GB }))
    expect(free).toBe(300)
    expect(measured).toEqual([resolve(folder)])
  })

  it('a folder that does not exist yet: measures the first existing one above it', () => {
    const folder = mkdtempSync(join(tmpdir(), 'sa-disco-'))
    const measured: string[] = []
    const free = freeDiskGB(join(folder, 'ainda', 'nao', 'existe'), (p) => (measured.push(p), { bavail: BigInt(5 * 4096), bsize: BigInt(GB / 4096) }))
    expect(free).toBe(5)
    expect(measured).toEqual([resolve(folder)])
  })

  it('when the disk cannot be read: null', () => {
    const folder = mkdtempSync(join(tmpdir(), 'sa-disco-'))
    expect(
      freeDiskGB(folder, () => {
        throw new Error('EPERM')
      }),
    ).toBeNull()
    // With the real disk, it gives a number.
    expect(freeDiskGB(folder)).toBeTypeOf('number')
  })
})
