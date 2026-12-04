// The manager window's URL parameters (planned/english-names.md, P3): the exact table of 3.2.0 names, that the window reads
// both names, that the writers still write the 3.2.0 ones, and that no other source file names them.
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LEGACY_WINDOW_PARAMETERS, WINDOW_PARAMETERS, readWindowParameter, windowParameter } from '../src/window-parameters.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

describe('the window parameters and their 3.2.0 names', () => {
  // The full list, written out: removing or changing an old name has to change this test too.
  const OLD = { install: 'instalar', code: 'codigo', remove: 'remover', disable: 'desligar', rollback: 'voltar', from: 'de' }

  it('the table holds exactly the 3.2.0 names, one for each English parameter', () => {
    expect(LEGACY_WINDOW_PARAMETERS).toEqual(OLD)
    expect([...WINDOW_PARAMETERS].sort()).toEqual(Object.keys(OLD).sort())
  })

  it('the window reads the English name first, else the 3.2.0 one; an empty value counts as absent', () => {
    for (const [en, pt] of Object.entries(OLD) as [keyof typeof OLD, string][]) {
      expect(readWindowParameter(new URLSearchParams(`${en}=a,b`), en)).toBe('a,b')
      expect(readWindowParameter(new URLSearchParams(`${pt}=a,b`), en)).toBe('a,b')
      expect(readWindowParameter(new URLSearchParams(`${en}=new&${pt}=old`), en)).toBe('new')
      expect(readWindowParameter(new URLSearchParams(`${en}=&${pt}=old`), en)).toBe('old')
      expect(readWindowParameter(new URLSearchParams(`${en}=`), en)).toBeNull()
      expect(readWindowParameter(new URLSearchParams('other=x'), en)).toBeNull()
    }
  })

  it('the writers write the 3.2.0 names until the owner cutover (a 3.2.0 window knows only them)', () => {
    for (const [en, pt] of Object.entries(OLD) as [keyof typeof OLD, string][]) expect(windowParameter(en)).toBe(pt)
  })

  it('no other source file, script or user doc names an old parameter: only packages/core/src/window-parameters.ts', () => {
    const SCANNED = /^(apps|packages)\/[^/]+\/(src|public|scripts)\/|^scripts\/|^\.github\/|^plugins\/|^\.claude-plugin\/|^(?:(?:apps|packages)\/[^/]+\/)?README\.md$|^docs\/APP\.md$/
    const OLD_PARAMETER = /[?&](?:instalar|codigo|remover|desligar|voltar|de)=|\.get\(\s*['"](?:instalar|codigo|remover|desligar|voltar|de)['"]\s*\)/
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && SCANNED.test(f) && f !== 'packages/core/src/window-parameters.ts' && /\.(tsx?|mjs|js|json|ya?ml|md|ps1|sh|html)$/.test(f) && existsSync(join(ROOT, f)))
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((f) => OLD_PARAMETER.test(readFileSync(join(ROOT, f), 'utf8')))).toEqual([])
  })
})
