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
  version: 1,
  id: 'video',
  name: 'Vídeo com legendas',
  note: 'Para editar vídeos com Remotion e pôr legendas.',
  keywords: ['video', 'legenda'],
  categories: ['video'],
  enabled: ['remotion-skills', 'claude-motion'],
  stashed: ['emil'],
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
    const shuffled = { stashed: base.stashed, enabled: base.enabled, categories: base.categories, keywords: base.keywords, note: base.note, name: base.name, id: base.id, version: 1 } as SharedProfile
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
    expect(shapeOf({ version: undefined })).toEqual(shape)
    expect(shapeOf({ version: '1' })).toEqual(shape)
    expect(shapeOf({ version: 1.5 })).toEqual(shape)
    expect(shapeOf({ version: 0 })).toEqual(shape)
    expect(shapeOf({ id: 'Video' })).toEqual(shape)
    expect(shapeOf({ id: '-video' })).toEqual(shape)
    expect(shapeOf({ id: 'a'.repeat(33) })).toEqual(shape)
    expect(shapeOf({ name: '' })).toEqual(shape)
    expect(shapeOf({ name: 'x'.repeat(41) })).toEqual(shape)
    expect(shapeOf({ note: '' })).toEqual(shape)
    expect(shapeOf({ note: 'x'.repeat(281) })).toEqual(shape)
    expect(shapeOf({ keywords: Array.from({ length: 61 }, (_, i) => `p${i}`) })).toEqual(shape)
    expect(shapeOf({ keywords: ['duas keywords'] })).toEqual(shape)
    expect(shapeOf({ keywords: ['x'.repeat(25)] })).toEqual(shape)
    expect(shapeOf({ keywords: [''] })).toEqual(shape)
    // No escape sequence, C1 code or bidi override reaches the terminal through a word or a category.
    expect(shapeOf({ keywords: ['a\u001b[2J'] })).toEqual(shape)
    expect(shapeOf({ keywords: ['a\u009b2J'] })).toEqual(shape)
    expect(shapeOf({ keywords: ['abc\u202Etxt'] })).toEqual(shape)
    expect(shapeOf({ categories: ['a\u200Bb'] })).toEqual(shape)
    expect(shapeOf({ categories: Array.from({ length: 21 }, (_, i) => `c${i}`) })).toEqual(shape)
    expect(shapeOf({ categories: [3] })).toEqual(shape)
    expect(shapeOf({ enabled: [], stashed: [] })).toEqual(shape)
    expect(shapeOf({ enabled: Array.from({ length: 101 }, (_, i) => `item-${i}`), stashed: [] })).toEqual(shape)
    expect(shapeOf({ enabled: ['emil', 'emil'], stashed: [] })).toEqual(shape)
    expect(shapeOf({ enabled: ['emil'], stashed: ['emil'] })).toEqual(shape)
    expect(shapeOf({ enabled: ['Emil'] })).toEqual(shape)
    expect(shapeOf({ stashed: 'emil' })).toEqual(shape)
    // At the limits it is read.
    expect(shapeOf({ id: 'a'.repeat(32), name: 'x'.repeat(40), note: 'á'.repeat(280), enabled: Array.from({ length: 99 }, (_, i) => `item-${i}`) })).not.toHaveProperty('error')
    expect(sharedProfileProblem({ ...base, name: 'x'.repeat(41) })).toBe('name')
    expect(sharedProfileProblem(base)).toBeNull()
  })

  it('a control character becomes a space and a format character goes away in name and note (R3)', () => {
    const read = shapeOf({ name: 'Vídeo\u0007bom', note: 'linha 1\nlinha 2\u001b[31m' }) as SharedProfile
    expect(read.name).toBe('Vídeo bom')
    expect(read.note).toBe('linha 1 linha 2 [31m')
    expect(shapeOf({ name: '\u0000\u0001' })).toEqual({ error: 'shape' })
    const bidi = shapeOf({ name: 'abc\u202Etxt.exe', note: 'C1\u009b2J e\u2028linha\u200B' }) as SharedProfile
    expect(bidi.name).toBe('abctxt.exe')
    expect(bidi.note).toBe('C1 2J e linha')
    expect(shapeOf({ name: '\u202E\u200B' })).toEqual({ error: 'shape' })
  })

  it('version 2 gives version without reading the rest; an unknown field is dropped (R5)', () => {
    expect(decodeProfile(raw({ version: 2 }))).toEqual({ error: 'version' })
    expect(decodeProfile(raw({ ...base, version: 7, name: '' }))).toEqual({ error: 'version' })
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
