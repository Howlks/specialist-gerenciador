import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { filterEntries, fromParams } from '@specialist-agent/core/filters'
import { ITEMS, PACKS, STAR_THRESHOLD, packById, totalStars } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { shortNumber } from '@/lib/format'
import { PAGES } from '@/lib/pages'
import { changeState } from '@/lib/state'
import { ITEM_ENTRIES } from '@/features/explore/filters'
import { winMcp } from '@/features/installer/common'
import { AI_TARGETS } from '@/features/home/AiStrip'
import { AskYourAi, CONNECT_COMMAND } from '@/features/home/AskYourAi'
import { Faq, QUESTIONS } from '@/features/home/Faq'
import { HOME_PACKS, Home } from '@/features/home/Home'
import { Numbers } from '@/features/home/Numbers'
import { Steps } from '@/features/home/Steps'
import { HowItWorks } from '@/features/how-it-works/HowItWorks'
import { CtaBand } from '@/features/home/CtaBand'
import { HeroDemo } from '@/features/home/demo/HeroDemo'
import { EXAMPLES, exampleClip } from '@/features/examples/examples'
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

describe('home: the page (R20)', () => {
  it('the sections in order, and nothing of the catalog browse, the highlights, the one-click table, the requests or the community', () => {
    render(<Providers config={buildPublicConfig({}, { version: '3.2.0' })}><Home /></Providers>)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Em números',
      'Packs prontos',
      'Como funciona em 3 passos',
      'Por que confiar',
      'Perguntas frequentes',
      'Pronto para o seu primeiro pack?',
    ])
    expect(screen.queryByRole('tablist', { name: /Destaques/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Copiar o pedido/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Enviar meu pack' })).toBeNull()
  })
})

describe('home: numbers (R13)', () => {
  it('the projects, the GitHub stars, the 8 checks and the packs, from the catalog, with the heading for screen readers', () => {
    render(<Providers><Numbers /></Providers>)
    const band = screen.getByRole('region', { name: 'Em números' })
    expect(screen.getByRole('heading', { level: 2, name: 'Em números' }).className).toBe('sr')
    // The projects and the packs in full, as the hero counts them; the stars in the short form of the page language.
    expect(within(band).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      `${ITEMS.length} projetos de IA conhecidos do GitHub`,
      `${shortNumber(totalStars(), 'pt')} estrelas somadas no GitHub`,
      '8 verificações de segurança por projeto',
      `${PACKS.length} packs prontos, instalados de uma vez`,
    ])
  })
})

describe('home: packs (R14)', () => {
  it('the find-your-pack field, with the line that says how it works, and the first four packs of the catalog', () => {
    render(<Providers><Home /></Providers>)
    const section = screen.getByRole('region', { name: 'Packs prontos' })
    const how = within(section).getByText('Como funciona: busca por palavras aqui no seu navegador. Não usa IA e o texto não sai do seu computador.')
    expect(within(section).getByLabelText('O que você quer fazer com IA?').getAttribute('aria-describedby')).toBe(how.id)
    expect(HOME_PACKS).toBe(4)
    // One height: no example and no videos box, which only the first pack has (site/packs.md R8).
    expect(section.querySelector('details, a[href^="/examples/"]')).toBeNull()
    expect([...section.querySelectorAll('article[id^="pack-"]')].map((a) => a.id)).toEqual(PACKS.slice(0, HOME_PACKS).map((p) => `pack-${p.id}`))
    expect(within(section).getByRole('link', { name: 'Ver todos os packs' }).getAttribute('href')).toBe('/packs')
  })
  it('a theme chosen on /packs does not filter the home shelf', () => {
    act(() => changeState((e) => ({ ...e, theme: PACKS.at(-1)!.theme })))
    render(<Providers><Home /></Providers>)
    const section = screen.getByRole('region', { name: 'Packs prontos' })
    expect([...section.querySelectorAll('article[id^="pack-"]')].map((a) => a.id)).toEqual(PACKS.slice(0, HOME_PACKS).map((p) => `pack-${p.id}`))
  })
})

describe('how it works: ask your AI (R19)', () => {
  it('only with version 3 of the CLI on npm', () => {
    const { container } = render(<Providers><AskYourAi /></Providers>)
    expect(container.textContent).toBe('')
  })
  it('on "Como funciona", after the one-click table: six requests to copy; the connector command is in the home page third step', () => {
    render(<Providers config={buildPublicConfig({}, { version: '3.2.0' })}><HowItWorks /></Providers>)
    const section = screen.getByRole('region', { name: 'Peça direto para a sua IA' })
    const table = document.getElementById('comoUmClique')!
    expect(table.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(section).getAllByRole('button', { name: /^Copiar o pedido/ })).toHaveLength(6)
    expect(section.textContent).toContain('passo 3 da página inicial')
    expect(section.textContent).not.toContain('claude mcp add')
  })
})

describe('how it works: support banner (home-page.md R22)', () => {
  it('with a way to support set, the banner is on "Como funciona" and not on the home page', () => {
    const config = buildPublicConfig({ funding: { githubSponsors: 'x' } }, { version: '3.2.0' })
    const how = render(<Providers config={config}><HowItWorks /></Providers>)
    expect(screen.getByText('Gostou do Specialist Agent?')).toBeTruthy()
    how.unmount()
    render(<Providers config={config}><Home /></Providers>)
    expect(screen.queryByText('Gostou do Specialist Agent?')).toBeNull()
  })
})

const AGENT = { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) }

describe('home: example conversation', () => {
  it('each scenario is a real example and its catalog pack, and the lines come from the pack: name, items and counts', () => {
    expect(SCENARIOS.map((x) => x.id)).toEqual(EXAMPLES.map((x) => x.slug))
    for (const x of SCENARIOS) {
      const pack = packById(x.example.pack)!
      expect(pack, x.example.pack).toBeTruthy()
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
      expect(pt.next.length).toBeGreaterThan(20)
      expect(buildScript(x, EN).next).not.toBe(pt.next)
      // The steps after the second message are the real work of the example, in its order, in the page language.
      expect(pt.steps.map((s) => `${s.by}:${s.name}`)).toEqual(x.example.steps.map((s) => `${s.by}:${s.name}`))
      expect(pt.steps.map((s) => s.did)).toEqual(x.example.steps.map((s) => s.did[0]))
      expect(buildScript(x, EN).steps.map((s) => s.did)).toEqual(x.example.steps.map((s) => s.did[1]))
      const tl = timeline(pt)
      expect(tl.typed).toBeLessThan(tl.calls[0]!.start)
      expect(tl.calls.at(-1)!.done).toBeLessThan(tl.nextStart)
      expect(tl.nextTyped).toBeLessThan(tl.steps[0]!.start)
      expect(tl.steps.at(-1)!.done).toBeLessThan(tl.build)
      expect(tl.build).toBeLessThan(tl.media)
      expect(tl.media).toBeLessThan(tl.end)
    }
  })
  it('scenario and AI tabs: click, arrow keys (wrapping), Home and End; one panel labelled by both', () => {
    render(<Providers><HeroDemo /></Providers>)
    const [scenarios, ais] = screen.getAllByRole('tablist')
    const st = () => within(scenarios!).getAllByRole('tab')
    const at = () => within(ais!).getAllByRole('tab')
    expect(st().map((t) => t.textContent)).toEqual(['Site 3D', 'Jogo no navegador', 'Imagens com IA', 'App com banco'])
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
    expect(panel.querySelector('ol')!.textContent).toContain('Quero fazer um jogo 3D')
    fireEvent.click(at()[2]!)
    expect(panel.getAttribute('data-look')).toBe('chat')
    expect(panel.getAttribute('aria-labelledby')).toBe('demo-s-browser-game demo-ai-codex')
    expect(panel.textContent).toContain('Codex')
    fireEvent.keyDown(at()[2]!, { key: 'ArrowRight' })
    expect(panel.getAttribute('data-look')).toBe('terminal')
    expect(document.activeElement).toBe(at()[0])
  })
  it('plays while visible: the request, each call, the second message, then the result, which is never an empty box', () => {
    vi.useFakeTimers()
    try {
      const { container } = render(<Providers><HeroDemo /></Providers>)
      const tl = timeline(buildScript(SCENARIOS[0]!, PT))
      const list = () => container.querySelector('ol')!
      const resultOf = () => [...list().children].find((li) => li.querySelector('figure'))
      const calls = () => [...list().querySelectorAll('li[data-state]')].filter((e) => !e.querySelector('figure')).map((e) => e.getAttribute('data-state'))
      expect(calls()).toEqual([])
      expect(list().querySelector('figure')).toBeNull()
      fireEvent.mouseEnter(screen.getByRole('tabpanel').parentElement!)
      act(() => vi.advanceTimersByTime(tl.calls[0]!.done + 200))
      expect(calls()).toEqual([])
      fireEvent.mouseLeave(screen.getByRole('tabpanel').parentElement!)
      act(() => vi.advanceTimersByTime(tl.calls[0]!.done + 200))
      expect(calls()[0]).toBe('done')
      expect(list().querySelector('p')!.textContent).toBe('Quero um site 3D com cara de agência para o meu estúdio. O que eu instalo?')
      // Step by step to the end: the result exists only from its step, and always shows the real poster with a status.
      let t = tl.calls[0]!.done + 200
      let sawBuild = false
      while (t + 250 < tl.end) {
        act(() => vi.advanceTimersByTime(250))
        t += 250
        const result = resultOf()
        if (t < tl.build - 100) expect(result, `at ${t}`).toBeUndefined()
        if (!result) continue
        expect(result.querySelector('img')!.getAttribute('src')).toBe(exampleClip('3d-landing', 'pt').poster)
        const state = result.getAttribute('data-state')
        if (state === 'build') {
          sawBuild = true
          expect(result.textContent).toContain('Montando o resultado…')
        } else expect(result.textContent).toContain('Landing page com cena 3D')
      }
      expect(sawBuild).toBe(true)
      expect(resultOf()!.getAttribute('data-state')).toBe('ready')
      expect(list().textContent).toContain('Agora faz a landing page de um estúdio fictício')
      // The real work, in order, before the result: the four skills of the pack, then the browser check.
      const steps = [...list().querySelectorAll('li[data-step]')].map((e) => e.textContent)
      expect(steps).toHaveLength(5)
      expect(steps[0]).toContain('skill · frontend-design')
      expect(steps[3]).toContain('skill · impeccable')
      expect(steps[4]).toContain('mcp · chrome-devtools')
      const order = [...list().children]
      expect(order.indexOf(order.find((e) => e.hasAttribute('data-step'))!)).toBeLessThan(order.indexOf(resultOf()!))
    } finally {
      vi.useRealTimers()
    }
  })
  it('the window has a fixed height at every width and the conversation scrolls inside it, from the top on a new scenario', () => {
    const css = readFileSync(join(__dirname, '..', 'src', 'features', 'home', 'demo', 'HeroDemo.module.css'), 'utf8')
    expect(css).toMatch(/\.window\{[^}]*height:\d+px/)
    for (const w of [1100, 560]) expect(css).toMatch(new RegExp(`@media \\(max-width:${w}px\\)\\{\\.window\\{height:\\d+px\\}\\}`))
    expect(css).toMatch(/\.scroll\{[^}]*overflow-y:auto/)
    render(<Providers><HeroDemo /></Providers>)
    const scroll = screen.getByTestId('demo-scroll')
    expect(scroll.querySelector('ol')).toBeTruthy()
    scroll.scrollTop = 120
    fireEvent.click(within(screen.getAllByRole('tablist')[0]!).getAllByRole('tab')[2]!)
    expect(scroll.scrollTop).toBe(0)
  })
  it('with reduce motion: the final state at once, the clip stopped on its poster with a play button and an honest caption', () => {
    const original = window.matchMedia
    window.matchMedia = (q: string) => ({ ...original(q), matches: q.includes('reduce') })
    try {
      render(<Providers><HeroDemo /></Providers>)
      const panel = screen.getByRole('tabpanel')
      const list = panel.querySelector('ol')!
      expect(list.querySelector('p')!.textContent).toBe('Quero um site 3D com cara de agência para o meu estúdio. O que eu instalo?')
      expect(list.querySelector('[data-caret]')).toBeNull()
      // Four connector calls, the five steps of the real work, then the result.
      expect([...list.querySelectorAll('li[data-state]')].map((e) => e.getAttribute('data-state'))).toEqual([...Array<string>(9).fill('done'), 'ready'])
      const video = list.querySelector('video')!
      expect(video.getAttribute('poster')).toBe(exampleClip('3d-landing', 'pt').poster)
      expect(video.getAttribute('preload')).toBe('none')
      expect(video.hasAttribute('autoplay')).toBe(false)
      expect(within(panel).getByRole('button', { name: 'Reproduzir o vídeo' })).toBeTruthy()
      expect(list.textContent).toContain('Feito no Claude Code com Frontend Design, UI UX Pro Max, Skills do Emil Kowalski e Impeccable, deste pack.')
      expect(within(panel).getByRole('link', { name: 'Abrir o exemplo: Landing page com cena 3D' }).getAttribute('href')).toBe('/examples/3d-landing/?lang=pt')
      // "Como foi feito": the number of prompts and the date, to the panel of the example page.
      // Its name starts with the words on screen, so a voice command that says them reaches it.
      const how = within(panel).getByRole('link', { name: 'Como foi feito: Landing page com cena 3D. 1 pedido · 4 de dezembro de 2026' })
      expect(how.getAttribute('href')).toBe('/examples/3d-landing/?lang=pt#how-it-was-made')
      expect(how.hasAttribute('aria-label')).toBe(false)
    } finally {
      window.matchMedia = original
    }
  })
})

describe('home: three steps', () => {
  it('install command (at #instalar, the manager update address), the PC and the connector command (cmd /c on Windows, at #connect)', () => {
    const { container } = render(<Providers config={buildPublicConfig({ app: { agent: AGENT } }, { version: '3.2.0' })}><Steps /></Providers>)
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Passo 1: Instale o Specialist Agent',
      'Passo 2: Confira o seu PC',
      'Passo 3: Peça para a sua IA ou clique em instalar',
    ])
    expect(container.querySelector('#instalar')!.textContent).toMatch(/irm https:\/\/specialistagent\.com\.br\/install\.ps1 \| iex|curl -fsSL https:\/\/specialistagent\.com\.br\/install\.sh \| sh/)
    const connect = container.querySelector('#connect')!
    // Someone with only ChatGPT cannot run the command: the step leads to what works there.
    expect(within(connect as HTMLElement).getByRole('link', { name: 'Veja o que funciona no ChatGPT' }).getAttribute('href')).toBe('/explore?ai=chatgpt')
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

describe('home: closing band (R25)', () => {
  it('the logo cube is the still SVG first; the 3D code loads only near the screen, never with reduce motion, and without WebGL the still stays', async () => {
    const observed: Element[] = []
    let near: ((entries: { isIntersecting: boolean }[]) => void) | undefined
    class FakeObserver {
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
        near = cb
      }
      observe(el: Element) {
        observed.push(el)
      }
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const original = window.matchMedia
    try {
      window.matchMedia = (media: string) => ({ ...original(media), matches: media.includes('reduce') })
      const still = render(<Providers><CtaBand /></Providers>)
      const stillCube = still.container.querySelector('canvas')!.parentElement!
      expect(stillCube.getAttribute('aria-hidden')).toBe('true')
      expect(stillCube.querySelector('svg')).toBeTruthy()
      expect(observed).toHaveLength(0)
      still.unmount()

      window.matchMedia = original
      const { container } = render(<Providers><CtaBand /></Providers>)
      const cube = container.querySelector('canvas')!.parentElement!
      expect(observed).toEqual([cube])
      expect(getContext).not.toHaveBeenCalled()
      act(() => near?.([{ isIntersecting: true }]))
      await waitFor(() => expect(getContext).toHaveBeenCalledWith('webgl', expect.anything()))
      expect(cube.hasAttribute('data-live')).toBe(false)
      expect(cube.querySelector('svg')).toBeTruthy()
    } finally {
      window.matchMedia = original
      getContext.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('the heading, the two start buttons and the GitHub stars', () => {
    render(<Providers config={buildPublicConfig({}, {}, { repo: 'Howlks/specialist-gerenciador', stars: 300, forks: 1 })}><CtaBand /></Providers>)
    expect(screen.getByRole('region', { name: 'Pronto para o seu primeiro pack?' })).toBeTruthy()
    const gh = screen.getByRole('link', { name: 'Dar estrela no GitHub: Specialist Agent, 300 estrelas e 1 fork. Abre numa nova aba.' })
    expect(gh.getAttribute('href')).toBe('https://github.com/Howlks/specialist-gerenciador')
  })
})

describe('home: fonts (R27)', () => {
  it('until Unbounded arrives the headings use Arial sized like it, so nothing moves when it does', () => {
    const brand = join(__dirname, '..', '..', '..', 'packages', 'brand')
    const tokens = readFileSync(join(brand, 'tokens.css'), 'utf8')
    expect(tokens).toMatch(/--display:"Unbounded","Unbounded Fallback","Unbounded Fallback Roboto",/)
    expect(tokens).toMatch(/--body:"Figtree","Figtree Fallback","Figtree Fallback Roboto",/)
    const fonts = readFileSync(join(brand, 'fonts', 'fonts.css'), 'utf8')
    const faces = [...fonts.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!).filter((f) => f.includes("'Unbounded Fallback'"))
    expect(faces.map((f) => f.match(/font-weight:\s*(\d+)/)![1]).sort()).toEqual(['500', '700'])
    const others = [...fonts.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!).filter((f) => /'(Figtree Fallback|\w+ Fallback Roboto)'/.test(f))
    expect(others).toHaveLength(6)
    // Any character our files do not have keeps the system font (site/site-speed.md R2).
    for (const f of others) expect(f).toMatch(/unicode-range:\s*U\+0000-00FF/)
    for (const f of [...faces, ...others]) {
      expect(f).toMatch(/src:\s*local\('(Arial|Roboto)/)
      expect(f).not.toMatch(/url\(/)
      for (const d of ['size-adjust', 'ascent-override', 'descent-override', 'line-gap-override']) expect(f).toMatch(new RegExp(`${d}:\\s*[\\d.]+%`))
    }
  })
})
