// Community tips: the one check the data build, the site and the window share (operations/community-tips.md R2, R5,
// R6, R12, R13).
import { describe, expect, test } from 'vitest'
import { EMPTY_TIPS, TIPS_PER_TARGET, checkTips, cleanTipText, parseAbout, readTips, sendTipUrl, tipsFor } from '../src/community-tips.ts'

const tip = (number: number, extra: object = {}) => ({
  number,
  about: { kind: 'item', id: 'ollama' },
  text: `Rode o modelo pequeno primeiro, dica ${number}.`,
  author: 'ana',
  url: `https://github.com/Howlks/specialist-gerenciador/issues/${number}`,
  createdAt: '2026-12-10',
  ...extra,
})
const file = (tips: object[], extra: object = {}) => ({ version: 1, generatedAt: '2026-12-12T00:00:00.000Z', enabled: true, repository: 'Howlks/specialist-gerenciador', tips, ...extra })
const known = (id: string) => ['ollama', 'superpowers'].includes(id)

describe('cleanTipText (R6)', () => {
  test('control characters and runs of spaces become one space; ends trimmed; never truncated', () => {
    expect(cleanTipText('  Use\u0000 o\tmodo\n\n  rápido  ')).toBe('Use o modo rápido')
    expect(cleanTipText('x'.repeat(400))).toBe('x'.repeat(400))
  })
  test('out: shorter than 10, longer than 400, a link, "_No response_" or not a text', () => {
    expect(cleanTipText('curta')).toBe('')
    expect(cleanTipText('x'.repeat(401))).toBe('')
    expect(cleanTipText('veja https://exemplo.com para mais')).toBe('')
    expect(cleanTipText('_No response_')).toBe('')
    expect(cleanTipText(42)).toBe('')
  })
  test('the length counts characters, not UTF-16 units', () => {
    expect(cleanTipText('\u{1F600}'.repeat(400))).toBe('\u{1F600}'.repeat(400))
  })
})

describe('parseAbout (R5)', () => {
  test('item:<id> in any case, the id in lowercase; anything else is null', () => {
    expect(parseAbout('item:ollama')).toEqual({ kind: 'item', id: 'ollama' })
    expect(parseAbout(' ITEM : Ollama ')).toEqual({ kind: 'item', id: 'ollama' })
    expect(parseAbout('perfil:video')).toBeNull()
    expect(parseAbout('profile:video')).toBeNull()
    expect(parseAbout('item:')).toBeNull()
    expect(parseAbout('item:../x')).toBeNull()
    expect(parseAbout(undefined)).toBeNull()
  })
})

describe('checkTips and readTips (R12)', () => {
  test('drops a missing item, a bad text, a bad login, an outside link and a bad number; keeps plain text as it is', () => {
    const got = checkTips(
      [
        tip(1),
        tip(2, { about: { kind: 'item', id: 'gone' } }),
        tip(3, { text: 'curta' }),
        tip(4, { text: 'leia em https://x.example/a agora' }),
        tip(5, { author: '../x' }),
        tip(6, { url: 'https://evil.example/issues/6' }),
        tip(0),
        tip(7, { about: { kind: 'profile', id: 'video' } }),
        tip(8, { text: 'Use <b>isto</b> no lugar daquilo.', createdAt: 'ontem' }),
        null,
      ],
      known,
    )
    expect(got.map((t) => t.number)).toEqual([8, 1])
    expect(got[0]!.text).toBe('Use <b>isto</b> no lugar daquilo.')
    expect(got[0]!.createdAt).toBe('')
  })
  test('newest first, at most 5 per item, each issue once', () => {
    const many = [1, 2, 3, 4, 5, 6, 7].map((n) => tip(n))
    const got = checkTips([...many, tip(3), tip(9, { about: { kind: 'item', id: 'superpowers' } })], known)
    expect(TIPS_PER_TARGET).toBe(5)
    expect(got.map((t) => t.number)).toEqual([9, 7, 6, 5, 4, 3])
    expect(tipsFor({ tips: got }, 'item', 'ollama').map((t) => t.number)).toEqual([7, 6, 5, 4, 3])
    expect(tipsFor({ tips: got }, 'item', 'superpowers').map((t) => t.number)).toEqual([9])
  })
  test('a broken file gives the empty file, off; never throws', () => {
    for (const raw of [null, 'x', [], { version: 2, tips: [] }, { version: 1 }, { version: 1, tips: 'x' }]) expect(readTips(raw)).toEqual(EMPTY_TIPS)
    expect(EMPTY_TIPS.enabled).toBe(false)
  })
  test('off: the list comes out empty; a repository that is not owner/repo becomes empty; a bad date becomes empty', () => {
    expect(readTips(file([tip(1)], { enabled: false })).tips).toEqual([])
    const odd = readTips(file([tip(1)], { repository: 'not a repo', generatedAt: 'ontem' }), { itemExists: known })
    expect(odd.repository).toBe('')
    expect(odd.generatedAt).toBe('')
    expect(odd.tips).toHaveLength(1)
  })
})

describe('sendTipUrl (R2)', () => {
  test('the form with About filled in; empty without an owner/repo or with a bad id', () => {
    const url = new URL(sendTipUrl('Howlks/specialist-gerenciador', 'item', 'ollama'))
    expect(url.origin + url.pathname).toBe('https://github.com/Howlks/specialist-gerenciador/issues/new')
    expect(url.searchParams.get('template')).toBe('tip.yml')
    expect(url.searchParams.get('title')).toBe('Tip · Dica: ')
    expect(url.searchParams.get('about')).toBe('item:ollama')
    expect(sendTipUrl('', 'item', 'ollama')).toBe('')
    expect(sendTipUrl('https://github.com/a/b', 'item', 'ollama')).toBe('')
    expect(sendTipUrl('a/b', 'item', '../x')).toBe('')
  })
})
