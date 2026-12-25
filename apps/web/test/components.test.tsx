import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useEffect } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ITEMS, itemById, packById } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { readState, changeState } from '@/lib/state'
import { Rich } from '@/lib/i18n/Rich'
import { TEXTS } from '@/lib/i18n/texts'
import { Drawer } from '@/components/Drawer'
import { ItemCard } from '@/features/catalog/ItemCard'
import { Header } from '@/features/layout/Header'
import { CtaBand } from '@/features/home/CtaBand'
import { Hero } from '@/features/home/Hero'
import { Steps } from '@/features/home/Steps'
import { MySetup } from '@/features/setup/MySetup'
import { Scripts } from '@/features/setup/Scripts'
import { ScriptItem, scriptSystem } from '@/features/drawer/ScriptItem'
import { detectOnFirstVisit } from '@/features/my-pc/usePC'
import { Explore } from '@/features/explore/Explore'
import { Community } from '@/features/community/Community'
import { AdvancedNotice } from '@/features/advanced/AdvancedNotice'
import { PackCard } from '@/features/packs/PackCard'
import { Support } from '@/features/support/Support'
import { Comments } from '@/features/drawer/Comments'
import { Footer } from '@/features/layout/Footer'
import { PCDialog } from '@/features/my-pc/PCDialog'
import { useWindows } from '@/features/windows/WindowsProvider'
import { Providers } from './support'

describe('Rich', () => {
  it('replaces <b>, <em> and {markers} without innerHTML', () => {
    const { container } = render(<Rich text="<b>Oi</b> {x} e <em>tchau</em>" parts={{ x: <i>meio</i> }} />)
    expect(container.innerHTML).toBe('<b>Oi</b> <i>meio</i> e <em>tchau</em>')
  })
  it('a command in <code> shows as code, never as a raw tag', () => {
    const { container } = render(<Rich text="Use <code>npx {x}</code>." parts={{ x: 'open' }} />)
    expect(container.innerHTML).toBe('Use <code>npx open</code>.')
  })
  it('every tag of the texts is one Rich knows', () => {
    const tags = Object.values(TEXTS).flatMap((pair) => pair.flatMap((t) => t.match(/<\/[a-z]+>/g) ?? []))
    expect([...new Set(tags.map((t) => t.replace(/[</>]/g, '')))].filter((t) => !['b', 'em', 'code'].includes(t))).toEqual([])
  })
})

describe('item card', () => {
  it('plugging adds to the setup and notifies', () => {
    render(<Providers><ItemCard item={itemById('superpowers')!} /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: /Adicionar Superpowers ao setup/ }))
    expect(readState().setup).toEqual(['superpowers'])
    expect(screen.getByRole('status').textContent).toMatch(/Superpowers/)
    expect(screen.getByRole('button', { pressed: true }).textContent).toMatch(/No setup/)
  })
})

describe('advanced use', () => {
  it('the flagged item has the seal and the risk notice; x64dbg-mcp explains how to close the network', () => {
    render(<Providers><ItemCard item={itemById('frida')!} /><AdvancedNotice item={itemById('x64dbg-mcp')!} /><AdvancedNotice item={itemById('ollama')!} /></Providers>)
    expect(screen.getAllByText('Uso avançado').length).toBeGreaterThan(0)
    const notice = screen.getByRole('note', { name: /Uso avançado: leia antes de instalar/ })
    expect(notice.textContent).toMatch(/127\.0\.0\.1/)
    expect(screen.getAllByRole('note')).toHaveLength(1)
  })
  it('an item only in advanced-use packs gets the pack notice; an item also in a regular pack does not', () => {
    render(<Providers><AdvancedNotice item={itemById('ghidra')!} /><AdvancedNotice item={itemById('chrome-devtools')!} /></Providers>)
    const notices = screen.getAllByRole('note')
    expect(notices).toHaveLength(1)
    expect(notices[0]!.textContent).toMatch(/Programas do PC por dentro:/)
  })
  it('the reverse-engineering theme pack and a pack with a flagged item show the notice', () => {
    const { container } = render(<Providers><PackCard pack={packById('reversa-pc')!} /><PackCard pack={packById('games-agentes')!} /><PackCard pack={packById('canal')!} /></Providers>)
    expect(container.textContent).toMatch(/Engenharia reversa de programas/)
    expect(container.textContent).toMatch(/Tem item de uso avançado: Universal Modder/)
    expect(screen.getAllByText('Uso avançado: leia antes de instalar')).toHaveLength(2)
  })
  it('a pack with a real example links to it on its card: made with the pack, or only related (packs.md R25)', () => {
    render(<Providers><PackCard pack={packById('agencia')!} /><PackCard pack={packById('imagem')!} /><PackCard pack={packById('reversa-pc')!} /></Providers>)
    // The link is the title (its name is what the card shows) and it covers the whole card.
    const made = screen.getByRole('link', { name: 'Landing page com cena 3D' })
    expect(made.getAttribute('href')).toBe('/examples/3d-landing/?lang=pt')
    expect(made.hasAttribute('aria-label')).toBe(false)
    const madeCard = made.closest('div')!
    expect(madeCard.textContent).toContain('Exemplo feito com este pack')
    expect(madeCard.querySelector('img')!.getAttribute('src')).toBe('/demo/3d-landing.webp')
    const related = screen.getByRole('link', { name: 'Imagens geradas por IA' })
    expect(related.getAttribute('href')).toBe('/examples/ai-images/?lang=pt')
    expect(related.closest('div')!.textContent).toContain('Exemplo relacionado')
    expect(related.closest('div')!.textContent).not.toContain('Exemplo feito com este pack')
    expect(screen.queryAllByRole('link', { name: /^(Landing page com cena 3D|Imagens geradas por IA|App de oficina|Jogo 3D)/ })).toHaveLength(2)
  })
})

describe('Support page', () => {
  it('without Pix or GitHub Sponsors: "em breve", no broken link; the affiliates section leads to /recommended and has no list of its own', () => {
    const { container } = render(<Providers><Support /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Apoie o Specialist Agent' })).toBeTruthy()
    expect(within(screen.getByRole('article', { name: 'Pix' })).getByText('Em breve')).toBeTruthy()
    expect(within(screen.getByRole('article', { name: 'GitHub Sponsors' })).getByText('Em breve')).toBeTruthy()
    expect(container.querySelector('a[href=""], a:not([href])')).toBeNull()
    expect(container.querySelector('a[href*="github.com/sponsors"]')).toBeNull()
    const affiliates = within(screen.getByRole('region', { name: 'Links de afiliado' }))
    expect(affiliates.getAllByRole('link').map((a) => a.getAttribute('href'))).toContain('/recommended')
    expect(affiliates.queryByRole('list')).toBeNull()
    expect(container.textContent).toMatch(/Sem anúncios/)
  })
  it('with Pix and GitHub Sponsors: QR made here and the Sponsors link (affiliates: recommended.test.tsx)', () => {
    const config = buildPublicConfig({
      funding: { githubSponsors: 'Howlks', pix: { key: '123e4567-e12b-12d1-a456-426655440000', name: 'Howlks', city: 'Sao Paulo' } },
    })
    const { container } = render(<Providers config={config}><Support /></Providers>)
    expect(screen.getByRole('link', { name: /Apoiar pelo GitHub Sponsors/ }).getAttribute('href')).toBe('https://github.com/sponsors/Howlks')
    expect((screen.getByRole('textbox', { name: 'Pix copia e cola' }) as HTMLTextAreaElement).value).toMatch(/^000201.*br\.gov\.bcb\.pix/)
    expect(container.textContent).not.toMatch(/Em breveAinda não está ligado/)
  })
})

describe('comments (giscus)', () => {
  it('without the giscus config, the comments area does not appear', () => {
    const { container } = render(<Providers><Comments item={itemById('ollama')!} /></Providers>)
    expect(screen.queryByRole('heading', { name: 'Comentários' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ver comentários' })).toBeNull()
    expect(container.querySelector('script, .giscus')).toBeNull()
  })
  it('with the config, giscus.app loads only after the click, with the pack\'s fixed term', () => {
    const giscus = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_kgDOabc123', category: 'Pacotes', categoryId: 'DIC_kwDOabc123' }
    const { container } = render(<Providers config={buildPublicConfig({ community: { giscus } })}><Comments item={itemById('ollama')!} /></Providers>)
    expect(container.querySelector('script')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver comentários' }))
    const sc = container.querySelector('script')!
    expect(sc.getAttribute('src')).toBe('https://giscus.app/client.js')
    expect(sc.getAttribute('data-term')).toBe('pacote:ollama')
    expect(sc.getAttribute('data-mapping')).toBe('specific')
    expect(sc.getAttribute('data-repo-id')).toBe('R_kgDOabc123')
    expect(sc.getAttribute('data-loading')).toBe('lazy')
  })
})

describe('My setup', () => {
  it('when empty, the page title is the h1', () => {
    act(() => changeState((e) => ({ ...e, setup: [] })))
    render(<Providers><MySetup /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Seu setup está vazio' })).toBeTruthy()
  })

  it('lists the items by group and allows the download only after the terms', () => {
    act(() => changeState((e) => ({ ...e, setup: ['superpowers', 'ollama'] })))
    render(<Providers><MySetup /></Providers>)
    expect(screen.getByRole('heading', { name: 'Meu setup' })).toBeTruthy()
    expect(screen.getAllByText('Mais detalhes')).toHaveLength(2)
    const download = screen.getByRole('button', { name: 'Baixar instalador' }) as HTMLButtonElement
    expect(download.disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    expect((screen.getByRole('button', { name: 'Baixar instalador' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('with the agent published, the scripts come collapsed on a computer and expanded on a phone', () => {
    const config = buildPublicConfig({ app: { version: '3.2.0', agent: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) } } })
    const scripts = () => screen.getByText(/Prefere scripts\?|Instalar com scripts/).closest('details')!
    act(() => changeState((e) => ({ ...e, setup: ['superpowers'], pc: { ...e.pc, os: 'win' } })))
    const { unmount } = render(<Providers config={config}><MySetup /></Providers>)
    expect(scripts().open).toBe(false)
    expect(scripts().textContent).toMatch(/Prefere scripts\?/)
    unmount()
    act(() => changeState((e) => ({ ...e, pc: { ...e.pc, os: 'mobile' } })))
    render(<Providers config={config}><MySetup /></Providers>)
    expect(scripts().open).toBe(true)
    expect(scripts().textContent).toMatch(/Instalar com scripts/)
  })
})

describe('drawer', () => {
  it('Esc closes the drawer, but not while a window (native <dialog>) is open over it', () => {
    let closed = 0
    const { rerender } = render(<Drawer open onClose={() => closed++} label="Item"><button>dentro</button><dialog><button>janela</button></dialog></Drawer>)
    const dialog = document.querySelector('dialog')!
    dialog.setAttribute('open', '')
    fireEvent.keyDown(screen.getByRole('button', { name: 'janela' }), { key: 'Escape' })
    expect(closed).toBe(0)
    dialog.removeAttribute('open')
    rerender(<Drawer open onClose={() => closed++} label="Item"><button>dentro</button></Drawer>)
    fireEvent.keyDown(screen.getByRole('button', { name: 'dentro' }), { key: 'Escape' })
    expect(closed).toBe(1)
  })
})

describe('scripts on Linux (scripts-and-zip R1)', () => {
  const withAgent = buildPublicConfig({ app: { version: '3.2.0', agent: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) } } })
  it('the system: a saved Windows or Mac wins; otherwise Linux from My PC, else Windows', () => {
    expect(scriptSystem('', 'linux')).toBe('linux')
    expect(scriptSystem('mac', 'linux')).toBe('mac')
    expect(scriptSystem('win', 'linux')).toBe('win')
    expect(scriptSystem('', 'mac')).toBe('win')
    expect(scriptSystem('', '')).toBe('win')
  })
  it('the first visit on Linux picks no system, so Windows is not preselected', () => {
    const ua = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0')
    act(() => detectOnFirstVisit())
    expect(readState().pc.os).toBe('linux')
    expect(readState().os).toBe('')
    ua.mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')
    act(() => changeState((e) => ({ ...e, pc: { ...e.pc, src: '' } })))
    act(() => detectOnFirstVisit())
    expect(readState().os).toBe('win')
    ua.mockRestore()
  })
  it('My setup on a Linux PC: a note instead of the Windows script; Mac picked by hand gives the Mac script', () => {
    act(() => changeState((e) => ({ ...e, os: '', pc: { ...e.pc, os: 'linux' } })))
    render(<Providers><Scripts list={[itemById('ollama')!]} skipped={[]} primary /></Providers>)
    expect(screen.getByText(/Não há script para Linux: os scripts são só para Windows e Mac/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Baixar instalador' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /Li e aceito/ })).toBeNull()
    expect(screen.queryAllByRole('button', { pressed: true })).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Mac' }))
    expect(readState().os).toBe('mac')
    expect(screen.queryByText(/Não há script para Linux/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Baixar instalador' })).toBeTruthy()
  })
  it('with the manager published, the note points to it, in the box and in the drawer', () => {
    act(() => changeState((e) => ({ ...e, os: '', pc: { ...e.pc, os: 'linux' } })))
    render(<Providers config={withAgent}><Scripts list={[itemById('ollama')!]} skipped={[]} primary={false} /><ScriptItem item={itemById('ollama')!} /></Providers>)
    expect(screen.getByText(/instale com o comando do Specialist Agent acima/)).toBeTruthy()
    expect(screen.getByText(/instale pelo Specialist Agent \(botão Como instalar\)/)).toBeTruthy()
    expect(document.querySelector('pre')).toBeNull()
  })
})

describe('Explore', () => {
  // The filter lives in the address and in the saved state: each test starts without one.
  beforeEach(() => {
    history.replaceState(null, '', '/explore')
    act(() => changeState((e) => ({ ...e, f: null })))
  })
  it('the count of hidden new projects disappears when the search finds nothing', () => {
    render(<Providers><Explore /></Providers>)
    expect(screen.getByText(/estrelas estão escondidos/)).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzqqqxx' } })
    expect(screen.queryByText(/escondidos?/)).toBeNull()
  })
  it('says why the count is lower than the catalog, and the button next to it shows every project', () => {
    render(<Providers><Explore /></Providers>)
    const few = ITEMS.filter((m) => m.gh.stars < 500).length
    expect(few).toBeGreaterThan(1)
    expect(screen.getByText(`${ITEMS.length - few} projetos`)).toBeTruthy()
    const line = screen.getByText(new RegExp(`^${few} projetos com menos de 500 estrelas estão escondidos`))
    fireEvent.click(within(line).getByRole('button', { name: 'Mostrar também' }))
    expect(screen.getByText(`${ITEMS.length} projetos`)).toBeTruthy()
    expect(screen.queryByText(/estrelas estão escondidos/)).toBeNull()
  })
})

describe('no "em breve": what appears depends on the config', () => {
  const withAgent = buildPublicConfig({ brand: { url: 'https://specialistagent.com.br' }, app: { version: '3.2.0', agent: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) } } })
  it('without a published agent: no install command, install button or "em breve"', () => {
    const { container } = render(<Providers><Hero /><Steps /></Providers>)
    expect(container.textContent).not.toMatch(/em breve|coming soon|Instalar o Specialist Agent|install\.ps1|instalar\.ps1/i)
    expect(screen.getByRole('link', { name: 'Ir para Meu setup' })).toBeTruthy()
    expect(container.textContent).not.toContain('npx specialist-agent')
  })
  it('with a published agent: the install command and the button appear', () => {
    const { container } = render(<Providers config={withAgent}><Hero /><Steps /></Providers>)
    expect(screen.getAllByText(/Instalar o Specialist Agent/).length).toBeGreaterThan(0)
    expect(container.textContent).toMatch(/irm https:\/\/specialistagent\.com\.br\/install\.ps1 \| iex|curl -fsSL https:\/\/specialistagent\.com\.br\/install\.sh \| sh/)
    expect(screen.getAllByRole('link', { name: /Abrir o gerenciador/ })[0]!.getAttribute('href')).toBe('http://127.0.0.1:47821/')
  })
  it('npx only with version 3 on npm; Pro never appears for sale', () => {
    const { container } = render(<Providers config={buildPublicConfig({ pro: { proUrl: 'https://pro.example', proPreco: 'R$ 29' } }, { version: '3.0.0' })}><Steps /><CtaBand /></Providers>)
    expect(container.textContent).toContain('npx specialist-agent')
    expect(container.textContent).not.toMatch(/specialist-agent (?:catalogo|instalar)/)
    expect(container.textContent).not.toMatch(/\bPro\b|R\$ 29/)
    expect(container.querySelector('a[href="https://pro.example"]')).toBeNull()
  })
  it('footer without "Anuncie aqui" and with the link to the support page', () => {
    const { container } = render(<Providers config={buildPublicConfig({ anuncieEmail: 'anuncie@exemplo.com' })}><Footer /></Providers>)
    expect(container.textContent).not.toMatch(/Anuncie|Advertise/)
    expect(screen.getByRole('link', { name: 'Apoie o projeto' }).getAttribute('href')).toBe('/support')
  })
  it('support hidden without Pix or GitHub Sponsors (in the header menu)', () => {
    // jsdom has no showModal: an open attribute is enough
    const dialog = HTMLDialogElement.prototype as { showModal?: () => void }
    const showModal = dialog.showModal
    dialog.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    try {
      const { unmount } = render(<Providers><Header /></Providers>)
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
      expect(screen.queryByRole('button', { name: /Apoiar/ })).toBeNull()
      unmount()
      render(<Providers config={buildPublicConfig({ funding: { githubSponsors: 'fulano' } })}><Header /></Providers>)
      fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
      expect(screen.getByRole('button', { name: /Apoiar|Apoie/ })).toBeTruthy()
    } finally {
      if (showModal) dialog.showModal = showModal
      else delete dialog.showModal
    }
  })
  it('the community showcase ends with the submit button (community.md R15)', () => {
    render(<Providers><Community /></Providers>)
    expect(screen.getByRole('button', { name: 'Enviar meu pack' })).toBeTruthy()
  })
})

describe('My PC window', () => {
  it('"Detectar de novo" writes the detection but keeps the free disk and the RAM the browser cannot read', () => {
    // jsdom has no showModal nor WebGL: an open attribute and a renderer name are enough
    const dialog = HTMLDialogElement.prototype as { showModal?: () => void }
    const showModal = dialog.showModal
    dialog.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    }
    const webgl = { getExtension: () => null, getParameter: () => 'NVIDIA GeForce RTX 3060', RENDERER: 7937 }
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(webgl as never)
    try {
      changeState((e) => ({ ...e, pc: { os: 'win', brand: 'amd', vram: '8', ram: '32', disk: '200', gpu: '', lap: 0, note: '', src: 'manual' } }))
      function OpenPC() {
        const { open } = useWindows()
        useEffect(() => open('pc'), [open])
        return null
      }
      render(<Providers><OpenPC /><PCDialog /></Providers>)
      fireEvent.click(screen.getByRole('button', { name: 'Detectar de novo' }))
      expect(readState().pc).toMatchObject({ brand: 'nvidia', gpu: 'RTX 3060', vram: '12', ram: '32', disk: '200', src: 'auto' })
    } finally {
      if (showModal) dialog.showModal = showModal
      else delete dialog.showModal
      getContext.mockRestore()
    }
  })
})

describe('pack cover on the card (site/pack-cover.md)', () => {
  const agency = packById('agencia')!
  it('shows the cover the build chose, or /og.png without one, above the name, with an empty alt (R3, R5)', () => {
    const own = { ...agency, id: 'com-capa', cover: '/covers/agencia.png' }
    const fromTheme = { ...agency, id: 'capa-do-theme', cover: `/covers/theme-${agency.theme}.png` }
    const none = { ...agency, id: 'sem-capa', cover: undefined }
    const { container } = render(<Providers><PackCard pack={own} /><PackCard pack={fromTheme} /><PackCard pack={none} /></Providers>)
    const cards = [...container.querySelectorAll('article')]
    expect(cards.map((c) => c.querySelectorAll('img[data-cover]').length)).toEqual([1, 1, 1])
    const covers = cards.map((c) => c.querySelector('img[data-cover]')!)
    expect(covers.map((i) => i.getAttribute('src'))).toEqual(['/covers/agencia.png', `/covers/theme-${agency.theme}.png`, '/og.png'])
    cards.forEach((card, n) => {
      const img = covers[n]!
      // Decorative: the pack name is the card title, so a screen reader skips the picture.
      expect(img.getAttribute('alt')).toBe('')
      expect(img.getAttribute('width')).toBe('1200')
      expect(img.getAttribute('height')).toBe('630')
      expect(img.getAttribute('loading')).toBe('lazy')
      const title = card.querySelector('h3')!
      expect(title.textContent).toBe(agency.name)
      expect(img.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
  })
  it('offers the WebP copies the build makes, and only the PNG for the default image (R9)', async () => {
    const { container } = render(<Providers><PackCard pack={{ ...agency, cover: '/covers/agencia.png' }} /><PackCard pack={{ ...agency, id: 'sem-capa', cover: undefined }} /></Providers>)
    const [own, none] = [...container.querySelectorAll('img[data-cover]')]
    expect(own!.getAttribute('srcset')).toBe('/cover-sizes/agencia-400.webp 400w, /cover-sizes/agencia-800.webp 800w, /cover-sizes/agencia-1200.webp 1200w')
    expect(own!.getAttribute('sizes')).toMatch(/400px$/)
    expect(none!.hasAttribute('srcset') || none!.hasAttribute('sizes')).toBe(false)
  })
  it('the first card of the packs list loads its cover at once and first; the others stay lazy (R5)', () => {
    const { container } = render(<Providers><PackCard pack={agency} first /><PackCard pack={{ ...agency, id: 'outro' }} /></Providers>)
    const [first, other] = [...container.querySelectorAll('img[data-cover]')]
    expect(first!.hasAttribute('loading')).toBe(false)
    expect(first!.getAttribute('fetchpriority')).toBe('high')
    expect(other!.getAttribute('loading')).toBe('lazy')
    expect(other!.hasAttribute('fetchpriority')).toBe(false)
  })
  it('the card cuts the cover to 16 by 9 from edge to edge, and the pack page shows it whole (R5)', () => {
    const rule = (...file: string[]) => /(^|\n)\.cover\{([^}]*)\}/.exec(readFileSync(join(__dirname, '..', 'src', 'features', 'packs', ...file), 'utf8'))?.[2] ?? ''
    const card = rule('PackCard.module.css')
    expect(card).toMatch(/aspect-ratio:16\/9/)
    expect(card).toMatch(/object-fit:cover/)
    // Edge to edge: it takes back the 14 px padding of the card on both sides and at the top.
    expect(card).toMatch(/width:calc\(100% \+ 28px\)/)
    expect(card).toMatch(/margin:-14px -14px 0/)
    const page = rule('PackPage.module.css')
    expect(page).toMatch(/aspect-ratio:1200\/630/)
    expect(page).not.toMatch(/object-fit/)
  })
  it('an advanced-use pack with a cover keeps its tag and its warning (R7)', () => {
    const advanced = { ...packById('reversa-pc')!, cover: '/covers/theme-reverse.png' }
    const { container } = render(<Providers><PackCard pack={advanced} /></Providers>)
    expect(container.querySelector('img[data-cover]')!.getAttribute('src')).toBe('/covers/theme-reverse.png')
    expect(screen.getByText('Uso avançado')).toBeTruthy()
    expect(screen.getByText('Uso avançado: leia antes de instalar')).toBeTruthy()
    expect(container.textContent).toMatch(/Engenharia reversa de programas/)
  })
})
