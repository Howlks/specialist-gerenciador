// The SAP- code of a shared profile (core/shared-profiles.md R1 to R5): the same reader on the site, the manager and
// the terminal. No list-of-items reader (decodeCode, isSetupCode, readLink) takes a SAP- for a list.
import { describe, expect, it } from 'vitest'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { indexCatalog } from '../src/catalog.ts'
import { decodeCode, decodeProfile, encodeProfile, encodeSetup, isSetupCode, PROFILE_CODE_MAX, sharedProfileProblem, type SharedProfile } from '../src/codes.ts'
import { readLink } from '../src/link.ts'
import { loadCatalog } from '../src/node/catalog.ts'

const { catalog } = loadCatalog({ path: join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), cachePath: null })
const index = indexCatalog(catalog)

const base: SharedProfile = {
  versao: 1,
  id: 'video',
  nome: 'Vídeo com legendas',
  nota: 'Para editar vídeos com Remotion e pôr legendas.',
  palavras: ['video', 'legenda'],
  categorias: ['video'],
  ligados: ['remotion-skills', 'claude-motion'],
  guardados: ['emil'],
}

const b64 = (text: string) => Buffer.from(text).toString('base64url')
/** A code with any JSON body, to reach each check. */
const raw = (body: unknown) => 'SAP-' + b64(JSON.stringify(body))
const shapeOf = (changes: Record<string, unknown>) => decodeProfile(raw({ ...base, ...changes }))

describe('SAP- code', () => {
  it('round trip: the same profile, and the same profile always gives the same code (R1, R2)', () => {
    const code = encodeProfile(base)
    expect(code).toMatch(/^SAP-[A-Za-z0-9_-]+$/)
    expect(code).not.toContain('=')
    expect(decodeProfile(code)).toEqual(base)
    // Keys in another order give the same code: the encoder writes them in order.
    const shuffled = { guardados: base.guardados, ligados: base.ligados, categorias: base.categorias, palavras: base.palavras, nota: base.nota, nome: base.nome, id: base.id, versao: 1 } as SharedProfile
    expect(encodeProfile(shuffled)).toBe(code)
    expect(JSON.parse(Buffer.from(code.slice(4), 'base64url').toString('utf8'))).toEqual(base)
    expect(Buffer.from(code.slice(4), 'base64url').toString('utf8')).toBe(JSON.stringify(base))
    // The prefix is read in any case.
    expect(decodeProfile('sap-' + code.slice(4))).toEqual(base)
    expect(decodeProfile(`  ${code}\n`)).toEqual(base)
  })

  it('one case per shape reason (R3)', () => {
    const shape = { error: 'shape' }
    expect(decodeProfile('SAP-' + 'A'.repeat(PROFILE_CODE_MAX))).toEqual(shape)
    expect(decodeProfile('SAPX-' + b64('{}'))).toEqual(shape)
    expect(decodeProfile('SAP-%%%')).toEqual(shape)
    expect(decodeProfile('SAP-' + b64('{not json'))).toEqual(shape)
    expect(decodeProfile('SAP-' + Buffer.from([0x7b, 0xff, 0x7d]).toString('base64url'))).toEqual(shape)
    expect(decodeProfile(raw([1, 2]))).toEqual(shape)
    expect(shapeOf({ versao: undefined })).toEqual(shape)
    expect(shapeOf({ versao: '1' })).toEqual(shape)
    expect(shapeOf({ versao: 1.5 })).toEqual(shape)
    expect(shapeOf({ versao: 0 })).toEqual(shape)
    expect(shapeOf({ id: 'Video' })).toEqual(shape)
    expect(shapeOf({ id: '-video' })).toEqual(shape)
    expect(shapeOf({ id: 'a'.repeat(33) })).toEqual(shape)
    expect(shapeOf({ nome: '' })).toEqual(shape)
    expect(shapeOf({ nome: 'x'.repeat(41) })).toEqual(shape)
    expect(shapeOf({ nota: '' })).toEqual(shape)
    expect(shapeOf({ nota: 'x'.repeat(281) })).toEqual(shape)
    expect(shapeOf({ palavras: Array.from({ length: 61 }, (_, i) => `p${i}`) })).toEqual(shape)
    expect(shapeOf({ palavras: ['duas palavras'] })).toEqual(shape)
    expect(shapeOf({ palavras: ['x'.repeat(25)] })).toEqual(shape)
    expect(shapeOf({ palavras: [''] })).toEqual(shape)
    // No escape sequence, C1 code or bidi override reaches the terminal through a word or a category.
    expect(shapeOf({ palavras: ['a\u001b[2J'] })).toEqual(shape)
    expect(shapeOf({ palavras: ['a\u009b2J'] })).toEqual(shape)
    expect(shapeOf({ palavras: ['abc\u202Etxt'] })).toEqual(shape)
    expect(shapeOf({ categorias: ['a\u200Bb'] })).toEqual(shape)
    expect(shapeOf({ categorias: Array.from({ length: 21 }, (_, i) => `c${i}`) })).toEqual(shape)
    expect(shapeOf({ categorias: [3] })).toEqual(shape)
    expect(shapeOf({ ligados: [], guardados: [] })).toEqual(shape)
    expect(shapeOf({ ligados: Array.from({ length: 101 }, (_, i) => `item-${i}`), guardados: [] })).toEqual(shape)
    expect(shapeOf({ ligados: ['emil', 'emil'], guardados: [] })).toEqual(shape)
    expect(shapeOf({ ligados: ['emil'], guardados: ['emil'] })).toEqual(shape)
    expect(shapeOf({ ligados: ['Emil'] })).toEqual(shape)
    expect(shapeOf({ guardados: 'emil' })).toEqual(shape)
    // At the limits it is read.
    expect(shapeOf({ id: 'a'.repeat(32), nome: 'x'.repeat(40), nota: 'á'.repeat(280), ligados: Array.from({ length: 99 }, (_, i) => `item-${i}`) })).not.toHaveProperty('error')
    expect(sharedProfileProblem({ ...base, nome: 'x'.repeat(41) })).toBe('nome')
    expect(sharedProfileProblem(base)).toBeNull()
  })

  it('a control character becomes a space and a format character goes away in nome and nota (R3)', () => {
    const read = shapeOf({ nome: 'Vídeo\u0007bom', nota: 'linha 1\nlinha 2\u001b[31m' }) as SharedProfile
    expect(read.nome).toBe('Vídeo bom')
    expect(read.nota).toBe('linha 1 linha 2 [31m')
    expect(shapeOf({ nome: '\u0000\u0001' })).toEqual({ error: 'shape' })
    const bidi = shapeOf({ nome: 'abc\u202Etxt.exe', nota: 'C1\u009b2J e\u2028linha\u200B' }) as SharedProfile
    expect(bidi.nome).toBe('abctxt.exe')
    expect(bidi.nota).toBe('C1 2J e linha')
    expect(shapeOf({ nome: '\u202E\u200B' })).toEqual({ error: 'shape' })
  })

  it('versao 2 gives version without reading the rest; an unknown field is dropped (R5)', () => {
    expect(decodeProfile(raw({ versao: 2 }))).toEqual({ error: 'version' })
    expect(decodeProfile(raw({ ...base, versao: 7, nome: '' }))).toEqual({ error: 'version' })
    const read = decodeProfile(raw({ ...base, ferramentas: ['x'], extra: 1 }))
    expect(read).toEqual(base)
    expect(encodeProfile(read as SharedProfile)).toBe(encodeProfile(base))
  })

  it('SA-, PLUG- and PAC- stay list codes; a SAP- is no list for any of their readers (R4)', () => {
    const code = encodeProfile(base)
    expect(isSetupCode(code)).toBe(false)
    expect(decodeCode(code)).toEqual([])
    expect(readLink(`specialist-agent://install?ids=${code}`, index)).toBeNull()
    const list = encodeSetup(['emil'])
    expect(decodeProfile(list)).toEqual({ error: 'shape' })
    expect(decodeProfile('PLUG-' + list.slice(3))).toEqual({ error: 'shape' })
    expect(decodeProfile('PAC-' + list.slice(3))).toEqual({ error: 'shape' })
    expect(decodeProfile(list.slice(3))).toEqual({ error: 'shape' })
    expect(decodeProfile(undefined)).toEqual({ error: 'shape' })
  })
})
