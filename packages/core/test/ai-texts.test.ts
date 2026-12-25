// The texts that cannot call `aiSentence` (Markdown and JSON) name the same AIs as the list in ais.ts, in both languages
// (core/filters-and-search.md R23): a new AI in the list fails here until these files name it.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sharesSkillFolder } from '../src/ai-recipe.ts'
import { AI_LABEL, AI_LIMITS, INSTALL_AIS, OTHER_AIS, aiSentence } from '../src/ais.ts'
import { verdict } from '../src/hardware.ts'

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8')

describe('the files that name the AIs (R23)', () => {
  it.each([
    ['README.md', 'en'],
    ['README.pt-BR.md', 'pt'],
    ['packages/cli/README.md', 'en'],
    ['packages/cli/README.pt-BR.md', 'pt'],
  ] as const)('%s: every AI, and what works only in part', (path, lang) => {
    const text = read(path)
    expect(text).toContain(aiSentence(lang))
    expect(text).toContain(AI_LIMITS[lang])
  })

  it('the table of each README has one row per AI', () => {
    for (const path of ['README.md', 'README.pt-BR.md']) {
      const rows = read(path).split(/\r?\n/)
      for (const ai of INSTALL_AIS) expect(rows.filter((r) => r.startsWith(`| ${AI_LABEL[ai]} |`)), `${path}: ${ai}`).toHaveLength(1)
    }
  })

  it('the npm description and the slogans', () => {
    expect(JSON.parse(read('packages/cli/package.json')).description).toContain(aiSentence('en'))
    const config = JSON.parse(read('data/config.json'))
    expect(config.brand?.slogan ?? config.slogan).toContain(aiSentence('pt', 3))
    expect(config.en.slogan).toContain(aiSentence('en', 3))
  })

  it('only Antigravity has a skills folder of its own among the other AIs, as the create page says', () => {
    expect(OTHER_AIS.filter((ai) => !sharesSkillFolder(ai))).toEqual(['antigravity'])
  })

  it('aiSentence names only the ids it gets', () => {
    expect(aiSentence('en', Infinity, ['cursor', 'vscode'])).toBe('Cursor and VS Code')
  })

  it('the compatibility verdict of an add-on names no single AI, in both languages', () => {
    const addon = { req: {}, os: ['win'], env: ['claude'] } as unknown as Parameters<typeof verdict>[0]
    for (const lang of ['pt', 'en'] as const) {
      const v = verdict(addon, null, undefined, lang)
      expect(v.k).toBe('addon')
      expect(v.d).not.toContain('Claude')
    }
  })
})
