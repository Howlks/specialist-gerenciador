// Item drawer: header, tabs (WAI-ARIA keyboard), only the sections that have content, video thumbnails and the language.
import { useEffect } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { videosToShow } from '@specialist-agent/core/media'
import { ITEMS, PACKS, itemById } from '@/lib/catalog'
import { changeState, readState } from '@/lib/state'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { Drawer } from '@/components/Drawer'
import { ItemDrawer } from '@/features/drawer/ItemDrawer'
import { useDrawer } from '@/features/drawer/DrawerProvider'
import { Preview } from '@/features/media/Preview'
import { Providers } from './support'

function Open({ id }: { id: string }) {
  const { openItem } = useDrawer()
  useEffect(() => openItem(id), [id, openItem])
  return null
}

function LanguageSwitch() {
  const { setLanguage } = useLanguage()
  return (
    <button type="button" onClick={() => setLanguage('en')}>
      to-en
    </button>
  )
}

const openDrawer = (id: string) =>
  render(
    <Providers>
      <Open id={id} />
      <LanguageSwitch />
      <ItemDrawer />
    </Providers>,
  )

const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent)
const selected = () => screen.getByRole('tab', { selected: true })
const PLACEHOLDERS = /Ainda sem prévia|No preview yet|Sem prévia/

describe('item drawer: header', () => {
  it('icon, name, owner link, kind, the "analisado" seal and the main action; nothing else up there', () => {
    openDrawer('superpowers')
    const dialog = screen.getByRole('dialog', { name: /Superpowers/ })
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Superpowers' })).toBeTruthy()
    expect(within(dialog).getByRole('link', { name: 'obra/superpowers no GitHub' }).getAttribute('href')).toBe('https://github.com/obra/superpowers')
    expect(dialog.textContent).toMatch(/Plugin/)
    expect(dialog.textContent).toMatch(/Analisado/)
    expect(dialog.textContent).not.toMatch(/seguro/i)
    const plug = within(dialog).getByRole('button', { name: 'Adicionar ao setup' })
    expect(plug.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(plug)
    expect(readState().setup).toEqual(['superpowers'])
    expect(within(dialog).getByRole('button', { name: 'No seu setup' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('item drawer: the packs that bring the item', () => {
  it('the overview lists every pack with the item, each linking to its page', () => {
    const id = PACKS.find((p) => p.mods.length)!.mods[0]
    openDrawer(id)
    const row = screen.getByText('Vem nos packs').closest('div')!
    const hrefs = within(row).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(PACKS.filter((p) => p.mods.includes(id)).map((p) => `/packs/${p.id}`))
  })
  it('no row for an item no pack brings', () => {
    const lone = ITEMS.find((i) => !PACKS.some((p) => p.mods.includes(i.id)))!
    expect(lone).toBeTruthy()
    openDrawer(lone.id)
    expect(screen.getByRole('tabpanel').textContent).not.toMatch(/Vem nos packs/)
  })
})

describe('item drawer: tabs', () => {
  it('roles, roving tabindex and the arrow, Home and End keys (wrapping)', () => {
    openDrawer('superpowers')
    expect(screen.getByRole('tablist', { name: 'Seções do projeto' })).toBeTruthy()
    expect(tabNames()).toEqual(['Visão geral', 'Instalar', 'Vídeos2', 'Segurança', 'Detalhes'])
    expect(selected().textContent).toBe('Visão geral')
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1])
    const panel = screen.getByRole('tabpanel')
    expect(panel.getAttribute('aria-labelledby')).toBe(selected().id)
    expect(selected().getAttribute('aria-controls')).toBe(panel.id)
    fireEvent.keyDown(selected(), { key: 'ArrowRight' })
    expect(selected().textContent).toBe('Instalar')
    expect(document.activeElement).toBe(selected())
    expect(screen.getByRole('heading', { name: 'O que o instalador vai rodar' })).toBeTruthy()
    fireEvent.keyDown(selected(), { key: 'End' })
    expect(selected().textContent).toBe('Detalhes')
    fireEvent.keyDown(selected(), { key: 'ArrowRight' })
    expect(selected().textContent).toBe('Visão geral')
    fireEvent.keyDown(selected(), { key: 'ArrowLeft' })
    expect(selected().textContent).toBe('Detalhes')
    fireEvent.keyDown(selected(), { key: 'Home' })
    expect(selected().textContent).toBe('Visão geral')
    fireEvent.click(screen.getByRole('tab', { name: /Segurança/ }))
    expect(screen.getByRole('tabpanel').textContent).toMatch(/Sinais de confiança/)
  })

  it('"Vídeos" only exists for an item with videos; another item opens on the overview', () => {
    const plain = ITEMS.find((m) => !videosToShow(m.videos, 'pt').length && !m.previa)!
    function Switch() {
      const { openItem } = useDrawer()
      return (
        <button type="button" onClick={() => openItem(plain.id)}>
          switch
        </button>
      )
    }
    render(
      <Providers>
        <Open id="superpowers" />
        <Switch />
        <ItemDrawer />
      </Providers>,
    )
    fireEvent.click(screen.getByRole('tab', { name: /Vídeos/ }))
    expect(selected().textContent).toMatch(/Vídeos/)
    fireEvent.click(screen.getByRole('button', { name: 'switch' }))
    expect(tabNames()).toEqual(['Visão geral', 'Instalar', 'Segurança', 'Detalhes'])
    expect(selected().textContent).toBe('Visão geral')
  })

  it('no empty placeholder in any tab, for every kind of item', () => {
    for (const kind of ['plugin', 'skill', 'mcp', 'cli', 'app', 'lib', 'mod']) {
      const item = ITEMS.find((m) => m.kind === kind)!
      const { unmount } = openDrawer(item.id)
      for (const tab of screen.getAllByRole('tab')) {
        fireEvent.click(tab)
        expect([item.id, tab.textContent, PLACEHOLDERS.test(screen.getByRole('dialog').textContent || '')]).toEqual([item.id, tab.textContent, false])
      }
      unmount()
    }
  })
})

describe('item drawer: videos', () => {
  it('each video shows its YouTube thumbnail, lazy and with no referrer; the player only after the click', () => {
    openDrawer('superpowers')
    fireEvent.click(screen.getByRole('tab', { name: /Vídeos/ }))
    const panel = screen.getByRole('tabpanel')
    const imgs = Array.from(panel.querySelectorAll('img'))
    const ids = videosToShow(itemById('superpowers')!.videos, 'pt').map((v) => new URL(v.url).searchParams.get('v'))
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(ids.map((id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`))
    for (const img of imgs) {
      expect(img.getAttribute('loading')).toBe('lazy')
      expect(img.getAttribute('referrerpolicy')).toBe('no-referrer')
    }
    expect(panel.querySelector('iframe')).toBeNull()
    expect(within(panel).getByRole('link', { name: 'Canal: Rocketseat' })).toBeTruthy()
    expect(within(panel).getAllByRole('link', { name: /Ver no YouTube/ })).toHaveLength(2)
    expect(panel.textContent).toMatch(/Em português/)
    fireEvent.click(within(panel).getAllByRole('button', { name: /Assistir aqui/ })[0]!)
    expect(panel.querySelector('iframe')!.getAttribute('src')).toBe(`https://www.youtube-nocookie.com/embed/${ids[0]}`)
    expect(panel.querySelectorAll('iframe')).toHaveLength(1)
  })
})

describe('item drawer: language', () => {
  it('the tabs, the labels and the item texts follow the language switch', () => {
    openDrawer('superpowers')
    expect(screen.getByText('Método de engenheiro sênior')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'to-en' }))
    expect(tabNames()).toEqual(['Overview', 'Install', 'Videos2', 'Security', 'Details'])
    expect(screen.getByRole('button', { name: 'Add to setup' })).toBeTruthy()
    expect(screen.getByText("A senior engineer's method")).toBeTruthy()
    expect(screen.getByRole('dialog').textContent).toMatch(/Works with/)
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(screen.getByRole('tabpanel').textContent).toMatch(/TypePlugin/)
  })
  it('in English the videos in English come first; a title stays in its own language, marked with lang', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    openDrawer('superpowers')
    fireEvent.click(screen.getByRole('tab', { name: /Videos/ }))
    const titles = Array.from(screen.getByRole('tabpanel').querySelectorAll('b[lang]'))
    expect(titles.map((b) => b.getAttribute('lang'))).toEqual(['en', 'pt-BR'])
  })
})

describe('preview gallery', () => {
  const image = (src: string) => ({ src, alt: 'Texto alternativo da imagem', altEn: 'Alternative text of the image' })
  const preview = {
    antes: image('/previas/x/antes.webp'),
    depois: image('/previas/x/depois.webp'),
    tarefa: 'Pedido de exemplo para a prévia do item',
    tarefaEn: 'Example request for the item preview',
    credito: { autor: 'Specialist Agent', licenca: 'proprio' },
  }
  it('thumbnails open a lightbox; arrows move, Esc closes and the focus goes back to the thumbnail', () => {
    render(<Providers><Preview id="p" preview={preview} /></Providers>)
    const thumbs = screen.getAllByRole('button', { name: /Ampliar/ })
    expect(thumbs).toHaveLength(2)
    expect(document.querySelector('img')!.getAttribute('loading')).toBe('lazy')
    fireEvent.click(thumbs[0]!)
    const box = document.querySelector('dialog')!
    expect(box.open).toBe(true)
    expect(within(box).getByText('Sem')).toBeTruthy()
    expect(within(box).getByText('1 de 2')).toBeTruthy()
    fireEvent.keyDown(box, { key: 'ArrowRight' })
    expect(within(box).getByText('Com')).toBeTruthy()
    expect(within(box).getByRole('img', { name: 'Texto alternativo da imagem' }).getAttribute('src')).toBe('/previas/x/depois.webp')
    fireEvent.keyDown(box, { key: 'ArrowLeft' })
    expect(within(box).getByText('Sem')).toBeTruthy()
    fireEvent.click(within(box).getByRole('button', { name: 'Próxima imagem' }))
    expect(within(box).getByText('2 de 2')).toBeTruthy()
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(box.open).toBe(false)
    expect(document.activeElement).toBe(thumbs[0])
  })
  it('inside the drawer, Esc closes only the lightbox', () => {
    let closed = 0
    render(
      <Providers>
        <Drawer open onClose={() => closed++} label="Item">
          <Preview id="p" preview={preview} />
        </Drawer>
      </Providers>,
    )
    fireEvent.click(screen.getAllByRole('button', { name: /Ampliar/ })[1]!)
    const box = document.querySelector('dialog')!
    expect(within(box).getByText('Com')).toBeTruthy()
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(box.open).toBe(false)
    expect(closed).toBe(0)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(closed).toBe(1)
  })
  it('without a preview and without a summary, nothing is drawn', () => {
    render(<Providers><Preview id="p" /></Providers>)
    expect(document.querySelector('section, img, h3')).toBeNull()
  })
})
