// The item page, /items/<id> (docs/specs/site/item-page.md): the drawer's content on a page of its own, the links to it,
// its static routes and its metadata.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useEffect } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ITEMS, itemById } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { longDate } from '@/lib/format'
import { changeState } from '@/lib/state'
import { TEXTS } from '@/lib/i18n/texts'
import { ItemCard } from '@/features/catalog/ItemCard'
import { ItemDrawer } from '@/features/drawer/ItemDrawer'
import { useDrawer } from '@/features/drawer/DrawerProvider'
import { ItemPage } from '@/features/items/ItemPage'
import { titleOf } from '@/features/layout/PageTitle'
import { UrlEffects } from '@/features/layout/UrlEffects'
import { generateMetadata, generateStaticParams, dynamicParams } from '@/app/(site)/items/[id]/page'
import { EN, PT, Providers } from './support'

const realConfig = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'data/config.json'), 'utf8'))
const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent)
const selected = () => screen.getByRole('tab', { selected: true })
/** Clicks a link without jsdom trying to load another document (there is no Next router in the tests). */
const clickLink = (a: HTMLElement) => {
  a.addEventListener('click', (e) => e.preventDefault(), { once: true })
  fireEvent.click(a)
}

function OpenDrawer({ id }: { id: string }) {
  const { openItem } = useDrawer()
  useEffect(() => openItem(id), [id, openItem])
  return null
}

function DrawerId() {
  return <output>{useDrawer().itemId || ''}</output>
}

describe('item page: the drawer content (R2)', () => {
  it('the header as the h1, with no close button and no link to itself; the trail back to Explore', () => {
    render(<Providers><ItemPage id="superpowers" /></Providers>)
    expect(screen.getByRole('heading', { level: 1, name: 'Superpowers' })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2, name: 'Superpowers' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Ver a página do item/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'obra/superpowers no GitHub' }).getAttribute('href')).toBe('https://github.com/obra/superpowers')
    const trail = screen.getByRole('navigation', { name: 'Você está em' })
    expect(within(trail).getByRole('link', { name: 'Explorar' }).getAttribute('href')).toBe('/explore')
    expect(within(trail).getByText('Superpowers').getAttribute('aria-current')).toBe('page')
    expect(document.body.textContent).toMatch(/Analisado/)
    expect(document.body.textContent).not.toMatch(/seguro/i)
  })

  it('"Instalar" at the top opens the install tab, moves the focus to it and leaves', () => {
    render(<Providers><ItemPage id="superpowers" /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Instalar Superpowers' }))
    expect(selected().textContent).toBe('Instalar')
    expect(document.activeElement).toBe(selected())
    expect(screen.queryByRole('button', { name: 'Instalar Superpowers' })).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Detalhes' }))
    expect(screen.getByRole('button', { name: 'Instalar Superpowers' })).toBeTruthy()
  })

  it('the security tab ends with the day the item entered the catalog (catalog-added-date.md R6, R9)', () => {
    const item = itemById('superpowers')!
    expect(item.added).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><ItemPage id="superpowers" /></Providers>)
    fireEvent.click(screen.getByRole('tab', { name: 'Security' }))
    expect(within(screen.getByRole('tabpanel')).getByText(`In the catalog since ${longDate(item.added!, 'en')}.`)).toBeTruthy()
  })

  it('the same tabs, keys and panels as the drawer, with tab ids of its own', () => {
    render(<Providers><ItemPage id="superpowers" /></Providers>)
    expect(screen.getByRole('tablist', { name: 'Seções do projeto' })).toBeTruthy()
    expect(tabNames()).toEqual(['Visão geral', 'Instalar', 'Vídeos2', 'Segurança', 'Detalhes'])
    const panel = screen.getByRole('tabpanel')
    expect(panel.id).not.toBe('dr-panel')
    expect(panel.getAttribute('aria-labelledby')).toBe(selected().id)
    expect(selected().getAttribute('aria-controls')).toBe(panel.id)
    fireEvent.keyDown(selected(), { key: 'ArrowRight' })
    expect(selected().textContent).toBe('Instalar')
    expect(screen.getByRole('heading', { name: 'O que o instalador vai rodar' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Detalhes' }))
    expect(screen.getByRole('tabpanel').textContent).toMatch(/Tipo/)
  })

  it('"Adicionar ao setup" works the same as in the drawer', () => {
    render(<Providers><ItemPage id="superpowers" /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar ao setup' }))
    expect(screen.getByRole('button', { name: 'No seu setup' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('in English: the name, the tabs and the texts from the catalog en block', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><ItemPage id="frontend-design" /></Providers>)
    const item = itemById('frontend-design')!
    expect(screen.getByRole('heading', { level: 1, name: EN.name(item) })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Overview' })).toBeTruthy()
    expect(screen.getByText(item.en!.what!)).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'You are here' })).toBeTruthy()
  })

  it('an id outside the catalog renders nothing', () => {
    const { container } = render(<Providers><ItemPage id="nao-existe" /></Providers>)
    expect(container.textContent).toBe('')
  })
})

describe('the links to the item page (R5)', () => {
  it('the card links to /items/<id> without opening the drawer', () => {
    const item = itemById('superpowers')!
    render(<Providers><ItemCard item={item} /><DrawerId /></Providers>)
    const link = screen.getByRole('link', { name: 'Ver a página do item: Superpowers' })
    expect(link.getAttribute('href')).toBe('/items/superpowers')
    expect(link.textContent).toBe('Ver a página do item')
    clickLink(link)
    expect(document.querySelector('output')!.textContent).toBe('')
    // The rest of the card still opens the drawer.
    fireEvent.click(screen.getByRole('button', { name: 'Superpowers' }))
    expect(document.querySelector('output')!.textContent).toBe('superpowers')
  })

  it('the drawer links to the item page and closes before it goes', () => {
    history.replaceState(null, '', '/explore?kind=skill')
    render(<Providers><OpenDrawer id="superpowers" /><ItemDrawer /><DrawerId /></Providers>)
    const dialog = screen.getByRole('dialog', { name: /Superpowers/ })
    expect(new URLSearchParams(location.search).get('item')).toBe('superpowers')
    const link = within(dialog).getByRole('link', { name: 'Ver a página do item: Superpowers' })
    expect(link.getAttribute('href')).toBe('/items/superpowers')
    clickLink(link)
    expect(document.querySelector('output')!.textContent).toBe('')
    expect(location.search).toBe('?kind=skill')
    history.replaceState(null, '', '/')
  })

  it('a click that opens a new tab or window leaves the drawer open', () => {
    history.replaceState(null, '', '/explore')
    render(<Providers><OpenDrawer id="superpowers" /><ItemDrawer /><DrawerId /></Providers>)
    const link = within(screen.getByRole('dialog', { name: /Superpowers/ })).getByRole('link', { name: 'Ver a página do item: Superpowers' })
    for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
      link.addEventListener('click', (e) => e.preventDefault(), { once: true })
      fireEvent.click(link, extra)
      expect(document.querySelector('output')!.textContent, JSON.stringify(extra)).toBe('superpowers')
    }
    expect(new URLSearchParams(location.search).get('item')).toBe('superpowers')
    history.replaceState(null, '', '/')
  })

  it('?item=<id> still opens the drawer on the item page', async () => {
    history.replaceState(null, '', '/items/superpowers?item=ollama')
    render(<Providers><UrlEffects /><ItemPage id="superpowers" /><ItemDrawer /></Providers>)
    const dialog = await screen.findByRole('dialog', { name: new RegExp(PT.name(itemById('ollama')!)) })
    expect(within(dialog).getByRole('heading', { level: 2, name: PT.name(itemById('ollama')!) })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Superpowers' })).toBeTruthy()
    history.replaceState(null, '', '/')
  })
})

describe('the drawer over the item page (R2, R6)', () => {
  const giscus = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_kgDOabc123', category: 'Pacotes', categoryId: 'DIC_kwDOabc123' }
  const withGiscus = buildPublicConfig({ community: { giscus } })

  function OpenButton({ id }: { id: string }) {
    const { openItem } = useDrawer()
    return <button type="button" onClick={() => openItem(id)}>abrir {id}</button>
  }

  it('the page comments use the giscus term pacote:<id>, the same as the drawer', () => {
    render(<Providers config={withGiscus}><ItemPage id="superpowers" /></Providers>)
    fireEvent.click(screen.getByRole('tab', { name: 'Detalhes' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Comentários' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ver comentários' }))
    expect(document.querySelector('script')!.getAttribute('data-term')).toBe('pacote:superpowers')
  })

  it('only one comments box at a time: the page box leaves while the drawer is open, and comes back closed', () => {
    history.replaceState(null, '', '/items/superpowers')
    render(<Providers config={withGiscus}><ItemPage id="superpowers" /><OpenButton id="ollama" /><ItemDrawer /></Providers>)
    fireEvent.click(screen.getByRole('tab', { name: 'Detalhes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Ver comentários' }))
    expect(document.querySelectorAll('.giscus')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'abrir ollama' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Detalhes' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ver comentários' }))
    const boxes = document.querySelectorAll('.giscus')
    expect(boxes).toHaveLength(1)
    expect(dialog.contains(boxes[0])).toBe(true)
    expect(document.querySelectorAll('script')).toHaveLength(1)
    expect(document.querySelector('script')!.getAttribute('data-term')).toBe('pacote:ollama')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelectorAll('.giscus')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Ver comentários' })).toBeTruthy()
    history.replaceState(null, '', '/')
  })

  it('the same tab in the page and in the drawer: no id twice, and the drawer sections name the drawer headings', () => {
    history.replaceState(null, '', '/items/superpowers')
    render(<Providers config={withGiscus}><ItemPage id="superpowers" /><OpenButton id="superpowers" /><ItemDrawer /></Providers>)
    for (const tab of ['Instalar', 'Vídeos2', 'Segurança', 'Detalhes']) {
      fireEvent.click(screen.getAllByRole('tab', { name: tab })[0])
      fireEvent.click(screen.getByRole('button', { name: 'abrir superpowers' }))
      const dialog = screen.getByRole('dialog')
      fireEvent.click(within(dialog).getByRole('tab', { name: tab }))
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
      expect(ids.length - new Set(ids).size, tab).toBe(0)
      for (const section of dialog.querySelectorAll('[aria-labelledby]')) {
        const target = document.getElementById(section.getAttribute('aria-labelledby')!)
        expect(target && dialog.contains(target), `${tab}: ${section.getAttribute('aria-labelledby')}`).toBe(true)
      }
      fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }))
    }
    history.replaceState(null, '', '/')
  })

  it('section headings are h2 under the page h1 and h3 under the drawer h2', () => {
    history.replaceState(null, '', '/items/superpowers')
    render(<Providers><ItemPage id="superpowers" /><OpenButton id="superpowers" /><ItemDrawer /></Providers>)
    fireEvent.click(screen.getByRole('tab', { name: 'Instalar' }))
    expect(screen.getByRole('heading', { level: 2, name: 'O que o instalador vai rodar' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Segurança' }))
    const panel = screen.getByRole('tabpanel')
    expect(panel.querySelector('h3, h4')).toBeNull()
    expect(panel.querySelector('h2')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'abrir superpowers' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Instalar' }))
    expect(within(dialog).getByRole('heading', { level: 3, name: 'O que o instalador vai rodar' })).toBeTruthy()
    history.replaceState(null, '', '/')
  })
})

describe('the author mark (operations/author-claim.md R7, R9)', () => {
  /** Runs `fn` with a claim on the real item, then puts the item back as it was. */
  function withClaim(claim: unknown, fn: () => void) {
    const item = itemById('superpowers')! as unknown as Record<string, unknown>
    const before = item.claim
    item.claim = claim
    try {
      fn()
    } finally {
      if (before === undefined) delete item.claim
      else item.claim = before
    }
  }

  it('shows "O autor revisou" with the login link on the page and in the drawer, only with reviewedAt', () => {
    withClaim({ login: 'obra', since: '2026-12-01', reviewedAt: '2026-12-05' }, () => {
      const { unmount } = render(<Providers><ItemPage id="superpowers" /></Providers>)
      const link = screen.getByRole('link', { name: 'O autor revisou: @obra no GitHub' })
      expect(link.getAttribute('href')).toBe('https://github.com/obra')
      expect(link.textContent).toBe('@obra')
      expect(link.closest('p')?.textContent).toBe('O autor revisou@obra')
      unmount()
      render(<Providers><OpenDrawer id="superpowers" /><ItemDrawer /></Providers>)
      expect(screen.getByRole('link', { name: 'O autor revisou: @obra no GitHub' })).toBeTruthy()
    })
  })

  it('an approved claim without a merged change, or a broken one, shows nothing', () => {
    for (const claim of [{ login: 'obra', since: '2026-12-01' }, { login: 'obra', since: '2026-12-05', reviewedAt: '2026-12-01' }, 'obra']) {
      withClaim(claim, () => {
        const { unmount } = render(<Providers><ItemPage id="superpowers" /></Providers>)
        expect(screen.queryByText('O autor revisou')).toBeNull()
        unmount()
      })
    }
  })

  it('the texts exist in both languages and never say safe', () => {
    expect(TEXTS['dr.claim']).toEqual(['O autor revisou', 'Reviewed by the author'])
    for (const k of ['dr.claim', 'dr.claimAria'] as const) {
      const [pt, en] = TEXTS[k]
      expect(pt.trim() && en.trim(), k).toBeTruthy()
      expect(`${pt} ${en}`, k).not.toMatch(/segur[oa]|\bsafe|\bsecure/i)
    }
  })
})

describe('route, metadata and comments (R1, R3, R6)', () => {
  it('one static page per catalog item, and no other id', () => {
    expect(dynamicParams).toBe(false)
    expect(generateStaticParams()).toEqual(ITEMS.map((m) => ({ id: m.id })))
  })

  it('title, description and canonical of the item, in English like the HTML, from its en block', async () => {
    const item = itemById('superpowers')!
    const m = await generateMetadata({ params: Promise.resolve({ id: 'superpowers' }) })
    expect(m.title).toBe(EN.name(item))
    expect(m.description).toBe(EN.tx(item, 'what'))
    expect(item.en?.what).toBeTruthy()
    expect(m.description).toBe(item.en!.what)
    expect(m.alternates?.canonical).toBe(buildPublicConfig(realConfig).brand.url ? '/items/superpowers' : undefined)
    expect(await generateMetadata({ params: Promise.resolve({ id: 'nao-existe' }) })).toEqual({})
  })

  it('the tab title follows the language, with the English name falling back to Portuguese', () => {
    const item = itemById('frontend-design')!
    expect(titleOf('/items/frontend-design', PT, 'SA')).toBe(`${PT.name(item)} · SA`)
    expect(titleOf('/items/frontend-design/', EN, 'SA')).toBe(`${EN.name(item)} · SA`)
    expect(titleOf('/items/nao-existe', PT, 'SA')).toBe('SA')
  })

  it('every new text in both languages, without seguro, segura, safe or secure (R7)', () => {
    for (const k of ['dr.page', 'dr.pageAria', 'ip.trail'] as const) {
      const [pt, en] = TEXTS[k]
      expect(pt.trim() && en.trim(), k).toBeTruthy()
      expect(`${pt} ${en}`, k).not.toMatch(/segur[oa]|\bsafe|\bsecure/i)
    }
  })
})
