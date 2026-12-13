// The courses of the catalog's creators (site/creator-courses.md R1 to R3), with made-up channels and the real file.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { COURSES_PER_CHANNEL, catalogChannels, courseHost, creatorCourseProblems, readCreatorCourses, sameChannel } from '../src/creator-courses.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const A = 'https://www.youtube.com/@ana'
const B = 'https://www.instagram.com/beto'
const CHANNELS = [A, B]
const course = (over: Record<string, unknown> = {}) => ({ channel: A, title: 'Claude Code na prática', url: 'https://go.hotmart.com/X1', lang: 'pt', ...over })
const file = (...courses: unknown[]) => ({ version: 1, courses })

describe('creator courses', () => {
  it('an empty list and a good course have no problem; the course reads with its host and no commission by default (R1, R3)', () => {
    expect(creatorCourseProblems(file(), CHANNELS)).toEqual([])
    expect(creatorCourseProblems(file(course()), CHANNELS)).toEqual([])
    expect(readCreatorCourses(file(course()), CHANNELS)).toEqual([{ channel: A, title: 'Claude Code na prática', url: 'https://go.hotmart.com/X1', host: 'go.hotmart.com', lang: 'pt', affiliate: false }])
  })

  it('the channel matches without a trailing slash and in any letter case, and is written as the catalog writes it (R1)', () => {
    expect(sameChannel('https://www.youtube.com/@Ana/', A)).toBe(true)
    const [c] = readCreatorCourses(file(course({ channel: 'https://www.youtube.com/@ANA/' })), CHANNELS)
    expect(c.channel).toBe(A)
  })

  it('the English title and the commission mark are kept (R1)', () => {
    const [c] = readCreatorCourses(file(course({ affiliate: true, en: { title: 'Claude Code in practice' }, url: 'https://www.kiwify.com.br/p' })), CHANNELS)
    expect(c).toMatchObject({ affiliate: true, en: { title: 'Claude Code in practice' }, host: 'kiwify.com.br' })
  })

  it('each wrong field is a problem with the course number, and the site leaves that course out (R2, R3)', () => {
    const bad = [
      course({ channel: 'https://www.youtube.com/@someone-else' }),
      course({ title: '  ' }),
      course({ title: 'x'.repeat(121) }),
      course({ url: 'http://go.hotmart.com/X1' }),
      course({ url: 'https://go.hotmart.com/a b' }),
      course({ lang: 'es' }),
      course({ affiliate: 'yes' }),
      course({ en: { title: '' } }),
      'text',
    ]
    for (const [i, c] of bad.entries()) {
      const problems = creatorCourseProblems(file(c), CHANNELS)
      expect(problems.length, `case ${i}`).toBe(1)
      expect(problems[0]).toMatch(/^course 1: /)
      expect(readCreatorCourses(file(c), CHANNELS), `case ${i}`).toEqual([])
    }
  })

  it('a wrong shape is one problem and reads as no course (R2, R3)', () => {
    for (const d of [null, [], {}, { version: 2, courses: [] }, { version: 1 }]) {
      expect(creatorCourseProblems(d, CHANNELS)).toEqual(['the file must be { "version": 1, "courses": [...] }'])
      expect(readCreatorCourses(d, CHANNELS)).toEqual([])
    }
  })

  it('a repeated address and a fourth course on one channel are problems; the site keeps the first ones (R1 to R3)', () => {
    const many = Array.from({ length: COURSES_PER_CHANNEL + 1 }, (_, i) => course({ url: `https://go.hotmart.com/${i}` }))
    expect(creatorCourseProblems(file(...many), CHANNELS)).toEqual([`course 4: more than ${COURSES_PER_CHANNEL} courses on ${A}`])
    expect(readCreatorCourses(file(...many), CHANNELS)).toHaveLength(COURSES_PER_CHANNEL)
    const twice = file(course(), course({ channel: B }))
    expect(creatorCourseProblems(twice, CHANNELS)).toEqual(['course 2: the same "url" as an earlier course'])
    expect(readCreatorCourses(twice, CHANNELS).map((c) => c.channel)).toEqual([A])
  })

  it('the host is only for https addresses (R1)', () => {
    expect(courseHost('https://www.udemy.com/course/x')).toBe('udemy.com')
    expect(courseHost('javascript:alert(1)')).toBe('')
    expect(courseHost('https://')).toBe('')
    expect(courseHost(42)).toBe('')
  })

  it('the channels of a catalog are the YouTube and Instagram ones of its videos (R1)', () => {
    const items = [{ videos: [{ channel: A }, { channel: 'https://vimeo.com/x' }, { channel: '' }] }, {}, { videos: [{ channel: `${B}/` }] }]
    expect(catalogChannels(items)).toEqual([A, `${B}/`])
  })

  it('the real file passes against the real catalog (R2)', () => {
    const data = JSON.parse(readFileSync(join(ROOT, 'data', 'creator-courses.json'), 'utf8'))
    const catalog = JSON.parse(readFileSync(join(ROOT, 'data', 'catalog.json'), 'utf8'))
    expect(creatorCourseProblems(data, catalogChannels(catalog.items))).toEqual([])
  })
})
