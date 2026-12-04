import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { filterEntries, fromParams } from '@specialist-agent/core/filters'
import { STAR_THRESHOLD, packById } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { PAGES } from '@/lib/pages'
import { ITEM_ENTRIES } from '@/features/explore/filters'
import { winMcp } from '@/features/installer/common'
import { AI_TARGETS } from '@/features/home/AiStrip'
import { AskYourAi, CONNECT_COMMAND } from '@/features/home/AskYourAi'
import { BROWSE_CATEGORIES, Browse } from '@/features/home/Browse'
import { Faq, QUESTIONS } from '@/features/home/Faq'
import { Highlights, TABS } from '@/features/home/Highlights'
import { Steps } from '@/features/home/Steps'
import { HeroDemo } from '@/features/home/demo/HeroDemo'
import { DEMO_MEDIA } from '@/features/home/demo/media'
import { SCENARIOS, TOOLS, buildScript, exampleVerdicts, timeline } from '@/features/home/demo/scenarios'
import { EN, PT, Providers } from './support'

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
  it('six requests to copy; the connector command is in the third step', () => {
    const { container } = render(<Providers config={buildPublicConfig({}, { versao: '3.2.0' })}><AskYourAi /></Providers>)
    expect(screen.getAllByRole('button', { name: /^Copiar o pedido/ })).toHaveLength(6)
    expect(container.textContent).not.toContain('claude mcp add')
  })
})

const AGENT = { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) }

describe('home: example conversation', () => {
  it('each scenario is a catalog pack, and the lines come from it: pack name, item names and counts', () => {
    expect(SCENARIOS.map((x) => x.pack)).toEqual(['agencia', 'dublagem', 'jogos-godot', 'imagem'])
    for (const x of SCENARIOS) {
      const pack = packById(x.pack)!
      expect(pack, x.pack).toBeTruthy()
      const n = pack.mods.length
      const pt = buildScript(x, PT)
      expect(pt.items.map((m) => m.id)).toEqual(pack.mods)
      expect(pt.calls.map((c) => c.tool)).toEqual([...TOOLS])
      expect(pt.calls[0]!.result).toBe(`Pack “${pack.name}” · ${n} itens`)
      expect(pt.calls[1]!.result).toMatch(/^PC de exemplo \(NVIDIA 8 GB, 16 GB de RAM\): /)
      for (const m of pt.items) expect(pt.calls[2]!.result).toContain(m.name)
      expect(pt.calls[2]!.result).toContain('nada roda sem você confirmar')
      expect(pt.calls[3]!.result).toContain(`${n} instalados`)
      const v = exampleVerdicts(pt.items)
      expect(v.ok + v.slow + v.no).toBe(n)
      if (v.ok === n) expect(pt.calls[1]!.result).toContain(`os ${n} rodam bem`)
      expect(buildScript(x, EN).calls[0]!.result).toBe(`Pack “${pack.en?.name || pack.name}” · ${n} items`)
      expect(DEMO_MEDIA[x.id].webm).toMatch(/^\/demo\/[\w-]+\.webm$/)
      expect(existsSync(join(__dirname, '..', 'public', DEMO_MEDIA[x.id].webm))).toBe(true)
      expect(existsSync(join(__dirname, '..', 'public', DEMO_MEDIA[x.id].mp4))).toBe(true)
      expect(existsSync(join(__dirname, '..', 'public', DEMO_MEDIA[x.id].poster))).toBe(true)
    }
  })
  it('scenario and AI tabs: click, arrow keys (wrapping), Home and End; one panel labelled by both', () => {
    render(<Providers><HeroDemo /></Providers>)
    const [scenarios, ais] = screen.getAllByRole('tablist')
    const st = () => within(scenarios!).getAllByRole('tab')
    const at = () => within(ais!).getAllByRole('tab')
    expect(st().map((t) => t.textContent)).toEqual(['Site 3D', 'Vídeo dublado', 'Jogo na Godot', 'IA no seu PC'])
    expect(at().map((t) => t.textContent)).toEqual(['Claude Code', 'Cursor', 'Codex'])
    expect(st().map((t) => t.tabIndex)).toEqual([0, -1, -1, -1])
    fireEvent.keyDown(st()[0]!, { key: 'ArrowLeft' })
    expect(st()[3]!.getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(st()[3])
    fireEvent.keyDown(st()[3]!, { key: 'Home' })
    expect(st()[0]!.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(st()[0]!, { key: 'End' })
    expect(st()[3]!.getAttribute('aria-selected')).toBe('true')
    fireEvent.click(st()[1]!)
    const panel = screen.getByRole('tabpanel')
    expect(panel.querySelector('ol[data-active]')!.textContent).toContain('Quero dublar os meus vídeos')
    fireEvent.click(at()[2]!)
    expect(panel.getAttribute('data-look')).toBe('chat')
    expect(panel.getAttribute('aria-labelledby')).toBe('demo-s-dub demo-ai-codex')
    expect(panel.textContent).toContain('Codex')
    fireEvent.keyDown(at()[2]!, { key: 'ArrowRight' })
    expect(panel.getAttribute('data-look')).toBe('terminal')
    expect(document.activeElement).toBe(at()[0])
  })
  it('plays while visible: types the request, then each call; the pointer on it pauses the autoplay', () => {
    vi.useFakeTimers()
    try {
      const { container } = render(<Providers><HeroDemo /></Providers>)
      const tl = timeline(buildScript(SCENARIOS[0]!, PT))
      const active = () => container.querySelector('ol[data-active]')!
      const states = () => [...active().querySelectorAll('[data-state]')].map((e) => e.getAttribute('data-state'))
      expect(states()).toEqual(['wait', 'wait', 'wait', 'wait', 'wait'])
      fireEvent.mouseEnter(screen.getByRole('tabpanel').parentElement!)
      act(() => vi.advanceTimersByTime(tl.calls[0]!.done + 200))
      expect(states()[0]).toBe('wait')
      fireEvent.mouseLeave(screen.getByRole('tabpanel').parentElement!)
      act(() => vi.advanceTimersByTime(tl.calls[0]!.done + 200))
      expect(states()[0]).toBe('done')
      expect(active().querySelector('p')!.textContent).toBe('Quero fazer um site 3D. O que eu instalo?')
    } finally {
      vi.useRealTimers()
    }
  })
  it('with reduce motion: the final state at once, no typing, the clip stopped on its poster with a play button', () => {
    const original = window.matchMedia
    window.matchMedia = (q: string) => ({ ...original(q), matches: q.includes('reduce') })
    try {
      render(<Providers><HeroDemo /></Providers>)
      const panel = screen.getByRole('tabpanel')
      const active = panel.querySelector('ol[data-active]')!
      expect(active.querySelector('p')!.textContent).toBe('Quero fazer um site 3D. O que eu instalo?')
      expect(active.querySelector('[data-caret]')).toBeNull()
      expect([...active.querySelectorAll('[data-state]')].map((e) => e.getAttribute('data-state'))).toEqual(['done', 'done', 'done', 'done', 'done'])
      const video = active.querySelector('video')!
      expect(video.getAttribute('poster')).toBe(DEMO_MEDIA['site-3d'].poster)
      expect(video.getAttribute('preload')).toBe('none')
      expect(video.hasAttribute('autoplay')).toBe(false)
      expect(within(panel).getByRole('button', { name: 'Reproduzir o vídeo' })).toBeTruthy()
      expect(active.textContent).toContain('ilustração do tipo de resultado')
    } finally {
      window.matchMedia = original
    }
  })
})

describe('home: browse block', () => {
  it('each category opens Explore filtered by it, with the count and the top projects Explore shows', () => {
    expect(BROWSE_CATEGORIES[0]!.id).toBe('all')
    for (const c of BROWSE_CATEGORIES) {
      const f = params(c.href)
      expect(f.f).toEqual(c.id === 'all' ? {} : { use: [c.id] })
      const list = filterEntries(ITEM_ENTRIES, f, { now: 0, starThreshold: STAR_THRESHOLD }).list
      expect(c.count).toBe(list.length)
      expect(c.items.length).toBe(Math.min(6, c.count))
      for (const m of c.items) expect(list.some((e) => e.id === m.id)).toBe(true)
      const stars = c.items.map((m) => m.gh.estrelas)
      expect(stars).toEqual([...stars].sort((a, b) => b - a))
    }
  })
  it('the field says how it works; picking a category changes the list and the "Ver tudo" link', () => {
    render(<Providers><Browse /></Providers>)
    const how = screen.getByText('Como funciona: busca por palavras aqui no seu navegador. Não usa IA e o texto não sai do seu computador.')
    expect(screen.getByLabelText('O que você quer fazer com IA?').getAttribute('aria-describedby')).toBe(how.id)
    const video = BROWSE_CATEGORIES.find((c) => c.id === 'video')!
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Vídeo ${video.count}$`) }))
    expect(screen.getByRole('heading', { name: 'Populares em Vídeo' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ver tudo em Vídeo no Explorar' }).getAttribute('href')).toBe(video.href)
  })
})

describe('home: three steps', () => {
  it('install command (at #instalar, the manager update address), the PC and the connector command (cmd /c on Windows, at #connect)', () => {
    const { container } = render(<Providers config={buildPublicConfig({ app: { agente: AGENT } }, { versao: '3.2.0' })}><Steps /></Providers>)
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Passo 1: Instale o Specialist Agent',
      'Passo 2: Confira o seu PC',
      'Passo 3: Peça para a sua IA ou clique em instalar',
    ])
    expect(container.querySelector('#instalar')!.textContent).toMatch(/irm https:\/\/specialistagent\.com\.br\/install\.ps1 \| iex|curl -fsSL https:\/\/specialistagent\.com\.br\/install\.sh \| sh/)
    const connect = container.querySelector('#connect')!
    expect([CONNECT_COMMAND, winMcp(CONNECT_COMMAND)]).toContain(connect.querySelector('p:not(.note)')!.textContent)
    expect(winMcp(CONNECT_COMMAND)).toContain('-- cmd /c npx -y specialist-agent mcp')
    expect(within(connect as HTMLElement).getByRole('button', { name: 'Copiar o comando que liga o especialista' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ajustar meu PC' })).toBeTruthy()
  })
  it('without the CLI on npm, the third step only points to the packs', () => {
    const { container } = render(<Providers><Steps /></Providers>)
    expect(container.querySelector('#instalar')).toBeTruthy()
    expect(container.querySelector('#connect')!.textContent).not.toContain('claude mcp add')
    expect(within(container.querySelector('#connect') as HTMLElement).getByRole('link').getAttribute('href')).toBe('/packs')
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
