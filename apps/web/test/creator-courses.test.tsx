// The courses of the catalog's creators on the site (docs/specs/site/creator-courses.md). The rule has its cases in
// packages/core/test/creator-courses.test.ts; here are the data build, the creator page and the community list.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CreatorCourse } from '@specialist-agent/core/creator-courses'
import { buildPublicConfig } from '@/lib/config'
import { community } from '@/lib/i18n/texts/community'
import { changeState } from '@/lib/state'
import { CREATOR_COURSES, coursesOfChannel } from '@/features/community/creator-courses'
import { CREATORS, creatorBySlug, slugOfChannel } from '@/features/community/creator-pages'
import { CommunityHub } from '@/features/community/CommunityHub'
import { CreatorPage } from '@/features/community/CreatorPage'
import { Creators } from '@/features/community/Creators'
import { creatorCourseFormUrl, creatorCourseUrl } from '@/features/community/submit'
import { generateData, readInputs } from '../../../scripts/data.mjs'
import { Providers } from './support'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/creators/deborahfolloni',
}))

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const SLUG = 'deborahfolloni'
const page = creatorBySlug(SLUG)!
const channel = page.creator.channel
const course = (over: Partial<CreatorCourse> = {}): CreatorCourse => ({ channel, title: 'Claude Code do zero', url: 'https://go.hotmart.com/A1', host: 'go.hotmart.com', lang: 'pt', affiliate: false, ...over })
const inputs = { catalogo: read('data/catalog.json'), estatisticas: read('data/stats.json'), config: read('data/config.json'), cursos: read('data/courses.json') }

describe('the data build (R2)', () => {
  it('reads data/creator-courses.json and stops on a course of a channel the catalog does not link', () => {
    const real = read('data/creator-courses.json')
    expect(readInputs(ROOT).creatorCourses).toEqual(real)
    expect(() => generateData({ ...inputs, creatorCourses: real })).not.toThrow()
    const good = { version: 1, courses: [{ channel, title: 'Curso', url: 'https://go.hotmart.com/A1', lang: 'pt' }] }
    expect(() => generateData({ ...inputs, creatorCourses: good })).not.toThrow()
    const bad = { version: 1, courses: [{ ...good.courses[0], channel: 'https://www.youtube.com/@nobody-here-xyz' }] }
    expect(() => generateData({ ...inputs, creatorCourses: bad })).toThrow(/creator-courses: course 1: "channel" is not the channel/)
  })
  it('the site keeps only courses of its own creators (R3)', () => {
    for (const c of CREATOR_COURSES) expect(CREATORS.some((cr) => cr.channel === c.channel)).toBe(true)
  })
})

describe('the creator page (R4)', () => {
  it('no course, no section', () => {
    render(<Providers><CreatorPage slug={SLUG} courses={[]} /></Providers>)
    expect(screen.queryByRole('region', { name: /^Curso/ })).toBeNull()
  })

  it('one course: the title, the host, the language and "Ver o curso" in a new tab, with no affiliate notice', () => {
    render(<Providers><CreatorPage slug={SLUG} courses={[course(), course({ channel: 'https://www.youtube.com/@other', url: 'https://x.example/o' })]} /></Providers>)
    const region = screen.getByRole('region', { name: `Curso de ${page.creator.name}` })
    expect(within(region).getAllByRole('listitem')).toHaveLength(1)
    expect(region.textContent).toContain('Claude Code do zero')
    expect(region.textContent).toContain('go.hotmart.com · aulas em português')
    const open = within(region).getByRole('link', { name: 'Ver o curso: Claude Code do zero (abre numa nova aba)' })
    expect(open.getAttribute('href')).toBe('https://go.hotmart.com/A1')
    expect(open.getAttribute('target')).toBe('_blank')
    expect(open.getAttribute('rel')).toBe('noopener noreferrer')
    expect(region.textContent).not.toContain('Link de afiliado')
  })

  it('an affiliate course carries rel="sponsored" and the notice; two courses take the plural heading', () => {
    const config = buildPublicConfig({ affiliates: { notice: 'Link de afiliado: o projeto recebe uma parte.' } })
    render(<Providers config={config}><CreatorPage slug={SLUG} courses={[course({ affiliate: true }), course({ url: 'https://www.udemy.com/c', host: 'udemy.com', lang: 'en', title: 'Second' })]} /></Providers>)
    const region = screen.getByRole('region', { name: `Cursos de ${page.creator.name}` })
    const [first, second] = within(region).getAllByRole('listitem')
    expect(within(first!).getByRole('link').getAttribute('rel')).toBe('sponsored noopener noreferrer')
    expect(first!.textContent).toContain('Link de afiliado: o projeto recebe uma parte.')
    expect(within(second!).getByRole('link').getAttribute('rel')).toBe('noopener noreferrer')
    expect(second!.textContent).toContain('udemy.com · aulas em inglês')
  })

  it('in English, the English title when there is one and the default notice', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><CreatorPage slug={SLUG} courses={[course({ affiliate: true, en: { title: 'Claude Code from zero' } })]} /></Providers>)
    const region = screen.getByRole('region', { name: `Course by ${page.creator.name}` })
    expect(within(region).getByRole('link', { name: 'See the course: Claude Code from zero (opens in a new tab)' })).toBeTruthy()
    expect(region.textContent).toContain('Affiliate link.')
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  })
})

describe('asking to show a course (R6)', () => {
  it('the page links to the form with the name in the title and the channel filled in', () => {
    render(<Providers><CreatorPage slug={SLUG} courses={[]} /></Providers>)
    const ask = screen.getByRole('link', { name: /^Mostrar o meu curso aqui/ })
    const url = new URL(ask.getAttribute('href')!)
    expect(url.pathname).toMatch(/\/issues\/new$/)
    expect(url.searchParams.get('template')).toBe('creator-course.yml')
    expect(url.searchParams.get('title')).toBe(`Creator course · Curso do criador: ${page.creator.name}`)
    expect(url.searchParams.get('canal')).toBe(channel)
    expect(ask.getAttribute('rel')).toBe('noopener noreferrer')
    expect(creatorCourseUrl('Howlks/x', 'Ana', 'https://www.youtube.com/@ana')).toBe(
      'https://github.com/Howlks/x/issues/new?template=creator-course.yml&title=Creator+course+%C2%B7+Curso+do+criador%3A+Ana&canal=https%3A%2F%2Fwww.youtube.com%2F%40ana',
    )
  })
})

describe('the community list (R5)', () => {
  it('marks a creator with a course and only that one', () => {
    const list = CREATORS.slice(0, 3)
    render(<Providers><Creators list={list} courses={[course({ channel: list[1]!.channel })]} /></Providers>)
    const rows = list.map((c) => screen.getAllByText(c.name)[0]!.closest('li')!)
    expect(rows.map((li) => li.textContent!.includes('tem curso'))).toEqual([false, true, false])
    expect(coursesOfChannel(list[1]!.channel.toUpperCase(), [course({ channel: list[1]!.channel })])).toHaveLength(1)
  })
})

describe('"Cursos dos criadores" on the community page (R8)', () => {
  const other = CREATORS.find((c) => c.channel !== channel)!
  const otherName = creatorBySlug(slugOfChannel(other.channel)!)!.creator.name

  it('with no course: the invitation and the empty form, no list', () => {
    render(<Providers><CommunityHub courses={[]} /></Providers>)
    const region = screen.getByRole('region', { name: 'Cursos dos criadores' })
    expect(region.textContent).toContain('tem um curso de IA?')
    expect(within(region).queryByRole('list')).toBeNull()
    const ask = within(region).getByRole('link', { name: /^Mostrar o meu curso/ })
    const url = new URL(ask.getAttribute('href')!)
    expect(url.pathname).toMatch(/\/issues\/new$/)
    expect(url.searchParams.get('template')).toBe('creator-course.yml')
    expect(url.searchParams.get('title')).toBe('Creator course · Curso do criador: ')
    expect(url.searchParams.has('canal')).toBe(false)
    expect(ask.getAttribute('target')).toBe('_blank')
    expect(ask.getAttribute('rel')).toBe('noopener noreferrer')
    expect(creatorCourseFormUrl('Howlks/x')).toBe('https://github.com/Howlks/x/issues/new?template=creator-course.yml&title=Creator+course+%C2%B7+Curso+do+criador%3A+')
  })

  it('every course in the file order, with the creator, the button to the sales page and the affiliate notice', () => {
    const config = buildPublicConfig({ affiliates: { notice: 'Link de afiliado: o projeto recebe uma parte.' } })
    const list = [course(), course({ channel: other.channel, url: 'https://pay.kiwify.com.br/B2', host: 'pay.kiwify.com.br', title: 'Agentes na prática', affiliate: true })]
    render(<Providers config={config}><CommunityHub courses={list} /></Providers>)
    const region = screen.getByRole('region', { name: 'Cursos dos criadores' })
    expect(region.textContent).toContain('a compra e as aulas acontecem na página de venda dele')
    const [first, second] = within(region.querySelector('ul')!).getAllByRole('listitem')
    expect(first!.textContent).toContain('Claude Code do zero')
    expect(within(first!).getByRole('link', { name: page.creator.name }).getAttribute('href')).toBe(`/creators/${SLUG}`)
    const open = within(first!).getByRole('link', { name: 'Ver o curso: Claude Code do zero (abre numa nova aba)' })
    expect(open.getAttribute('href')).toBe('https://go.hotmart.com/A1')
    expect(open.getAttribute('rel')).toBe('noopener noreferrer')
    expect(first!.textContent).not.toContain('Link de afiliado')
    expect(within(second!).getByRole('link', { name: otherName })).toBeTruthy()
    const sponsored = within(second!).getByRole('link', { name: /^Ver o curso: Agentes na prática/ })
    expect(sponsored.getAttribute('href')).toBe('https://pay.kiwify.com.br/B2')
    expect(sponsored.getAttribute('rel')).toBe('sponsored noopener noreferrer')
    expect(second!.textContent).toContain('pay.kiwify.com.br · aulas em português')
    expect(second!.textContent).toContain('Link de afiliado: o projeto recebe uma parte.')
    expect(within(region).getByRole('link', { name: /^Mostrar o meu curso/ })).toBeTruthy()
  })

  it('in English, the English title, "by" and the default notice', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><CommunityHub courses={[course({ affiliate: true, en: { title: 'Claude Code from zero' } })]} /></Providers>)
    const region = screen.getByRole('region', { name: 'Creator courses' })
    expect(within(region).getByRole('link', { name: 'See the course: Claude Code from zero (opens in a new tab)' })).toBeTruthy()
    expect(region.textContent).toContain(`by ${page.creator.name}`)
    expect(region.textContent).toContain('Affiliate link.')
    expect(within(region).getByRole('link', { name: /^Show my course/ })).toBeTruthy()
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  })
})

it('the new texts exist in both languages and do not promise safety (R7, R8)', () => {
  const texts = Object.entries(community).filter(([k]) => k.startsWith('cp.course') || k === 'hub.crCourse' || k.startsWith('hub.course'))
  expect(texts.length).toBe(13)
  for (const [, [pt, en]] of texts) {
    expect(pt && en).toBeTruthy()
    expect(`${pt} ${en}`).not.toMatch(/segur[oa]|\bsafe\b|\bsecure\b/i)
  }
})
