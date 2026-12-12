import { describe, expect, it } from 'vitest'
import { llmsTxt } from '@/features/files/public-files'
import { PACKS } from '@/lib/catalog'

const marca = { nome: 'Specialist Agent', slogan: 'Slogan em português.', sloganEn: 'English slogan.', url: 'https://example.org/' }

describe('llms.txt (site/seo.md R19)', () => {
  it('starts with the brand as the title and the English slogan as the summary', () => {
    const lines = llmsTxt(marca, []).split('\n')
    expect(lines[0]).toBe('# Specialist Agent')
    expect(lines[2]).toBe('> English slogan.')
  })

  it('falls back to the Portuguese slogan and leaves the summary out with none', () => {
    expect(llmsTxt({ ...marca, sloganEn: '' }, [])).toContain('> Slogan em português.')
    expect(llmsTxt({ ...marca, slogan: '', sloganEn: '' }, [])).not.toMatch(/^> /m)
  })

  it('absolute links with marca.url, without its trailing slash; root-relative without it', () => {
    const withUrl = llmsTxt(marca, [])
    expect(withUrl).toContain('(https://example.org/explore)')
    expect(withUrl).toContain('(https://example.org/catalog.json)')
    expect(withUrl).not.toContain('example.org//')
    expect(llmsTxt({ ...marca, url: '' }, [])).toContain('(/explore)')
  })

  it('one line per pack, with the English name and goal, Portuguese fallback, on one line', () => {
    const text = llmsTxt(marca, [
      { id: 'a', name: 'Pack A', goal: 'Objetivo A', en: { name: 'Pack A en', goal: 'Goal A\nsecond line' } },
      { id: 'b', name: 'Pack B', goal: 'Objetivo B' },
      { id: 'c', name: 'Pack C' },
    ])
    expect(text).toContain('- [Pack A en](https://example.org/packs/a): Goal A second line')
    expect(text).toContain('- [Pack B](https://example.org/packs/b): Objetivo B')
    expect(text).toContain('- [Pack C](https://example.org/packs/c)\n')
  })

  it('lists every official pack of the catalog', () => {
    const text = llmsTxt(marca, PACKS)
    for (const p of PACKS) expect(text).toContain(`(https://example.org/packs/${p.id})`)
  })

  it('the fixed text makes no promise about rankings or results', () => {
    expect(llmsTxt(marca, [])).not.toMatch(/\b(guarantee|best|#1|number one|rank)/i)
  })
})
