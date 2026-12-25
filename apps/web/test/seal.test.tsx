// "Instalar com Specialist Agent" seal and the comparison of the manager with doing it by hand.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { sitemapXml } from '@/features/files/public-files'
import { useDrawer } from '@/features/drawer/DrawerProvider'
import { UrlEffects } from '@/features/layout/UrlEffects'
import { Seal } from '@/features/seal/Seal'
import { SEAL_FILE, sealSnippets } from '@/features/seal/snippets'
import { WhyManager } from '@/features/one-click/WhyManager'
import { SecuritySection } from '@/features/security/SecuritySection'
import { ItemCard } from '@/features/catalog/ItemCard'
import { labelOf, notRead, securityLevel, securityTip } from '@/features/security/security'
import { securityLabel } from '@specialist-agent/core/filters'
import { ITEMS, itemById, type Item } from '@/lib/catalog'
import { changeState } from '@/lib/state'
import { hasKey } from '@/lib/i18n/texts'
import { PT, Providers } from './support'

const PUBLIC_DIR = join(__dirname, '..', 'public')

describe('security section of the drawer', () => {
  it('a package finding shows its package and its advisory ids (R8)', () => {
    const base = itemById('superpowers')!
    const item = { ...base, security: { level: 'warning', checkedAt: '2026-11-01', findings: [{ id: 'pacote-vulneravel', level: 'warning', package: 'npm:x@1.0.0', advisories: ['GHSA-aaaa-bbbb-cccc', 'CVE-2026-1'] }] } }
    render(
      <Providers>
        <SecuritySection item={item} />
      </Providers>,
    )
    expect(screen.getByText('npm:x@1.0.0').tagName).toBe('CODE')
    expect(screen.getByText('GHSA-aaaa-bbbb-cccc').tagName).toBe('CODE')
    expect(screen.getByText('CVE-2026-1').tagName).toBe('CODE')
  })

  // The label next to the summary (security-phase-2 R13) and the date line with the commit (R15).
  const COMMIT = 'abcdef1234567890abcdef1234567890abcdef12'
  const security = (over: object = {}) => ({ level: 'ok', checkedAt: '2026-11-01', commit: COMMIT, checks: [{ id: 'conteudo', ok: true }], findings: [], ...over })
  const shown = (base: Item, over: object = {}) => {
    const { container, unmount } = render(
      <Providers>
        <SecuritySection item={{ ...base, security: security(over) } as Item} />
      </Providers>,
    )
    const pill = container.querySelector('[data-label]')
    const sr = pill?.nextElementSibling?.classList.contains('sr') ? pill.nextElementSibling.textContent : ''
    const out = { label: pill?.getAttribute('data-label') ?? null, text: pill?.textContent ?? '', tip: pill?.getAttribute('title') ?? '', sr, body: container.textContent ?? '' }
    unmount()
    return out
  }

  it('the label next to the summary, with its tooltip, and none for risco (security-phase-2 R13)', () => {
    const plugin = itemById('superpowers')!
    // A plugin through a marketplace stays analisado; an item whose commands all run exact versions is fixado.
    expect(labelOf({ ...plugin, security: security() })).toBe('analyzed')
    const pinned = ITEMS.find((m) => labelOf({ ...m, security: security() }) === 'pinned')
    expect(pinned).toBeTruthy()
    expect(shown(plugin)).toMatchObject({ label: 'analyzed', text: 'Pode instalar uma versão mais nova' })
    expect(shown(plugin).tip).toMatch(/versão mais recente do autor/)
    // The tooltip is also read by a screen reader, right after the label.
    expect(shown(plugin).sr).toBe(shown(plugin).tip)
    expect(shown(pinned!)).toMatchObject({ label: 'pinned', text: 'Instala uma versão fixa' })
    // The site scripts clone the analyzed commit (security-phase-2 R18): the site's label is the core's, security.commit included.
    const command = ITEMS.find((m) => m.i.t === 'cmd' && labelOf({ ...m, security: security() }) === 'pinned')!
    expect(labelOf({ ...command, unpinnedNote: 1, security: security() } as Item)).toBe('analyzed')
    expect(labelOf({ ...command, selfUpdate: 1, security: security() } as unknown as Item)).toBe('analyzed')
    for (const m of ITEMS) expect(labelOf({ ...m, security: security() }), m.id).toBe(securityLabel({ ...m, security: security() } as never))
    expect(shown(plugin, { reviewed: { level: 'ok', blocked: true } })).toMatchObject({ label: 'blocked', text: 'Bloqueado pela curadoria' })
    expect(shown(plugin, { checks: [{ id: 'conteudo', ok: null }] })).toMatchObject({ label: 'not-analyzed', text: 'Código não lido' })
    // The seal already says Risco: no second label.
    expect(shown(plugin, { level: 'risk' }).label).toBeNull()
    expect(shown(plugin, { reviewed: { level: 'risk' } }).label).toBeNull()
  })

  it('a card never says Analisado for code nobody read (R3)', () => {
    const cardOf = (item: Item) => {
      const { container, unmount } = render(<Providers><ItemCard item={item} /></Providers>)
      const seals = [...container.querySelectorAll('[data-seal]')]
      const out = { marks: seals.map((x) => x.getAttribute('data-seal')), text: seals.map((x) => x.textContent).join(' ') }
      unmount()
      return out
    }
    const plugin = itemById('superpowers')!
    const unread = { checks: [{ id: 'conteudo', ok: null }] }
    expect(cardOf({ ...plugin, security: security() } as Item).marks).toEqual(['ok'])
    const card = cardOf({ ...plugin, security: security(unread) } as Item)
    expect(card.marks).toEqual(['not-analyzed'])
    expect(card.text).toMatch(/Código não lido/)
    expect(card.text).not.toMatch(/Analisado|não achou problemas/)
    expect(cardOf({ ...plugin, security: security({ ...unread, level: 'warning' }) } as Item).marks).toEqual(['warning', 'not-analyzed'])
    expect(cardOf({ ...plugin, security: undefined } as Item).marks).toEqual([])
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    expect(cardOf({ ...plugin, security: security(unread) } as Item).text).toMatch(/Code not read/)
    act(() => changeState((e) => ({ ...e, lang: 'pt' })))
    // The real catalog: the card, the label of the other pages and the reading agree on every item.
    const some = ITEMS.filter((m) => m.security?.reading?.coverage === 'none')
    expect(some.length).toBeGreaterThan(0)
    for (const m of some) {
      expect(cardOf(m).marks, m.id).toContain('not-analyzed')
      expect(cardOf(m).marks, m.id).not.toContain('ok')
      if (securityLevel(m) === 'ok') expect([notRead(m), labelOf(m)], m.id).toEqual([true, 'not-analyzed'])
    }
    expect(ITEMS.filter((m) => labelOf(m) === 'not-analyzed').every((m) => some.includes(m))).toBe(true)
  })

  it('the date line names the first 7 hex of the commit, and the label is in English (security-phase-2 R13, R15)', () => {
    const plugin = itemById('superpowers')!
    const pt = shown(plugin)
    expect(pt.body).toMatch(/Analisado em .+, no commit abcdef1\./)
    expect(pt.body).not.toContain(COMMIT)
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    const en = shown(plugin)
    expect(en).toMatchObject({ label: 'analyzed', text: 'May install a newer version' })
    expect(en.tip).toMatch(/latest version/)
    expect(en.body).toMatch(/Analyzed on .+, at commit abcdef1\./)
  })

  const READING = { read: 12, large: 3, overLimit: 0, binaries: 1, otherSource: 0, coverage: 'partial', source: 'outside' }

  it('the block says what was read and what was left out, and is absent without security.reading (R5)', () => {
    const plugin = itemById('superpowers')!
    const { body } = shown(plugin, { reading: READING })
    for (const part of ['O que foi lido', 'Leitura parcial: 12 arquivos.', 'Ficou de fora:', '3 arquivos com mais de 300 KB', '1 programa já compilado', 'só como referência', 'O que esta análise não confere']) expect(body, part).toContain(part)
    expect(body).not.toContain('além do limite')
    expect(shown(plugin).body).not.toContain('O que foi lido')
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    expect(shown(plugin, { reading: READING }).body).toContain('Partial reading: 12 files.')
  })

  it('the origin of each package shows as text, with the note that no signature was checked (package-provenance R4)', () => {
    const { body } = shown(itemById('superpowers')!, { packages: [{ package: 'npm:x@1.0.0', provenance: 'declared', builtFrom: 'other/repo' }, { package: 'npm:y@2.0.0', provenance: 'absent' }] })
    for (const part of ['Origem dos pacotes', 'npm:x@1.0.0 Construído a partir de other/repo, um repositório diferente', 'npm:y@2.0.0 O npm não informa', 'A assinatura não foi conferida']) expect(body, part).toContain(part)
    expect(shown(itemById('superpowers')!).body).not.toContain('Origem dos pacotes')
  })

  it('the seal tip says a partial or missing reading, and nothing more for a full one (R4)', () => {
    const tip = (coverage: string) => securityTip({ ...itemById('superpowers')!, security: security({ reading: { ...READING, coverage } }) } as Item, PT)
    expect(tip('partial')).toMatch(/Leitura parcial\.$/)
    expect(tip('none')).toMatch(/O código não foi lido\.$/)
    expect(tip('full')).not.toMatch(/Leitura|não lido/)
  })
})

describe('seal', () => {
  it('the snippet leads to the item (or pack) page on the site, never to a link that installs', () => {
    const t = sealSnippets('https://specialistagent.com.br/', { item: 'ollama' }, 'pt')
    expect(t.markdown).toBe('[![Instalar com Specialist Agent](https://specialistagent.com.br/badge/install-pt.svg)](https://specialistagent.com.br/explore?item=ollama)')
    expect(t.html).toBe('<a href="https://specialistagent.com.br/explore?item=ollama"><img src="https://specialistagent.com.br/badge/install-pt.svg" alt="Instalar com Specialist Agent" height="22"></a>')
    const en = sealSnippets('', { pack: 'ia-local' }, 'en')
    expect(en.link).toBe('https://specialistagent.com.br/packs?pack=ia-local&lang=en')
    expect(en.img).toBe('https://specialistagent.com.br/badge/install.svg')
    expect(`${t.markdown}${en.html}`).not.toMatch(/specialist-agent:\/\/|127\.0\.0\.1/)
  })

  it('the images are our own SVGs, accessible and with nothing external', () => {
    for (const file of Object.values(SEAL_FILE)) {
      const svg = readFileSync(join(PUBLIC_DIR, file), 'utf8')
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*role="img"[^>]*aria-label="[^"]+"/)
      expect(svg).toContain('<title>')
      expect(svg).not.toMatch(/<script|href=|https?:\/\/(?!www\.w3\.org\/2000\/svg)|@import|url\((?!#)/)
      expect(svg.length).toBeLessThan(2000)
    }
  })

  it('the page makes the snippet for the chosen project and format', () => {
    render(<Providers><Seal /></Providers>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Instalar com Specialist Agent/)
    const snippet = screen.getByLabelText('Trecho para colar no README')
    expect(snippet.textContent).toContain('/explore?item=superpowers')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pack:ia-local' } })
    fireEvent.click(screen.getByRole('button', { name: 'HTML' }))
    expect(screen.getByLabelText('Trecho para colar no README').textContent).toMatch(/^<a href="https:\/\/specialistagent\.com\.br\/packs\?pack=ia-local">/)
  })

  it('in English, the seal comes out in English without switching (until the person picks another language)', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><Seal /></Providers>)
    expect(screen.getByLabelText(/snippet|Trecho/i).textContent).toContain('[![Install with Specialist Agent]')
    fireEvent.click(screen.getByRole('button', { name: 'Português' }))
    expect(screen.getByLabelText(/snippet|Trecho/i).textContent).toContain('[![Instalar com Specialist Agent]')
  })
  it('the seal link opens the item drawer; the sitemap has the page', async () => {
    history.replaceState(null, '', '/explore?item=ollama')
    function Drawer() {
      return <output>{useDrawer().itemId || ''}</output>
    }
    render(<Providers><UrlEffects /><Drawer /></Providers>)
    await waitFor(() => expect(document.querySelector('output')!.textContent).toBe('ollama'))
    expect(sitemapXml('https://specialistagent.com.br', '2026-11-01')).toContain('<loc>https://specialistagent.com.br/badge</loc>')
    history.replaceState(null, '', '/')
  })

  it('the URL follows the drawer: opening and switching write ?item=, closing removes it, the rest stays', () => {
    history.replaceState(null, '', '/explore?kind=skill&lang=pt#x')
    function Drawer() {
      const d = useDrawer()
      return (
        <>
          <button onClick={() => d.openItem('ollama')}>a</button>
          <button onClick={() => d.openItem('superpowers')}>b</button>
          <button onClick={() => d.openItem('nao-existe')}>c</button>
          <button onClick={d.closeItem}>x</button>
        </>
      )
    }
    render(<Providers><Drawer /></Providers>)
    const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
    click('a')
    expect(location.search).toBe('?kind=skill&lang=pt&item=ollama')
    expect(location.hash).toBe('#x')
    click('b')
    expect(new URLSearchParams(location.search).get('item')).toBe('superpowers')
    click('c')
    expect(new URLSearchParams(location.search).get('item')).toBe('superpowers')
    click('x')
    expect(location.search).toBe('?kind=skill&lang=pt')
    expect(location.hash).toBe('#x')
    history.replaceState(null, '', '/')
  })
})

describe('one click, compared with doing it by hand', () => {
  it('table with headers, the seven tasks and the honest notice', () => {
    render(<Providers><WhyManager /></Providers>)
    const table = screen.getByRole('table', { name: 'Gerenciador comparado com fazer à mão' })
    expect(within(table).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Tarefa', 'Com o gerenciador', 'À mão'])
    expect(within(table).getAllByRole('rowheader').map((c) => c.textContent)).toEqual(['Instalar', 'Ligar e desligar', 'Remover', 'Voltar versão', 'Roda no meu PC?', 'O que vai rodar', 'Atualizações'])
    expect(screen.getByText(/não instala nada sem você confirmar/)).toBeTruthy()
    for (const l of ['install', 'toggle', 'remove', 'rollback', 'pc', 'plan', 'updates']) for (const p of ['row', 'app', 'hand']) expect(hasKey(`oneClick.${p}.${l}`)).toBe(true)
  })
})
