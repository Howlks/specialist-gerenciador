// The Discussions categories: matching the API list by the new or the old names, and the check the site applies
// (docs/specs/site/community-hub.md R6, R14).
import { describe, expect, it } from 'vitest'
import { DISCUSSION_CATEGORIES, categoryNameById, defaultDiscussionSlugs, matchDiscussionSlugs, readDiscussionSlugs } from '../src/discussions'

describe('discussion categories', () => {
  it('the defaults are the slugs of the new English names', () => {
    expect(defaultDiscussionSlugs()).toEqual({ questions: 'q-a', ideas: 'ideas', showSetup: 'show-and-tell', news: 'announcements', itemComments: 'packs' })
    expect(DISCUSSION_CATEGORIES.map((c) => c.names[0])).toEqual(['Q&A', 'Ideas', 'Show and tell', 'Announcements', 'Packs'])
  })

  it('matches by name, new or old, ignoring case and accents, then by slug', () => {
    expect(matchDiscussionSlugs([{ name: 'Dúvidas', slug: 'duvidas' }, { name: 'IDEIAS', slug: 'ideias' }, { name: 'Show and tell', slug: 'show-and-tell' }])).toEqual({
      questions: 'duvidas', ideas: 'ideias', showSetup: 'show-and-tell', news: 'announcements', itemComments: 'packs',
    })
    // A renamed category whose slug stayed the old one is still found by its new name.
    expect(matchDiscussionSlugs([{ name: 'Packs', slug: 'pacotes' }]).itemComments).toBe('pacotes')
    // Another name but a known slug.
    expect(matchDiscussionSlugs([{ name: 'News and releases', slug: 'novidades' }]).news).toBe('novidades')
    // Invalid entries and slugs are ignored.
    expect(matchDiscussionSlugs([null, 'x', { name: 'Ideas', slug: '../x' }, { name: 'Ideas', slug: 'Ideas Now' }])).toEqual(defaultDiscussionSlugs())
    expect(matchDiscussionSlugs({ nodes: [] })).toEqual(defaultDiscussionSlugs())
  })

  it('the site checks the slugs again and fills the missing ones', () => {
    expect(readDiscussionSlugs({ questions: 'duvidas', ideas: 'javascript:alert(1)', news: 7 })).toEqual({ ...defaultDiscussionSlugs(), questions: 'duvidas' })
    expect(readDiscussionSlugs(null)).toEqual(defaultDiscussionSlugs())
  })

  it('the giscus category name by its id', () => {
    const nodes = [{ id: 'C1', name: 'Packs', slug: 'packs' }, { id: 'C2', name: ' ', slug: 'x' }]
    expect(categoryNameById(nodes, 'C1')).toBe('Packs')
    expect(categoryNameById(nodes, 'C2')).toBeNull()
    expect(categoryNameById(nodes, 'C9')).toBeNull()
    expect(categoryNameById(nodes, '')).toBeNull()
  })
})
