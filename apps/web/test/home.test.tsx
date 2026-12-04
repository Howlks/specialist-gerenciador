import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { filterEntries, fromParams } from '@specialist-agent/core/filters'
import { STAR_THRESHOLD } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { PAGES } from '@/lib/pages'
import { ITEM_ENTRIES } from '@/features/explore/filters'
import { winMcp } from '@/features/installer/common'
import { AI_TARGETS } from '@/features/home/AiStrip'
import { AskYourAi, CONNECT_COMMAND } from '@/features/home/AskYourAi'
import { Faq, QUESTIONS } from '@/features/home/Faq'
import { Highlights, TABS } from '@/features/home/Highlights'
import { Providers } from './support'

const params = (href: string) => fromParams(new URLSearchParams(href.split('?')[1] || ''))

describe('home: works with', () => {
  it('each AI opens Explore filtered by it, with the count Explore shows', () => {
    expect(AI_TARGETS.map((a) => a.id)).toContain('claude-code')
    for (const a of AI_TARGETS) {
      const f = params(a.href)
      expect(f.f).toEqual({ target: [a.id] })
      expect(a.count).toBe(filterEntries(ITEM_ENTRIES, f, { now: 0, starThreshold: STAR_THRESHOLD }).list.length)
    }
  })
})

describe('home: highlights', () => {
  it('six per tab: the most starred, the new ones above the star threshold and the mods, each with its Explore link', () => {
    const tab = Object.fromEntries(TABS.map((t) => [t.id, t]))
    for (const t of TABS) expect(t.items.length).toBeLessThanOrEqual(6)
    const stars = tab.top!.items.map((m) => m.gh.estrelas)
    expect(stars).toEqual([...stars].sort((a, b) => b - a))
    expect(tab.new!.items.every((m) => m.gh.estrelas >= STAR_THRESHOLD)).toBe(true)
    expect(tab.mods!.items.every((m) => m.kind === 'mod')).toBe(true)
    expect(params(tab.new!.href).order).toBe('newest')
    expect(params(tab.mods!.href)).toMatchObject({ f: { kind: ['mod'] }, newProjects: true })
  })
  it('tabs switch with a click and with the arrow keys, and the link follows the tab', () => {
    render(<Providers><Highlights /></Providers>)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    fireEvent.click(tabs[2]!)
    expect(screen.getAllByRole('tab')[2]!.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('link', { name: 'Ver todos os mods' }).getAttribute('href')).toBe(TABS[2]!.href)
    fireEvent.keyDown(screen.getAllByRole('tab')[2]!, { key: 'ArrowRight' })
    expect(screen.getAllByRole('tab')[0]!.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(screen.getAllByRole('tab')[0])
  })
})

describe('home: ask your AI', () => {
  it('only with version 3 of the CLI on npm', () => {
    const { container } = render(<Providers><AskYourAi /></Providers>)
    expect(container.textContent).toBe('')
  })
  it('shows the connector command (with cmd /c on Windows) and six requests to copy', () => {
    render(<Providers config={buildPublicConfig({}, { versao: '3.2.0' })}><AskYourAi /></Providers>)
    expect(CONNECT_COMMAND).toMatch(/^claude mcp add --scope user specialist-agent -- npx -y specialist-agent mcp$/)
    expect(winMcp(CONNECT_COMMAND)).toContain('-- cmd /c npx -y specialist-agent mcp')
    expect(screen.getAllByRole('button', { name: /^Copiar o pedido/ })).toHaveLength(6)
    expect(screen.getByRole('button', { name: 'Copiar o comando que liga o especialista' })).toBeTruthy()
  })
})

describe('home: questions', () => {
  it('every link goes to a site page or a legal page that exists', () => {
    for (const q of QUESTIONS) {
      if (q.link?.legal) expect(Object.keys(PAGES)).toContain(q.link.legal)
      if (q.link?.href) expect(q.link.href).toMatch(/^\/(support|how-it-works|explore)$/)
    }
    render(<Providers><Faq /></Providers>)
    expect(screen.getByText('É grátis?')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Política de privacidade' }).getAttribute('href')).toBe('/pt/privacy')
  })
})
