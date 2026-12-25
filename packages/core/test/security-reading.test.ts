// The "O que foi lido" block and the seal tip (full-catalog-scan R11 and R13).
import { describe, expect, it } from 'vitest'
import { neverChecked, readingText as text, readingTip as tip, readReading, readState } from '../src/security-reading.ts'

const base = { read: 12, large: 0, overLimit: 0, binaries: 0, otherSource: 0, links: 0, submodules: 0, lfs: 0, source: 'repo' }

type Lang = 'pt' | 'en'
const readingText = (reading: unknown, lang: Lang) => text({ reading }, lang)
const readingTip = (reading: unknown, lang: Lang) => tip({ reading }, lang)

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

  it('a link, a submodule and a Git LFS file that were not read have their own line; a reading from before them has none', () => {
    const r = { ...base, links: 1, submodules: 2, lfs: 1, coverage: 'partial' }
    expect(readingText(r, 'pt')!.leftOut).toEqual(['1 link que a análise não conseguiu seguir', '2 repositórios de outros projetos dentro deste (submódulos)', '1 arquivo guardado fora do repositório (Git LFS)'])
    expect(readingText(r, 'en')!.leftOut).toEqual(['1 link the analysis could not follow', '2 repositories of other projects inside this one (submodules)', '1 file stored outside the repository (Git LFS)'])
    expect(readingText({ read: 3, large: 1, coverage: 'partial' }, 'en')!.leftOut).toEqual(['1 file over 300 KB'])
  })

  it('nothing read: the reason when there is one', () => {
    const none = { ...base, read: 0, coverage: 'none' }
    expect(readingText({ ...none, reason: 'size' }, 'pt')!.coverage).toContain('grande demais')
    expect(readingText({ ...none, reason: 'clone' }, 'en')!.coverage).toContain('could not be downloaded')
    expect(readingText(none, 'pt')!.coverage).toBe('O código não foi lido.')
    expect(readingTip(none, 'pt')).toBe('O código não foi lido.')
  })

  it('nothing read this time, with an earlier reading: says whose the warnings are', () => {
    const security = { reading: { ...base, read: 0, coverage: 'none', reason: 'size' }, commit: '19472b6abfe79a308849ae102cc9cfa4d8c25eb5', files: 1431, checkedAt: '2026-12-09' }
    expect(readState(security)).toMatchObject({ codeRead: false, earlier: { files: 1431, date: '2026-12-09' } })
    expect(text(security, 'pt')!.coverage).toBe('O código não foi lido na última análise: o repositório é grande demais para a análise. O resultado mostrado vem de uma leitura anterior, do commit 19472b6 (1.431 arquivos).')
    expect(text(security, 'en')!.coverage).toBe('The code was not read in the latest analysis: the repository is too large for the analysis. The result shown comes from an earlier reading, of commit 19472b6 (1,431 files).')
    expect(tip(security, 'en')).toBe('The code was not read in the latest analysis.')
    expect(readState({ ...security, commit: undefined }).earlier).toBeNull()
  })

  it('without the field, the content check says whether the code was read', () => {
    const checks = (ok: boolean | null) => ({ checks: [{ id: 'conteudo', ok }] })
    expect([readState(checks(false)).codeRead, readState(checks(null)).codeRead]).toEqual([true, false])
    expect([tip(checks(true), 'pt'), tip(checks(null), 'pt')]).toEqual(['', 'O código não foi lido.'])
  })

  it('the block ends with what no analysis checks', () => {
    for (const lang of ['pt', 'en'] as const) expect(readingText({ ...base, coverage: 'full' }, lang)!.never).toEqual(neverChecked(lang))
  })

  it('without the field or with an unknown coverage there is no block, and a bad counter is not shown', () => {
    for (const v of [undefined, null, 'x', {}, { coverage: 'x' }]) {
      expect(readingText(v, 'pt')).toBeNull()
    }
    expect(readReading({ coverage: 'partial', read: '9', large: -1, binaries: 1.5, source: '<b>' })).toEqual({ read: 0, large: 0, overLimit: 0, binaries: 0, otherSource: 0, links: 0, submodules: 0, lfs: 0, coverage: 'partial', source: null, reason: null })
  })

  it('never says seguro, segura, safe or secure', () => {
    for (const coverage of ['full', 'partial', 'none']) for (const lang of ['pt', 'en'] as const) for (const source of ['repo', 'outside'])
      expect(JSON.stringify(readingText({ ...base, large: 1, binaries: 1, overLimit: 1, otherSource: 1, links: 1, submodules: 1, lfs: 1, coverage, source }, lang))).not.toMatch(/segur[oa]|\bsafe|\bsecure/i)
  })
})
