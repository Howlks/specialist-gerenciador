// Social links: the accepted addresses, the check and the prefilled forms (docs/specs/operations/social-links.md R2, R3, R5, R9).
import { describe, expect, it } from 'vitest'
import { checkSocial, cleanLine, LINKS_PER_ITEM, NETWORK_NAMES, readSocial, removeLinkUrl, socialUrl, suggestLinkUrl, type SocialLink } from '../src/social-links.ts'

const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const link = (number: number, extra: Partial<SocialLink> = {}): SocialLink => ({ number, item: 'ollama', url: YT, title: 'Ollama in ten minutes', author: 'Channel', failingSince: '', dead: false, ...extra })

describe('social links', () => {
  it('each network in its short address, without the query', () => {
    const cases: [string, string][] = [
      ['https://youtu.be/dQw4w9WgXcQ?si=1', YT],
      ['https://m.youtube.com/shorts/dQw4w9WgXcQ', YT],
      ['https://www.youtube.com/watch?list=PL1&v=dQw4w9WgXcQ&t=10', YT],
      ['https://twitter.com/some_one/status/1234567890/photo/1', 'https://x.com/some_one/status/1234567890'],
      ['https://www.instagram.com/someone/reel/ABCdef123_-/?igsh=1', 'https://www.instagram.com/reel/ABCdef123_-/'],
      ['https://www.tiktok.com/@some.one/video/7300000000000000000?_t=1', 'https://www.tiktok.com/@some.one/video/7300000000000000000'],
      ['https://www.linkedin.com/posts/someone_ai-activity-7300000000000000000-abcd?utm_source=share', 'https://www.linkedin.com/posts/someone_ai-activity-7300000000000000000-abcd'],
      ['https://www.linkedin.com/feed/update/urn:li:activity:7300000000000000000/', 'https://www.linkedin.com/feed/update/urn:li:activity:7300000000000000000'],
      ['https://old.reddit.com/r/ClaudeAI/comments/1abcd2e/some_title/', 'https://www.reddit.com/r/ClaudeAI/comments/1abcd2e/'],
      ['https://www.threads.net/@someone/post/DAbcdef1234', 'https://www.threads.com/@someone/post/DAbcdef1234'],
      ['https://bsky.app/profile/someone.bsky.social/post/3kabcdefgh2x', 'https://bsky.app/profile/someone.bsky.social/post/3kabcdefgh2x'],
      ['https://dev.to/someone/a-good-post-1abc#comments', 'https://dev.to/someone/a-good-post-1abc'],
      ['https://medium.com/@someone/a-good-post-abc123?source=friends_link', 'https://medium.com/@someone/a-good-post-abc123'],
    ]
    for (const [raw, url] of cases) {
      const got = socialUrl(raw)
      expect(got?.url, raw).toBe(url)
      // Stable: the stored address reads back as itself.
      expect(socialUrl(url)).toEqual(got)
      expect(NETWORK_NAMES[got!.network]).toBeTruthy()
    }
  })
  it('refuses anything that is not a post on those networks', () => {
    for (const raw of ['', null, 'javascript:alert(1)', 'http://youtu.be/dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'https://user:pw@x.com/a/status/1234567890', 'https://x.com:8443/a/status/1234567890', 'https://x.com/someone', 'https://www.youtube.com/@channel', 'https://www.youtube.com/watch?v=short', 'https://bit.ly/abc'])
      expect(socialUrl(raw), String(raw)).toBeNull()
  })
  it('a line of text: trimmed, one line, no link, never cut', () => {
    expect(cleanLine('  A\ttitle \n here ', 5, 20)).toBe('A title here')
    expect(cleanLine('see https://a.example', 5, 40)).toBe('')
    expect(cleanLine('_No response_', 2, 40)).toBe('')
    expect(cleanLine('x'.repeat(41), 2, 40)).toBe('')
    expect(cleanLine(3, 1, 40)).toBe('')
  })
  it('the check drops what is malformed, repeats and beyond 8 per item; dead links do not show', () => {
    const bad = [link(1, { url: 'https://youtu.be/dQw4w9WgXcQ' }), link(2, { title: 'x' }), link(3, { author: '' }), link(0), link(4, { item: 'gone' }), 'x', null]
    expect(checkSocial(bad, (id) => id === 'ollama')).toEqual([])
    const many = Array.from({ length: 12 }, (_, i) => link(i + 1, { url: `https://x.com/a/status/${1000000 + i}` }))
    expect(checkSocial(many).map((l) => l.number)).toEqual([12, 11, 10, 9, 8, 7, 6, 5])
    expect(LINKS_PER_ITEM).toBe(8)
    expect(checkSocial([link(1), link(2)]).map((l) => l.number)).toEqual([2])
    expect(readSocial({ version: 1, links: [link(1, { failingSince: '2026-12-10', dead: true })] })).toEqual([])
    expect(readSocial({ version: 1, links: [link(1, { failingSince: '2026-12-10' })] })).toHaveLength(1)
    for (const broken of [null, [], { version: 2, links: [link(1)] }, { version: 1 }]) expect(readSocial(broken)).toEqual([])
  })
  it('the prefilled forms; no button without a repository', () => {
    const s = new URL(suggestLinkUrl('Howlks/specialist-gerenciador', 'ollama'))
    expect([s.pathname, s.searchParams.get('template'), s.searchParams.get('about')]).toEqual(['/Howlks/specialist-gerenciador/issues/new', 'social-link.yml', 'item:ollama'])
    const r = new URL(removeLinkUrl('Howlks/specialist-gerenciador', YT))
    expect([r.searchParams.get('template'), r.searchParams.get('link')]).toEqual(['link-removal.yml', YT])
    expect(suggestLinkUrl('', 'ollama') + suggestLinkUrl('a/b', '../x') + removeLinkUrl('a/b', 'https://evil.example')).toBe('')
  })
})
