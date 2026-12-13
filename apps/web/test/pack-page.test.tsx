// The pack page, /packs/<id> (docs/specs/site/pack-page.md): the header, the tabs and what each one shows, the tab in
// ?tab=, the link on the card, the static routes and the metadata.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PACKS, itemById, packById, type Item, type Pack } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { longDate } from '@/lib/format'
import { changeState } from '@/lib/state'
import { TEXTS } from '@/lib/i18n/texts'
import { packVideos } from '@specialist-agent/core/media'
import { useDrawer } from '@/features/drawer/DrawerProvider'
import { titleOf } from '@/features/layout/PageTitle'
import { PackCard } from '@/features/packs/PackCard'
import { PackPage, SecurityLine } from '@/features/packs/PackPage'
import { communityVariations, packCourses, packTabs, readCourses, tabFromUrl, MAX_VARIATIONS } from '@/features/packs/pack-tabs'
import { findingCounts, notRead } from '@/features/security/security'
import type { CommunityPack } from '@/features/community/data'
import { CURATED_PROFILES, profileOfTheme } from '@/features/profiles/data'
import { generateMetadata, generateStaticParams, dynamicParams } from '@/app/(site)/packs/[id]/page'
import { EN, PT, Providers } from './support'

const realConfig = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'data/config.json'), 'utf8'))
const HELP = 'https://ajuda.example.com/packs'
const withHelp = (url: unknown) => buildPublicConfig({ ...realConfig, help: { url } })
const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent)
const selected = () => screen.getByRole('tab', { selected: true })
const itemsOf = (p: Pack) => p.mods.flatMap((id) => itemById(id) ?? [])
const at = (path: string) => history.replaceState(null, '', path)

// Packs picked from the catalog by what the test needs, so a catalog change does not break the test by itself.
const WITH_VIDEOS = PACKS.find((p) => packVideos(p, itemsOf(p), 'pt').length > 0)!
const NO_VIDEOS = PACKS.find((p) => packVideos(p, itemsOf(p), 'pt').length === 0 && packVideos(p, itemsOf(p), 'en').length === 0)!
const AGENCIA = packById('agencia')!

function DrawerId() {
  return <output>{useDrawer().itemId || ''}</output>
}

afterEach(() => at('/'))

describe('pack page: header and tabs (R2, R9)', () => {
  it('the trail back to /packs, the name as h1, the tagline, the goal and the tabs with their own ids', () => {
    at(`/packs/${AGENCIA.id}`)
    render(<Providers><PackPage id={AGENCIA.id} /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: AGENCIA.name })).toBeTruthy()
    const trail = screen.getByRole('navigation', { name: 'Você está em' })
    expect(within(trail).getByRole('link', { name: 'Packs' }).getAttribute('href')).toBe('/packs')
    expect(within(trail).getByText(AGENCIA.name).getAttribute('aria-current')).toBe('page')
    expect(screen.getByText(AGENCIA.pitch!)).toBeTruthy()
    expect(screen.getByText(AGENCIA.goal)).toBeTruthy()
    expect(screen.getByRole('tablist', { name: 'Seções do pack' })).toBeTruthy()
    expect(selected().textContent).toBe('Instalar')
    expect(selected().id).toBe('pk-tab-install')
    const panel = screen.getByRole('tabpanel', { name: 'Instalar' })
    expect(panel.id).toBe('pk-panel')
    expect(panel.getAttribute('tabindex')).toBe('0')
    expect(selected().getAttribute('aria-controls')).toBe('pk-panel')
  })

  it('the day the pack entered the catalog, under the goal (catalog-added-date.md R6, R9)', () => {
    render(<Providers><PackPage id={AGENCIA.id} /></Providers>)
    expect(AGENCIA.added).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(screen.getByText(`No catálogo desde ${longDate(AGENCIA.added!, 'pt')}.`)).toBeTruthy()
  })

  it('the cover the build chose, or /og.png without one, in the header above the name, with an empty alt (pack-cover.md R3)', () => {
    at(`/packs/${AGENCIA.id}`)
    const { container } = render(<Providers><PackPage id={AGENCIA.id} /></Providers>)
    const covers = container.querySelectorAll('header img[data-cover]')
    expect(covers).toHaveLength(1)
    const cover = covers[0]!
    expect(cover.getAttribute('src')).toBe(AGENCIA.cover ?? '/og.png')
    expect(cover.getAttribute('alt')).toBe('')
    expect(cover.getAttribute('width')).toBe('1200')
    expect(cover.getAttribute('height')).toBe('630')
    // At the top of the page it loads at once: only the card waits for the screen (R5).
    expect(cover.hasAttribute('loading')).toBe(false)
    expect(cover.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('"Instalar": each item with its type and level, opening its drawer; the verdict and the main button', () => {
    at(`/packs/${AGENCIA.id}`)
    render(<Providers><PackPage id={AGENCIA.id} /><DrawerId /></Providers>)
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getByRole('heading', { level: 2, name: 'O que vem no pack' })).toBeTruthy()
    for (const m of itemsOf(AGENCIA)) {
      const button = within(panel).getByRole('button', { name: PT.name(m) })
      expect(button.closest('li')!.textContent).toContain(`${PT.kindL(m.kind)} · ${PT.lvlL(m.lvl)}`)
    }
    expect((['ok', 'slow', 'no', 'none'] as const).some((k) => panel.textContent!.includes(PT.t(`pk.${k}`)))).toBe(true)
    const first = itemsOf(AGENCIA)[0]
    fireEvent.click(within(panel).getByRole('button', { name: PT.name(first) }))
    expect(document.querySelector('output')!.textContent).toBe(first.id)
    fireEvent.click(within(panel).getByRole('button', { name: 'Adicionar ao setup' }))
    expect(within(panel).getByText(PT.name(first)).closest('li')!.className).toMatch(/sel/)
  })

  it('"Instalar" without a preview: no "Ainda sem prévia" box, next to the real example or anywhere (preview-and-videos.md R8)', () => {
    expect(AGENCIA.preview).toBeUndefined()
    at(`/packs/${AGENCIA.id}`)
    render(<Providers><PackPage id={AGENCIA.id} /></Providers>)
    const panel = screen.getByRole('tabpanel')
    expect(panel.textContent).toContain('Exemplo feito com este pack')
    expect(panel.textContent).not.toMatch(/Ainda sem prévia|Instala \d+ itens/)
    expect(panel.querySelector('#pk-preview')).toBeNull()
  })

  it('"Instalar" keeps the add button as the main one and, with the agent published, the one-click links (R2)', () => {
    const withAgent = buildPublicConfig({ ...realConfig, app: { versao: '3.2.0', agente: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) } } })
    // The one-click links are the manager row of "Instalar na sua IA" (site/install-with-ai.md R3).
    act(() => changeState((e) => ({ ...e, ia: 'gerenciador' })))
    at(`/packs/${AGENCIA.id}`)
    render(<Providers config={withAgent}><PackPage id={AGENCIA.id} /></Providers>)
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).getByRole('button', { name: 'Adicionar ao setup' }).className).toMatch(/pri/)
    expect(within(panel).getByRole('button', { name: /Instalar com um clique/ })).toBeTruthy()
    expect(within(panel).getByRole('button', { name: /Como instalar/ })).toBeTruthy()
    // The page is where the card's "Instalar" goes: it has no link to itself.
    expect(within(panel).queryByRole('link', { name: /^Instalar o pack/ })).toBeNull()
  })

  it('in English: the name, the tabs and the texts from the pack en block', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><PackPage id={AGENCIA.id} /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: EN.tx(AGENCIA, 'name') })).toBeTruthy()
    expect(screen.getByRole('tablist', { name: 'Pack sections' })).toBeTruthy()
    expect(tabNames()[0]).toBe('Install')
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  })

  it('an id outside the catalog renders nothing', () => {
    const { container } = render(<Providers><PackPage id="nao-existe" /></Providers>)
    expect(container.textContent).toBe('')
  })
})

describe('the tabs with content (R4, R6, R7)', () => {
  it('"Aprender" shows with the pack videos and disappears with no video and no course', () => {
    expect(packTabs({ videos: 0, courses: 0, helpUrl: '', community: 0 })).toEqual(['install', 'security'])
    expect(packTabs({ videos: 0, courses: 1, helpUrl: '', community: 1 })).toEqual(['install', 'security', 'learn', 'community'])
    const { unmount } = render(<Providers><PackPage id={WITH_VIDEOS.id} /></Providers>)
    expect(tabNames()).toEqual(['Instalar', ...(profileOfTheme(WITH_VIDEOS.theme) ? ['Modo'] : []), 'Segurança', 'Aprender'])
    fireEvent.click(screen.getByRole('tab', { name: 'Aprender' }))
    expect(screen.getByRole('heading', { level: 2, name: PT.t('vd.h') })).toBeTruthy()
    unmount()
    expect(NO_VIDEOS).toBeTruthy()
    render(<Providers><PackPage id={NO_VIDEOS.id} /></Providers>)
    expect(tabNames()).toEqual(['Instalar', 'Segurança'])
  })

  it('"Ajuda" only with an https help.url; it shows the text and the link in another tab', () => {
    for (const url of ['', 'http://ajuda.example.com', 'ajuda.example.com', 'javascript:alert(1)']) {
      expect(withHelp(url).help.url).toBe('')
      const { unmount } = render(<Providers config={withHelp(url)}><PackPage id={NO_VIDEOS.id} /></Providers>)
      expect(screen.queryByRole('tab', { name: 'Ajuda' })).toBeNull()
      unmount()
    }
    expect(buildPublicConfig(realConfig).help.url).toBe('')
    render(<Providers config={withHelp(HELP)}><PackPage id={NO_VIDEOS.id} /></Providers>)
    expect(tabNames()).toEqual(['Instalar', 'Segurança', 'Ajuda'])
    fireEvent.click(screen.getByRole('tab', { name: 'Ajuda' }))
    const link = screen.getByRole('link', { name: 'Abrir a página de ajuda' })
    expect(link.getAttribute('href')).toBe(HELP)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
  })

  it('"Modo": the curated profile for the theme of the pack, with its card, command and link; no profile, no tab (R13)', () => {
    expect(packTabs({ videos: 0, courses: 0, helpUrl: '', community: 0, mode: true })).toEqual(['install', 'mode', 'security'])
    expect(profileOfTheme('design')?.id).toBe('web-curated')
    expect(profileOfTheme('midia')?.task).toBe('video')
    expect(profileOfTheme('jogos')?.task).toBe('games')
    expect(profileOfTheme('terminal')).toBeNull()
    expect(profileOfTheme('design', CURATED_PROFILES.filter((p) => p.task !== 'web'))).toBeNull()
    const { unmount } = render(<Providers><PackPage id={AGENCIA.id} /></Providers>)
    fireEvent.click(screen.getByRole('tab', { name: 'Modo' }))
    const panel = screen.getByRole('tabpanel', { name: 'Modo' })
    expect(within(panel).getByRole('heading', { level: 2, name: 'O que fica ligado' })).toBeTruthy()
    expect(within(panel).getByRole('heading', { level: 3, name: 'Sites e apps web' })).toBeTruthy()
    expect((within(panel).getAllByRole('textbox')[0] as HTMLTextAreaElement).value).toMatch(/^npx specialist-agent profile import SAP-/)
    expect(within(panel).getByRole('link', { name: 'Ver os perfis de Web' }).getAttribute('href')).toBe('/profiles?task=web')
    expect(location.search).toBe('?tab=mode')
    unmount()
    const plain = PACKS.find((p) => !profileOfTheme(p.theme))!
    render(<Providers><PackPage id={plain.id} /></Providers>)
    expect(screen.queryByRole('tab', { name: 'Modo' })).toBeNull()
  })

  it('"Comunidade" shows only with a variation: with none (the data today) the tab is not there', () => {
    render(<Providers><PackPage id={AGENCIA.id} /></Providers>)
    expect(screen.queryByRole('tab', { name: 'Comunidade' })).toBeNull()
  })

  it('community variations: only packs with every item, newest first, up to 6', () => {
    const cp = (n: number, itens: string[], criadoEm: string): CommunityPack => ({ numero: n, titulo: `P${n}`, autor: { login: '', avatar: '' }, url: `https://github.com/o/r/issues/${n}`, criadoEm, itens })
    const all = AGENCIA.mods
    const list = [
      cp(1, [...all, 'superpowers'], '2026-10-01T00:00:00Z'),
      cp(2, all.slice(1), '2026-12-01T00:00:00Z'),
      ...[3, 4, 5, 6, 7, 8].map((n) => cp(n, [...all], `2026-11-0${n}T00:00:00Z`)),
      cp(9, [...all], ''),
    ]
    const out = communityVariations(AGENCIA, list)
    expect(out.length).toBe(MAX_VARIATIONS)
    expect(out.map((p) => p.numero)).toEqual([8, 7, 6, 5, 4, 3])
    expect(communityVariations(AGENCIA, list, 20).map((p) => p.numero)).toEqual([8, 7, 6, 5, 4, 3, 1, 9])
    expect(communityVariations({ mods: [] }, list)).toEqual([])
  })

  it('courses by packs[]: only the open courses that cite the pack, with their texts', () => {
    const courses = readCourses({ cursos: [
      { id: 'a', status: 'aberto', titulo: 'Curso A', subtitulo: 'Sub', nivel: 'Iniciante', en: { titulo: 'Course A' }, packs: ['agencia', 'dev'] },
      { id: 'b', status: 'aberto', titulo: 'Curso B', packs: ['dev'] },
      { id: 'c', status: 'em-breve', titulo: 'Curso C', packs: ['dev'] },
      { id: 'd', titulo: '' },
    ] })
    expect(courses.map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(packCourses('agencia', courses).map((c) => c.id)).toEqual(['a'])
    // A course not open yet does not show: only /support announces what is not open (site/support.md R4).
    expect(packCourses('dev', courses).map((c) => c.id)).toEqual(['a', 'b'])
    expect(packCourses('canal', courses)).toEqual([])
    expect(courses[0].en?.titulo).toBe('Course A')
  })

  it('"Aprender" lists the open courses with title, subtitle and level, in English when the course has them', () => {
    const courses = readCourses({ cursos: [
      { id: 'a', status: 'aberto', titulo: 'Curso A', subtitulo: 'Do zero', nivel: 'Iniciante', en: { titulo: 'Course A', nivel: 'Beginner' }, packs: [NO_VIDEOS.id] },
      { id: 'c', status: 'em-breve', titulo: 'Curso C', packs: [NO_VIDEOS.id] },
    ] })
    at(`/packs/${NO_VIDEOS.id}?tab=learn`)
    const { unmount } = render(<Providers><PackPage id={NO_VIDEOS.id} courses={courses} /></Providers>)
    expect(tabNames()).toEqual(['Instalar', 'Segurança', 'Aprender'])
    let panel = screen.getByRole('tabpanel', { name: 'Aprender' })
    expect(within(panel).getByRole('heading', { level: 2, name: 'Cursos' })).toBeTruthy()
    let list = within(panel).getAllByRole('listitem')
    expect(list.length).toBe(1)
    expect(list[0].textContent).toBe('Curso ADo zeroIniciante')
    unmount()
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><PackPage id={NO_VIDEOS.id} courses={courses} /></Providers>)
    panel = screen.getByRole('tabpanel', { name: 'Learn' })
    list = within(panel).getAllByRole('listitem')
    // The subtitle has no English text, so the Portuguese one stays.
    expect(list[0].textContent).toBe('Course ADo zeroBeginner')
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  })
})

describe('"Segurança" (R3)', () => {
  const fake = (security: Item['security']): Item => ({ ...itemById('superpowers')!, security })

  it('the effective seal, "Não lido" and the findings per level', () => {
    expect(notRead(fake({ level: 'ok', checkedAt: '2026-11-01' }))).toBe(false)
    expect(notRead(fake(undefined))).toBe(true)
    expect(notRead(fake({ level: 'ok', reading: { coverage: 'nenhuma' } }))).toBe(true)
    expect(notRead(fake({ level: 'ok', reading: { coverage: 'nenhuma' }, reviewed: { level: 'atencao' } }))).toBe(false)
    expect(notRead(fake({ level: 'ok', reading: { coverage: 'parcial' } }))).toBe(false)
    const counts = findingCounts(fake({ level: 'risco', findings: [{ id: 'a', level: 'risco' }, { id: 'b', level: 'atencao' }, { id: 'c', level: 'atencao' }, { id: 'd', level: 'info' }] }))
    expect(counts).toEqual({ risco: 1, atencao: 2, info: 1 })
  })

  it('one line per item that opens its drawer, with the seal, the date, the version and the counts', () => {
    at(`/packs/${AGENCIA.id}?tab=security`)
    render(<Providers><PackPage id={AGENCIA.id} /><DrawerId /></Providers>)
    expect(selected().textContent).toBe('Segurança')
    const panel = screen.getByRole('tabpanel', { name: 'Segurança' })
    const lines = within(panel).getAllByRole('listitem')
    const items = itemsOf(AGENCIA)
    expect(lines.length).toBe(items.length)
    const first = items[0]
    const line = within(lines[0]).getByRole('button')
    expect(line.textContent).toContain(PT.name(first))
    if (!notRead(first)) {
      expect(line.textContent).toMatch(/Analisado|Revise antes|Risco/)
      expect(line.textContent).toMatch(/Analisado em|Nenhum achado|Atenção|Bom saber|Risco/)
    }
    fireEvent.click(line)
    expect(document.querySelector('output')!.textContent).toBe(first.id)
  })

  const lineOf = (item: Item) => {
    const { container, unmount } = render(<Providers><ul><SecurityLine item={item} /></ul></Providers>)
    const text = container.querySelector('button')!.textContent!
    unmount()
    return text
  }

  it('a fixed item: the review over security.level, the date, the short commit and the count per level', () => {
    const d = PT.data('2026-11-02')
    const reviewed = lineOf(fake({
      level: 'ok',
      reviewed: { level: 'atencao' },
      checkedAt: '2026-11-02',
      commit: 'abc1234def5678',
      findings: [{ id: 'a', level: 'atencao' }, { id: 'b', level: 'atencao' }, { id: 'c', level: 'info' }],
    }))
    // security.level says "ok", but the curation review sets the seal.
    expect(reviewed).toContain('Revise antes')
    expect(reviewed).toContain(PT.t('security.whenV', { d, v: 'abc1234' }))
    expect(reviewed).toContain('no commit abc1234')
    expect(reviewed).toContain('Atenção: 2 · Bom saber: 1')
    expect(reviewed).not.toContain('Risco')
    const clean = lineOf(fake({ level: 'ok', checkedAt: '2026-11-02' }))
    expect(clean).toContain('Analisado')
    expect(clean).toContain(PT.t('security.when', { d }))
    expect(clean).not.toContain('no commit')
    expect(clean).toContain('Nenhum achado')
  })

  it('the label of the drawer next to the date, with its tooltip: none for risco nor for "Não lido" (security-phase-2 R13)', () => {
    const labelIn = (security: Item['security']) => {
      const { container, unmount } = render(<Providers><ul><SecurityLine item={fake(security)} /></ul></Providers>)
      const pill = container.querySelector('[data-label]')
      const out = { label: pill?.getAttribute('data-label') ?? null, text: pill?.textContent ?? '', tip: pill?.getAttribute('title') ?? '' }
      unmount()
      return out
    }
    const base = { level: 'ok', checkedAt: '2026-11-02', checks: [{ id: 'conteudo', ok: true }] }
    expect(labelIn(base as Item['security'])).toEqual({ label: 'analisado', text: PT.t('security.label.analisado'), tip: PT.t('security.labelTip.analisado') })
    expect(labelIn({ ...base, reviewed: { level: 'ok', blocked: true } } as Item['security']).label).toBe('bloqueado')
    expect(labelIn({ ...base, level: 'risco' } as Item['security']).label).toBeNull()
    expect(labelIn(undefined).label).toBeNull()
    expect(labelIn({ ...base, reading: { coverage: 'nenhuma' } } as Item['security']).label).toBeNull()
  })

  it('an item with no seal, or with no code read and no review, shows "Não lido" and no counts', () => {
    for (const security of [undefined, { level: 'ok', checkedAt: '2026-11-02', reading: { coverage: 'nenhuma' }, findings: [{ id: 'a', level: 'atencao' }] }] as Item['security'][]) {
      const text = lineOf(fake(security))
      expect(text).toContain('Não lido')
      expect(text).toContain(PT.t('pp.notReadNote'))
      expect(text).not.toMatch(/Analisado|Atenção|Nenhum achado/)
    }
  })
})

describe('the tab in ?tab= (R8) and the keyboard (R9)', () => {
  it('an unknown value or a tab with no content opens "Instalar"', () => {
    expect(tabFromUrl('?tab=xyz', ['install', 'security'])).toBe('install')
    expect(tabFromUrl('?tab=help', ['install', 'security', 'community'])).toBe('install')
    expect(tabFromUrl('?aba=seguranca', ['install', 'security'])).toBe('install')
    expect(tabFromUrl('?tab=community&lang=en', ['install', 'security', 'community'])).toBe('community')
    at(`/packs/${NO_VIDEOS.id}?tab=help`)
    const { unmount } = render(<Providers><PackPage id={NO_VIDEOS.id} /></Providers>)
    expect(selected().textContent).toBe('Instalar')
    unmount()
    at(`/packs/${NO_VIDEOS.id}?tab=learn`)
    render(<Providers><PackPage id={NO_VIDEOS.id} /></Providers>)
    expect(selected().textContent).toBe('Instalar')
  })

  it('a valid value opens its tab; switching writes ?tab= with replaceState and keeps the other parameters', () => {
    at(`/packs/${AGENCIA.id}?lang=pt&tab=security`)
    const length = history.length
    render(<Providers config={withHelp(HELP)}><PackPage id={AGENCIA.id} /></Providers>)
    expect(selected().textContent).toBe('Segurança')
    fireEvent.click(screen.getByRole('tab', { name: 'Ajuda' }))
    expect(location.search).toBe('?lang=pt&tab=help')
    fireEvent.click(screen.getByRole('tab', { name: 'Instalar' }))
    expect(location.search).toBe('?lang=pt')
    expect(history.length).toBe(length)
  })

  it('the arrows, Home and End switch tabs and move the focus; the panel takes its name from the tab', () => {
    render(<Providers config={withHelp(HELP)}><PackPage id={NO_VIDEOS.id} /></Providers>)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1'])
    fireEvent.keyDown(selected(), { key: 'ArrowRight' })
    expect(selected().textContent).toBe('Segurança')
    expect(document.activeElement).toBe(selected())
    expect(screen.getByRole('tabpanel', { name: 'Segurança' })).toBeTruthy()
    expect(location.search).toBe('?tab=security')
    fireEvent.keyDown(selected(), { key: 'End' })
    expect(selected().textContent).toBe('Ajuda')
    fireEvent.keyDown(selected(), { key: 'ArrowRight' })
    expect(selected().textContent).toBe('Instalar')
    fireEvent.keyDown(selected(), { key: 'ArrowLeft' })
    expect(selected().textContent).toBe('Ajuda')
    fireEvent.keyDown(selected(), { key: 'Home' })
    expect(selected().textContent).toBe('Instalar')
    expect(location.search).toBe('')
  })
})

describe('the card\'s two buttons (R10, packs.md R8, R11)', () => {
  it('"Instalar" goes to /packs/<id>, with the pack name in its accessible name; "Adicionar ao setup" comes second', () => {
    render(<Providers><PackCard pack={AGENCIA} /></Providers>)
    const card = document.getElementById(`pack-${AGENCIA.id}`)!
    const install = within(card).getByRole('link', { name: `Instalar o pack ${AGENCIA.name}` })
    expect(install.getAttribute('href')).toBe(`/packs/${AGENCIA.id}`)
    expect(install.textContent).toBe('Instalar')
    expect(install.className).toMatch(/pri/)
    const add = within(card).getByRole('button', { name: 'Adicionar ao setup' })
    expect(add.className).not.toMatch(/pri/)
    // One action row, in this order: the main link, then the add button.
    expect(install.parentElement).toBe(add.parentElement)
    expect(install.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(card).queryByRole('link', { name: /Ver o pack/ })).toBeNull()
    fireEvent.click(add)
    for (const m of itemsOf(AGENCIA)) expect(within(card).getByText(PT.name(m)).className).toMatch(/sel/)
  })

  it('in English: "Install" and "Add to setup"', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><PackCard pack={AGENCIA} /></Providers>)
    expect(screen.getByRole('link', { name: `Install the ${EN.tx(AGENCIA, 'name')} pack` }).textContent).toBe('Install')
    expect(screen.getByRole('button', { name: 'Add to setup' })).toBeTruthy()
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
  })

  it('with some installed, "Adicionar os N que faltam"; with all installed, "Tudo instalado" and still "Instalar"', () => {
    const [first, ...rest] = itemsOf(AGENCIA)
    act(() => changeState((e) => ({ ...e, have: [first!.id] })))
    const { unmount } = render(<Providers><PackCard pack={AGENCIA} /></Providers>)
    expect(screen.getByRole('button', { name: rest.length === 1 ? 'Adicionar o que falta' : `Adicionar os ${rest.length} que faltam` })).toBeTruthy()
    unmount()
    act(() => changeState((e) => ({ ...e, have: itemsOf(AGENCIA).map((m) => m.id) })))
    render(<Providers><PackCard pack={AGENCIA} /></Providers>)
    expect(screen.getByText('Tudo instalado')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Adicionar/ })).toBeNull()
    expect(screen.getByRole('link', { name: `Instalar o pack ${AGENCIA.name}` })).toBeTruthy()
    act(() => changeState((e) => ({ ...e, have: [] })))
  })
})

describe('routes, metadata and texts (R1, R11, R12)', () => {
  it('one static page per pack, with no other id', () => {
    expect(dynamicParams).toBe(false)
    expect(generateStaticParams()).toEqual(PACKS.map((p) => ({ id: p.id })))
  })

  it('the metadata: name, tagline, canonical, alternates and the cover as the share image (pack-cover.md R4)', async () => {
    const m = await generateMetadata({ params: Promise.resolve({ id: AGENCIA.id }) })
    // In English like the HTML: the pack's en block, falling back to Portuguese (site/language.md R10).
    const name = EN.tx(AGENCIA, 'name')
    const pitch = EN.tx(AGENCIA, 'pitch')
    expect(m.title).toBe(name)
    expect(m.description).toBe(pitch)
    expect(m.openGraph).toMatchObject({ title: `${name} · Specialist Agent`, description: pitch, images: [AGENCIA.cover ?? '/og.png'], locale: 'en_US' })
    if (realConfig.marca.url) expect(m.alternates?.canonical).toBe(`/packs/${AGENCIA.id}`)
    expect(await generateMetadata({ params: Promise.resolve({ id: 'nao-existe' }) })).toEqual({})
  })

  it('the tab title follows the language', () => {
    expect(titleOf(`/packs/${AGENCIA.id}`, PT, 'Specialist Agent')).toBe(`${AGENCIA.name} · Specialist Agent`)
    expect(titleOf(`/packs/${AGENCIA.id}/`, EN, 'Specialist Agent')).toBe(`${EN.tx(AGENCIA, 'name')} · Specialist Agent`)
    expect(titleOf('/packs/nao-existe', PT, 'Specialist Agent')).toBe('Specialist Agent')
  })

  it('every new text in Portuguese and English, without "seguro", "segura", "safe" or "secure"', () => {
    const keys = Object.keys(TEXTS).filter((k) => k.startsWith('pp.'))
    expect(keys.length).toBeGreaterThan(15)
    for (const k of keys) {
      const [pt, en] = TEXTS[k as keyof typeof TEXTS] as readonly [string, string]
      expect(pt.trim(), k).not.toBe('')
      expect(en.trim(), k).not.toBe('')
      expect(`${pt} ${en}`, k).not.toMatch(/segur[oa]\b|\bsafe\b|\bsecure\b/i)
    }
  })
})
