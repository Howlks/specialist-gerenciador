// Community packs: the one check the site showcase, /community.json and the window share (community-showcase R21, R22).
import { describe, expect, it } from 'vitest'
import { buildCommunityFeed, readCommunityPacks } from '../src/community.ts'

const AVATAR = 'https://avatars.githubusercontent.com/u/1?v=4'
const inCatalog = (id: string) => id === 'ollama' || id === 'blender'
const raw = {
  versao: 1,
  packs: [
    { numero: 9, titulo: 'Vídeo local', autor: { login: 'ana', avatar: AVATAR }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/9', criadoEm: '2026-11-20', itens: ['ollama', 'gone', 7, 'blender'] },
    { numero: 8, titulo: 'Só itens que saíram', url: 'https://github.com/x/y/issues/8', itens: ['gone'] },
    { numero: 7, titulo: 'Link de fora', url: 'https://evil.example/issues/7', itens: ['ollama'] },
    { numero: 6, url: 'https://github.com/x/y/issues/6', itens: ['ollama'] },
    { numero: 'x', titulo: 'x'.repeat(100), autor: { login: 'b', avatar: 'https://evil.example/a.png' }, url: 'https://github.com/x/y/issues/5', itens: ['blender'] },
    null,
  ],
}

describe('community packs', () => {
  it('keeps only packs with a title, a github.com address and an item still in the catalog', () => {
    const list = readCommunityPacks(raw, inCatalog)
    expect(list).toHaveLength(2)
    expect(list[0]).toEqual({ numero: 9, titulo: 'Vídeo local', autor: { login: 'ana', avatar: AVATAR }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/9', criadoEm: '2026-11-20', itens: ['ollama', 'blender'] })
    expect(list[1]).toMatchObject({ numero: 0, autor: { login: 'b', avatar: '' }, criadoEm: '' })
    expect(list[1]!.titulo).toHaveLength(80)
    expect(readCommunityPacks(undefined, inCatalog)).toEqual([])
    expect(readCommunityPacks({ packs: 'no' }, inCatalog)).toEqual([])
  })
  it('the public feed: versao 1, generatedAt and the packs in the order of the file', () => {
    const feed = buildCommunityFeed(raw, inCatalog, new Date('2026-12-05T10:00:00Z'))
    expect(Object.keys(feed)).toEqual(['versao', 'generatedAt', 'packs'])
    expect(feed.versao).toBe(1)
    expect(feed.generatedAt).toBe('2026-12-05T10:00:00.000Z')
    expect(feed.packs.map((p) => p.numero)).toEqual([9, 0])
    expect(buildCommunityFeed({ versao: 1, packs: [] }, inCatalog).packs).toEqual([])
  })
})
