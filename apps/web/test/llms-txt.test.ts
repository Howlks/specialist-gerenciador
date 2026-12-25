import { aiSentence } from '@specialist-agent/core/ais'
import { describe, expect, it } from 'vitest'
import { CONNECT_COMMAND } from '@/features/home/AskYourAi'
import { LLMS_CONNECT_COMMAND, llmsFullTxt, llmsTxt } from '@/features/files/public-files'
import { CATALOG, ITEMS, PACKS } from '@/lib/catalog'

const brand = { name: 'Specialist Agent', slogan: 'Slogan em português.', sloganEn: 'English slogan.', url: 'https://example.org/' }

describe('llms.txt (site/seo.md R19)', () => {
  it('starts with the brand as the title and the English slogan as the summary', () => {
    const lines = llmsTxt(brand, []).split('\n')
    expect(lines[0]).toBe('# Specialist Agent')
    expect(lines[2]).toBe('> English slogan.')
  })

  it('falls back to the Portuguese slogan and leaves the summary out with none', () => {
    expect(llmsTxt({ ...brand, sloganEn: '' }, [])).toContain('> Slogan em português.')
    expect(llmsTxt({ ...brand, slogan: '', sloganEn: '' }, [])).not.toMatch(/^> /m)
  })

  it('absolute links with brand.url, without its trailing slash; root-relative without it', () => {
    const withUrl = llmsTxt(brand, [])
    expect(withUrl).toContain('(https://example.org/explore)')
    expect(withUrl).toContain('(https://example.org/catalog.json)')
    expect(withUrl).not.toContain('example.org//')
    expect(llmsTxt({ ...brand, url: '' }, [])).toContain('(/explore)')
  })

  it('one line per pack, with the English name and goal, Portuguese fallback, on one line', () => {
    const text = llmsTxt(brand, [
      { id: 'a', name: 'Pack A', goal: 'Objetivo A', en: { name: 'Pack A en', goal: 'Goal A\nsecond line' } },
      { id: 'b', name: 'Pack B', goal: 'Objetivo B' },
      { id: 'c', name: 'Pack C' },
    ])
    expect(text).toContain('- [Pack A en](https://example.org/packs/a): Goal A second line')
    expect(text).toContain('- [Pack B](https://example.org/packs/b): Objetivo B')
    expect(text).toContain('- [Pack C](https://example.org/packs/c)\n')
  })

  it('lists every official pack of the catalog', () => {
    const text = llmsTxt(brand, PACKS)
    for (const p of PACKS) expect(text).toContain(`(https://example.org/packs/${p.id})`)
  })

  it('the fixed text makes no promise about rankings or results', () => {
    expect(llmsTxt(brand, [])).not.toMatch(/\b(guarantee|best|#1|number one|rank)/i)
  })
})

describe('llms.txt and llms-full.txt name the category and how to install (site/seo.md R19, R21)', () => {
  it('says what the product is, in English and in Portuguese, before the links', () => {
    const text = llmsTxt(brand, [])
    expect(text).toContain('Specialist Agent is a free, open source package manager for AI coding agents (' + aiSentence('en') + ').')
    expect(text).toContain('o Specialist Agent é um gerenciador de pacotes para agentes de IA, grátis e de código aberto.')
    expect(text.indexOf('package manager for AI coding agents')).toBeLessThan(text.indexOf('## Site'))
  })

  it('the Install section has the connector command of the home page; the manager commands only once it is published', () => {
    expect(LLMS_CONNECT_COMMAND).toBe(CONNECT_COMMAND)
    expect(llmsTxt(brand, [])).toContain(`\`${CONNECT_COMMAND}\``)
    expect(llmsTxt(brand, [])).toContain('`npx -y specialist-agent mcp`')
    expect(llmsTxt(brand, [])).not.toContain('install.ps1')
    const manager = llmsTxt(brand, [], { manager: true })
    expect(manager).toContain('`irm https://example.org/install.ps1 | iex`')
    expect(manager).toContain('`curl -fsSL https://example.org/install.sh | sh`')
  })

  it('links llms-full.txt and the create-skill page', () => {
    const text = llmsTxt(brand, [])
    expect(text).toContain('(https://example.org/llms-full.txt)')
    expect(text).toContain('(https://example.org/create-skill)')
  })

  it('llms-full.txt: the same opening, every pack with its items and every item with its type, source and license', () => {
    const text = llmsFullTxt(brand, PACKS, ITEMS, CATALOG.updatedAt)
    expect(text.split('\n')[0]).toBe('# Specialist Agent')
    expect(text).toContain('package manager for AI coding agents')
    expect(text).toContain(`updated ${CATALOG.updatedAt}`)
    for (const p of PACKS) expect(text, p.id).toContain(`(https://example.org/packs/${p.id})`)
    for (const m of ITEMS) {
      expect(text, m.id).toContain(`(https://example.org/items/${m.id})`)
      expect(text, m.id).toContain(`- Source: https://github.com/${m.repo}`)
    }
    // The fixed text makes no promise; the catalog texts are the curation's.
    expect(llmsFullTxt(brand, [], [], '')).not.toMatch(/\b(guarantee|best|#1|number one|rank)/i)
  })

  it('llms-full.txt: English texts with the Portuguese fallback, one line each, and "not stated" without a license', () => {
    const items = [
      { id: 'a', name: 'Item A', repo: 'o/a', kind: 'skill', what: 'Faz A', en: { name: 'Item A en', what: 'Does A\nnext line' }, gh: { license: 'MIT' } },
      { id: 'b', name: 'Item B', repo: 'o/b', kind: 'plugin', what: 'Faz B', gh: { license: null } },
    ]
    const text = llmsFullTxt({ ...brand, url: '' }, [{ id: 'p', name: 'Pack', goal: 'Objetivo', mods: ['a', 'b', 'gone'] }], items, '')
    expect(text).toContain('### [Pack](/packs/p)\n\nObjetivo\n\nItems: [Item A en](/items/a), [Item B](/items/b)\n')
    expect(text).toContain('### [Item A en](/items/a)\n\nDoes A next line\n\n- Type: skill\n- Source: https://github.com/o/a\n- License: MIT\n')
    expect(text).toContain('### [Item B](/items/b)\n\nFaz B\n\n- Type: plugin\n- Source: https://github.com/o/b\n- License: not stated\n')
    expect(text).not.toContain('updated')
  })
})