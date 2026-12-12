// "Ache o seu pack" with a small catalog: the pack that matches the words, the other items and nothing at all.
import { describe, expect, it } from 'vitest'
import { findPack, searchSynonyms, wordStart, type FindPackItem, type FindPackOptions, type FindPackPack } from '../src/find-pack.ts'

const item = (id: string, x: Partial<FindPackItem>): FindPackItem => ({ id, name: id, kind: 'mcp', cats: [], gh: { estrelas: 1000 }, ...x })
const ITEMS: FindPackItem[] = [
  item('roblox-mcp', { name: 'Roblox MCP', cats: ['jogos'], sub: 'Controla o Roblox Studio' }),
  item('godot-mcp', { name: 'Godot MCP', cats: ['jogos'], sub: 'Motor Godot' }),
  item('voice-clone', { name: 'Voice Clone', kind: 'app', cats: ['voz'], sub: 'Clona a sua voz', en: { sub: 'Clone your voice' } }),
  item('tiny-game', { name: 'Tiny Game', cats: ['jogos'], gh: { estrelas: 10 } }),
  item('risky-game', { name: 'Game Hacker', cats: ['jogos'] }),
]
const PACKS: FindPackPack[] = [
  { id: 'jogos-roblox', name: 'Jogos no Roblox', goal: 'Criar jogos no Roblox', theme: 'jogos', mods: ['roblox-mcp'], en: { name: 'Roblox games', goal: 'Make Roblox games' } },
  { id: 'voz', name: 'Sua voz', goal: 'Narrar com a sua voz', theme: 'midia', mods: ['voice-clone'], en: { name: 'Your voice', goal: 'Narrate with your voice' } },
]
const options = (x: Partial<FindPackOptions<FindPackItem, FindPackPack>> = {}): FindPackOptions<FindPackItem, FindPackPack> => ({
  packs: PACKS,
  items: ITEMS,
  labels: { themes: { jogos: 'Jogos', midia: 'Vídeo, voz e imagem' }, themesEn: { jogos: 'Games', midia: 'Video, voice & images' } },
  nameOf: (m) => m.name,
  verdictOf: () => 'ok',
  risky: (m) => m.id === 'risky-game',
  starThreshold: 500,
  ...x,
})

describe('find your pack', () => {
  it('picks the pack whose words match, in Portuguese and in English', () => {
    expect(findPack('quero fazer jogos de Roblox', options()).pack).toBe('jogos-roblox')
    expect(findPack('I want to make Roblox games', options()).pack).toBe('jogos-roblox')
    expect(findPack('narrar um vídeo com a minha voz', options()).pack).toBe('voz')
  })

  it('suggests items outside the pack, with the stars, and leaves out the risky ones', () => {
    const r = findPack('quero fazer jogos de Roblox', options())
    expect(r.ids).toContain('godot-mcp')
    expect(r.ids).not.toContain('roblox-mcp')
    expect(r.ids).not.toContain('tiny-game')
    expect(r.ids).not.toContain('risky-game')
    expect(findPack('quero fazer jogos de Roblox', options({ risky: () => false })).ids).toContain('risky-game')
  })

  it('finds nothing when no word matches', () => {
    expect(findPack('xyzzy qwerty', options())).toEqual({ pack: '', ids: [] })
  })

  it('a category the tables do not know matches by its catalog label, in both languages', () => {
    const items = [item('robo-kit', { cats: ['robotica'] })]
    const packs: FindPackPack[] = [{ id: 'oficina', name: 'Oficina', goal: 'Montar coisas', theme: 'maker', mods: ['robo-kit'] }]
    const labels = { themes: {}, categories: { robotica: 'Robótica' }, categoriesEn: { robotica: 'Robotics' } }
    expect(findPack('um kit de robótica', options({ items, packs, labels })).pack).toBe('oficina')
    expect(findPack('a robotics kit', options({ items, packs, labels })).pack).toBe('oficina')
    expect(findPack('um kit de robótica', options({ items, packs, labels: { themes: {} } })).pack).toBe('')
  })

  it('a label a synonym already covers does not count twice', () => {
    // "video" already covers the label "Vídeo": one hit of 1 point, so the item stays at 1.5 + 0.5 = 2, not above 2
    const items = [item('clip', { cats: ['video'] })]
    expect(findPack('video', options({ items, packs: [], labels: { themes: {}, categories: { video: 'Vídeo' }, categoriesEn: { video: 'Video' } } })).ids).toEqual([])
    expect(findPack('video filme', options({ items, packs: [], labels: { themes: {}, categories: { video: 'Vídeo' } } })).ids).toEqual(['clip'])
  })

  it('matches at the start of a word, not inside one', () => {
    expect(wordStart('arte').test(' uma parte ')).toBe(false)
    expect(wordStart('arte').test(' arte digital ')).toBe(true)
    expect(wordStart('narr').test(' narrar ')).toBe(true)
    expect(wordStart('mod ').test(' mods ')).toBe(false)
    expect(wordStart('mod ').test(' um mod ')).toBe(true)
    expect(wordStart(' 3d').test(' jogo 3d ')).toBe(true)
    // "arte" (images) inside "parte" and "tema" (mods) inside "sistema" no longer pull those categories
    const items = [item('art-tool', { cats: ['img'] }), item('theme-tool', { cats: ['mods'] })]
    expect(findPack('quero ver uma parte do sistema', options({ items, packs: [] })).ids).toEqual([])
    expect(findPack('quero uma arte com tema escuro', options({ items, packs: [] })).ids).toEqual(['art-tool', 'theme-tool'])
  })
})

describe('synonyms of the catalog search (filters-and-search.md R21)', () => {
  const cats = (q: string) => Object.fromEntries([...searchSynonyms(q)].map(([w, x]) => [w, [...x.cats].sort()]))

  it('every front-end word points to sites or design, and to the design theme', () => {
    for (const w of ['react', 'vue', 'angular', 'svelte', 'next', 'nextjs', 'tailwind', 'css', 'html', 'frontend', 'front-end', 'front', 'web', 'ui', 'ux', 'landing']) {
      const found = [...searchSynonyms(w).values()]
      expect(found.length, w).toBeGreaterThan(0)
      for (const x of found) {
        expect([...x.cats].some((c) => c === 'sites' || c === 'design'), w).toBe(true)
        expect(x.themes.has('design'), w).toBe(true)
      }
    }
  })

  it('parts joined by "-" or "." are also read together, and each part gets what the whole points to', () => {
    expect(cats('front-end')).toEqual({ front: ['design', 'sites'], end: ['design', 'sites'] })
    expect(cats('Next.js')).toEqual({ next: ['design', 'sites'], js: ['design', 'sites'] })
    // Apart, "end" and "js" point to nothing.
    expect(cats('front end')).toEqual({ front: ['design', 'sites'] })
  })

  it('a stop word, a one-letter word and a word inside another one point to nothing', () => {
    expect(cats('quero um site para o meu canal')).toEqual({ site: ['sites'], canal: ['video', 'youtube'] })
    expect(searchSynonyms('a e o').size).toBe(0)
    expect(searchSynonyms('uivo parte').size).toBe(0)
    expect(cats('Vídeo')).toEqual({ video: ['video'] })
  })
})
