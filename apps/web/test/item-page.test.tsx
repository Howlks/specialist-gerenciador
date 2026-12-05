// The item page, /items/<id> (docs/specs/site/item-page.md): the drawer's content on a page of its own, the links to it,
// its static routes and its metadata.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useEffect } from 'react'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ITEMS, itemById } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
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

  it('"Plugar" works the same as in the drawer', () => {
    render(<Providers><ItemPage id="superpowers" /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Plugar no setup' }))
    expect(screen.getByRole('button', { name: 'Plugado no setup' }).getAttribute('aria-pressed')).toBe('true')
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

  it('?item=<id> still opens the drawer on the item page', async () => {
    history.replaceState(null, '', '/items/superpowers?item=ollama')
    render(<Providers><UrlEffects /><DrawerId /></Providers>)
    await waitFor(() => expect(document.querySelector('output')!.textContent).toBe('ollama'))
    history.replaceState(null, '', '/')
  })
})

describe('route, metadata and comments (R1, R3, R6)', () => {
  it('one static page per catalog item, and no other id', () => {
    expect(dynamicParams).toBe(false)
    expect(generateStaticParams()).toEqual(ITEMS.map((m) => ({ id: m.id })))
  })

  it('title, description and canonical of the item, in Portuguese like the HTML', async () => {
    const item = itemById('superpowers')!
    const m = await generateMetadata({ params: Promise.resolve({ id: 'superpowers' }) })
    expect(m.title).toBe(item.name)
    expect(m.description).toBe(item.what)
    expect(m.alternates?.canonical).toBe(buildPublicConfig(realConfig).marca.url ? '/items/superpowers' : undefined)
    expect(await generateMetadata({ params: Promise.resolve({ id: 'nao-existe' }) })).toEqual({})
  })

  it('the tab title follows the language, with the English name falling back to Portuguese', () => {
    const item = itemById('frontend-design')!
    expect(titleOf('/items/frontend-design', PT, 'SA')).toBe(`${PT.name(item)} · SA`)
    expect(titleOf('/items/frontend-design/', EN, 'SA')).toBe(`${EN.name(item)} · SA`)
    expect(titleOf('/items/nao-existe', PT, 'SA')).toBe('SA')
  })

  it('the comments keep the giscus term pacote:<id>, the same as the drawer', () => {
    const source = readFileSync(join(__dirname, '..', 'src', 'features', 'drawer', 'Comments.tsx'), 'utf8')
    expect(source).toMatch(/pacote:\$\{/)
  })

  it('every new text in both languages, without seguro, segura, safe or secure (R7)', () => {
    for (const k of ['dr.page', 'dr.pageAria', 'ip.trail'] as const) {
      const [pt, en] = TEXTS[k]
      expect(pt.trim() && en.trim(), k).toBeTruthy()
      expect(`${pt} ${en}`, k).not.toMatch(/segur[oa]|\bsafe|\bsecure/i)
    }
  })
})
