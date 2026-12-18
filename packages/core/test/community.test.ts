// Community packs: the one check the site showcase, /community.json and the window share (community-showcase R21, R22).
import { describe, expect, it } from 'vitest'
import { GITHUB_LOGIN, buildCommunityFeed, readCommunityFeed, readCommunityPacks } from '../src/community.ts'

const AVATAR = 'https://avatars.githubusercontent.com/u/1?v=4'
const inCatalog = (id: string) => id === 'ollama' || id === 'blender'
const raw = {
  version: 1,
  packs: [
    { number: 9, title: 'Vídeo local', author: { login: 'ana', avatar: AVATAR }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/9', createdAt: '2026-11-20', items: ['ollama', 'gone', 7, 'blender'] },
    { number: 8, title: 'Só itens que saíram', url: 'https://github.com/x/y/issues/8', items: ['gone'] },
    { number: 7, title: 'Link de fora', url: 'https://evil.example/issues/7', items: ['ollama'] },
    { number: 6, url: 'https://github.com/x/y/issues/6', items: ['ollama'] },
    { number: 'x', title: 'x'.repeat(100), author: { login: 'b', avatar: 'https://evil.example/a.png' }, url: 'https://github.com/x/y/issues/5', items: ['blender'] },
    { number: 4, title: 'Login estranho', author: { login: '../../evil?x=1', avatar: AVATAR }, url: 'https://github.com/x/y/issues/4', items: ['ollama'] },
    null,
  ],
}

describe('community packs', () => {
  it('keeps only packs with a title, a github.com address and an item still in the catalog', () => {
    const list = readCommunityPacks(raw, inCatalog)
    expect(list).toHaveLength(3)
    expect(list[0]).toEqual({ number: 9, title: 'Vídeo local', author: { login: 'ana', avatar: AVATAR }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/9', createdAt: '2026-11-20', items: ['ollama', 'blender'] })
    expect(list[1]).toMatchObject({ number: 0, author: { login: 'b', avatar: '' }, createdAt: '' })
    expect(list[1]!.title).toHaveLength(80)
    expect(readCommunityPacks(undefined, inCatalog)).toEqual([])
    expect(readCommunityPacks({ packs: 'no' }, inCatalog)).toEqual([])
  })
  it('a blank title counts as no title: the pack is dropped (manager/community.md R2)', () => {
    const blank = (title: string) => ({ number: 1, title, url: 'https://github.com/x/y/issues/1', items: ['ollama'] })
    expect(readCommunityPacks({ packs: [blank(''), blank('   '), blank('\n\t')] }, inCatalog)).toEqual([])
    expect(readCommunityFeed({ version: 1, generatedAt: '', packs: [{ number: 1, title: ' ', url: 'https://github.com/x/y/issues/1', items: ['ollama'] }] }, inCatalog)!.packs).toEqual([])
  })
  it('a login that is not a GitHub login becomes empty, so no reader builds a link from it', () => {
    const list = readCommunityPacks(raw, inCatalog)
    expect(list[2]).toMatchObject({ number: 4, author: { login: '', avatar: AVATAR } })
    expect(['ana', 'Herbert-Julio', 'a'.repeat(39)].every((l) => GITHUB_LOGIN.test(l))).toBe(true)
    expect(['', '-ana', 'bad login', 'a'.repeat(40), 'x/y', 'dependabot[bot]'].some((l) => GITHUB_LOGIN.test(l))).toBe(false)
  })
  it('the public feed: English keys, version 1, generatedAt and the packs in the order of the file', () => {
    const feed = buildCommunityFeed(raw, inCatalog, new Date('2026-12-05T10:00:00Z'))
    expect(Object.keys(feed)).toEqual(['version', 'generatedAt', 'packs'])
    expect(feed.version).toBe(1)
    expect(feed.generatedAt).toBe('2026-12-05T10:00:00.000Z')
    expect(feed.packs.map((p) => p.number)).toEqual([9, 0, 4])
    expect(feed.packs[0]).toEqual({ number: 9, title: 'Vídeo local', author: { login: 'ana', avatar: AVATAR }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/9', createdAt: '2026-11-20', items: ['ollama', 'blender'] })
    expect(Object.keys(feed.packs[1]!)).toEqual(['number', 'title', 'author', 'url', 'createdAt', 'items'])
    expect(buildCommunityFeed({ version: 1, packs: [] }, inCatalog).packs).toEqual([])
  })
  it('reads a downloaded feed back with the same check on the English keys (manager/community.md R2, R5)', () => {
    const feed = buildCommunityFeed(raw, () => true, new Date('2026-12-05T10:00:00Z'))
    const back = readCommunityFeed(JSON.parse(JSON.stringify(feed)), inCatalog)
    expect(back).toEqual(buildCommunityFeed(raw, inCatalog, new Date('2026-12-05T10:00:00Z')))
    const outside = { ...feed, packs: [{ number: 1, title: 'Fora', author: { login: 'x', avatar: '' }, url: 'https://evil.example/1', createdAt: '', items: ['ollama'] }, 'lixo'] }
    expect(readCommunityFeed(outside, inCatalog)!.packs).toEqual([])
    for (const bad of [null, [], 'x', { version: 2, generatedAt: '', packs: [] }, { version: 1, packs: [] }]) expect(readCommunityFeed(bad, inCatalog)).toBeNull()
    expect(readCommunityFeed({ version: 1, generatedAt: '' }, inCatalog)).toEqual({ version: 1, generatedAt: '', packs: [] })
  })
})
