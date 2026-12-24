// The "O que foi lido" block and the seal tip (full-catalog-scan R11 and R13).
import { describe, expect, it } from 'vitest'
import { readingText, readingTip, readReading } from '../src/security-reading.ts'

const base = { read: 12, large: 0, overLimit: 0, binaries: 0, otherSource: 0, source: 'repo' }

describe('security.reading', () => {
  it('a full reading: the count, nothing left out, no tip', () => {
    const r = { ...base, coverage: 'full' }
    expect(readingText(r, 'pt')).toMatchObject({ title: 'O que foi lido', coverage: expect.stringContaining('Leitura completa: 12 arquivos'), leftOut: [] })
    expect(readingText(r, 'en')!.source).toBe('The install uses the files in this repository.')
    expect(readingTip(r, 'pt')).toBe('')
  })

  it('a partial reading: one line per counter above zero, singular and plural', () => {
    const r = { ...base, read: 1500, large: 1, overLimit: 1200, binaries: 2, source: 'outside', coverage: 'partial' }
    expect(readingText(r, 'pt')!.coverage).toBe('Leitura parcial: 1.500 arquivos.')
    expect(readingText(r, 'pt')!.leftOut).toEqual(['1 arquivo com mais de 300 KB', '1.200 arquivos além do limite de 1.500 por repositório', '2 programas já compilados'])
    expect(readingText(r, 'en')!.leftOut).toEqual(['1 file over 300 KB', '1,200 files past the limit of 1,500 per repository', '2 compiled programs'])
    expect(readingText(r, 'pt')!.source).toContain('publicado em outro lugar')
    expect([readingTip(r, 'pt'), readingTip(r, 'en')]).toEqual(['Leitura parcial.', 'Partial reading.'])
  })

  it('nothing read: the reason when there is one', () => {
    const none = { ...base, read: 0, coverage: 'none' }
    expect(readingText({ ...none, reason: 'size' }, 'pt')!.coverage).toContain('grande demais')
    expect(readingText({ ...none, reason: 'clone' }, 'en')!.coverage).toContain('could not be downloaded')
    expect(readingText(none, 'pt')!.coverage).toBe('O código não foi lido.')
    expect(readingTip(none, 'pt')).toBe('Código não lido.')
  })

  it('without the field or with an unknown coverage there is no block, and a bad counter is not shown', () => {
    for (const v of [undefined, null, 'x', {}, { coverage: 'x' }]) {
      expect(readingText(v, 'pt')).toBeNull()
      expect(readingTip(v, 'pt')).toBe('')
    }
    expect(readReading({ coverage: 'partial', read: '9', large: -1, binaries: 1.5, source: '<b>' })).toEqual({ read: 0, large: 0, overLimit: 0, binaries: 0, otherSource: 0, coverage: 'partial', source: null, reason: null })
  })

  it('never says seguro, segura, safe or secure', () => {
    for (const coverage of ['full', 'partial', 'none']) for (const lang of ['pt', 'en'] as const) for (const source of ['repo', 'outside'])
      expect(JSON.stringify(readingText({ ...base, large: 1, binaries: 1, overLimit: 1, otherSource: 1, coverage, source }, lang))).not.toMatch(/segur[oa]|\bsafe|\bsecure/i)
  })
})
