/** @vitest-environment jsdom */
// The drawer in tabs, like the site's (drawer-and-media.md R22 to R27): order and names, WAI-ARIA keyboard, empty tabs
// hidden, the language badge and the video thumbnails behind the feed switch.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { drawerTabs } from '../../src/interface/src/features/drawer/ItemDrawer'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { Feed } from '../../src/shared/types'

async function mount(feed?: (f: Feed) => Feed) {
  const api = createDemoApi()
  const boot = await api.boot()
  const base = initialState(boot)
  const store = createStore({ ...base, lang: 'pt', ...(feed ? { feed: feed(base.feed) } : {}) })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return { store, boot }
}

const tabNames = (drawer: HTMLElement) => within(drawer).getAllByRole('tab').map((x) => x.textContent)
const selected = (drawer: HTMLElement) => within(drawer).getAllByRole('tab').find((x) => x.getAttribute('aria-selected') === 'true')!

afterEach(cleanup)

describe('drawer tabs', () => {
  test('catalog item: the site order and names, a fixed header and the overview open (R22, R23)', async () => {
    const { store } = await mount()
    store.set({ drawer: { id: 'n8n' } })
    const drawer = await screen.findByRole('dialog', { name: 'n8n' })
    expect(tabNames(drawer)).toEqual(['Visão geral', 'Instalar', 'Vídeos 2', 'Segurança', 'Detalhes'])
    expect(within(drawer).getByRole('tablist').getAttribute('aria-label')).toBe('Seções do item')
    expect(selected(drawer).textContent).toBe('Visão geral')
    // The tab list is in the header, outside the body that scrolls; the body is the panel of the selected tab.
    const panel = within(drawer).getByRole('tabpanel')
    expect(panel.contains(within(drawer).getByRole('tablist'))).toBe(false)
    expect(panel.getAttribute('aria-labelledby')).toBe(selected(drawer).id)
    expect(within(drawer).getAllByRole('tab').map((x) => x.getAttribute('aria-controls'))).toEqual(Array(5).fill(panel.id))
    // Overview: what it does and the preview's honest empty state; the other tabs' content is not rendered.
    expect(within(panel).getByText('O que faz')).toBeTruthy()
    expect(within(panel).getByText('Ainda sem prévia')).toBeTruthy()
    expect(within(panel).queryByText('Estrelas')).toBeNull()
    expect(within(panel).queryByRole('button', { name: /Assistir aqui/ })).toBeNull()
  })

  test('keyboard: arrows wrap, Home and End, only the selected tab in the Tab order (R24)', async () => {
    const { store } = await mount()
    store.set({ drawer: { id: 'n8n' } })
    const drawer = await screen.findByRole('dialog', { name: 'n8n' })
    const list = within(drawer).getByRole('tablist')
    const tabIndexes = () => within(drawer).getAllByRole('tab').map((x) => x.tabIndex)
    expect(tabIndexes()).toEqual([0, -1, -1, -1, -1])
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    expect(selected(drawer).textContent).toBe('Instalar')
    expect(document.activeElement).toBe(selected(drawer))
    expect(tabIndexes()).toEqual([-1, 0, -1, -1, -1])
    expect(within(within(drawer).getByRole('tabpanel')).getByRole('button', { name: 'Instalar' })).toBeTruthy()
    fireEvent.keyDown(list, { key: 'End' })
    expect(selected(drawer).textContent).toBe('Detalhes')
    expect(within(within(drawer).getByRole('tabpanel')).getByText('Estrelas')).toBeTruthy()
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    expect(selected(drawer).textContent).toBe('Visão geral')
    fireEvent.keyDown(list, { key: 'ArrowLeft' })
    expect(selected(drawer).textContent).toBe('Detalhes')
    fireEvent.keyDown(list, { key: 'Home' })
    expect(selected(drawer).textContent).toBe('Visão geral')
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Segurança' }))
    expect(within(within(drawer).getByRole('tabpanel')).getByText('Como analisamos', { exact: false })).toBeTruthy()
    // Another thing opens on the overview again.
    store.set({ drawer: { key: 'skill:roblox-game' } })
    await waitFor(() => expect(screen.getByRole('dialog').getAttribute('aria-label')).not.toBe('n8n'))
    expect(selected(screen.getByRole('dialog')).textContent).toBe('Visão geral')
  })

  test('closing and opening again starts on Visão geral, for the same thing and after another (R24)', async () => {
    const { store } = await mount()
    store.set({ drawer: { id: 'n8n' } })
    let drawer = await screen.findByRole('dialog', { name: 'n8n' })
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Detalhes' }))
    expect(selected(drawer).textContent).toBe('Detalhes')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    store.set({ drawer: { id: 'n8n' } })
    drawer = await screen.findByRole('dialog', { name: 'n8n' })
    expect(selected(drawer).textContent).toBe('Visão geral')
    // A, then B without picking a tab, then A again.
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Detalhes' }))
    store.set({ drawer: { key: 'skill:roblox-game' } })
    await waitFor(() => expect(screen.getByRole('dialog').getAttribute('aria-label')).not.toBe('n8n'))
    store.set({ drawer: { id: 'n8n' } })
    drawer = await screen.findByRole('dialog', { name: 'n8n' })
    expect(selected(drawer).textContent).toBe('Visão geral')
  })

  test('installed thing outside the catalog: Visão geral, Instalar, Segurança and Detalhes, with no videos (R26)', async () => {
    const { store } = await mount()
    store.set({ drawer: { key: 'skill:commit-helper' } })
    const drawer = await screen.findByRole('dialog', { name: 'commit-helper' })
    expect(tabNames(drawer)).toEqual(['Visão geral', 'Instalar', 'Segurança', 'Detalhes'])
    expect(within(drawer).getByText('Writes commit messages in the team style.')).toBeTruthy()
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Instalar' }))
    expect(within(drawer).getByRole('button', { name: 'Remover' })).toBeTruthy()
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Detalhes' }))
    expect(within(drawer).getByText('Onde está')).toBeTruthy()
  })

  test('by key with a catalog item: the installed part first, then the catalog part, in each tab (R1, R25)', async () => {
    const { store } = await mount()
    store.set({ drawer: { key: 'skill:roblox-game' } })
    const drawer = await screen.findByRole('dialog')
    const panel = () => within(drawer).getByRole('tabpanel')
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Instalar' }))
    const order = Array.from(panel().querySelectorAll('button, a')).map((x) => x.textContent)
    expect(order.indexOf('Remover')).toBeLessThan(order.indexOf('GitHub'))
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Detalhes' }))
    const text = panel().textContent || ''
    expect(text.indexOf('Versão')).toBeLessThan(text.indexOf('Estrelas'))
  })

  test('drawerTabs: no video, no security section or nothing to do hides that tab (R23, R26)', async () => {
    const { boot } = await mount()
    const item = boot.catalog.items.find((x) => x.id === 'n8n')!
    const scan = { statuses: {}, previous: {} }
    const ids = (o: Parameters<typeof drawerTabs>[0]) => drawerTabs(o).map((x) => x.id)
    expect(drawerTabs({ entry: null, item, lang: 'pt', scan }).find((x) => x.id === 'videos')?.count).toBe(2)
    expect(ids({ entry: null, item: { ...item, videos: [] }, lang: 'pt', scan })).toEqual(['overview', 'install', 'security', 'details'])
    // A link outside the accepted formats does not count as a video.
    expect(ids({ entry: null, item: { ...item, videos: [{ ...item.videos![0]!, url: 'https://vimeo.com/1' }] }, lang: 'pt', scan })).not.toContain('videos')
    expect(ids({ entry: null, item: { ...item, security: undefined }, lang: 'pt', scan })).not.toContain('security')
    // A program with no action at all and nothing to analyze (a skill would still have "Na web").
    const bare = { key: 'program:x', source: 'program', id: 'x', itemId: null, kind: 'app', name: 'x', enabled: null, can: { toggle: false, update: false, remove: false, open: false } } as const
    expect(ids({ entry: { ...bare }, item: null, lang: 'pt', scan })).toEqual(['overview', 'details'])
    expect(ids({ entry: { ...bare, path: '/tmp/x', can: { ...bare.can, open: true } }, item: null, lang: 'pt', scan })).toEqual(['overview', 'install', 'details'])
  })
})

describe('videos tab', () => {
  const openVideos = async (feed?: (f: Feed) => Feed) => {
    const { store } = await mount(feed)
    store.set({ drawer: { id: 'n8n' } })
    const drawer = await screen.findByRole('dialog', { name: 'n8n' })
    fireEvent.click(within(drawer).getByRole('tab', { name: /^Vídeos/ }))
    return drawer
  }

  test('language badge: PT or EN with a spoken text, the title marked with its language (R17)', async () => {
    const drawer = await openVideos()
    expect(within(drawer).getByText('Vídeo em português')).toBeTruthy()
    expect(within(drawer).getByText('Vídeo em inglês')).toBeTruthy()
    expect(within(drawer).getByText('PT').getAttribute('aria-hidden')).toBe('true')
    const titles = Array.from(drawer.querySelectorAll('button b')).map((x) => x.getAttribute('lang'))
    expect(titles).toEqual(['pt-BR', 'en'])
  })

  test('language badge: only for pt or en, like the title lang (R17)', async () => {
    const { store } = await mount()
    const n8n = store.get().byId.n8n!
    const videos = n8n.videos!.map((v, i) => ({ ...v, language: (i ? 7 : 'es') as unknown as 'pt' }))
    store.set({ byId: { ...store.get().byId, n8n: { ...n8n, videos } }, drawer: { id: 'n8n' } })
    const drawer = await screen.findByRole('dialog', { name: 'n8n' })
    fireEvent.click(within(drawer).getByRole('tab', { name: /^Vídeos/ }))
    expect(within(drawer).getAllByRole('button', { name: /Assistir aqui/ })).toHaveLength(2)
    expect(within(drawer).queryByText(/^Vídeo em/)).toBeNull()
    expect(within(drawer).queryByText('ES')).toBeNull()
  })

  test('switch off (default): the text card, no request to YouTube before the click (R27)', async () => {
    const drawer = await openVideos()
    expect(drawer.querySelector('img')).toBeNull()
    expect(within(drawer).getAllByRole('button', { name: /Assistir aqui/ })).toHaveLength(2)
    cleanup()
    // Anything other than true in the feed keeps it off.
    const odd = await openVideos((f) => ({ ...f, app: { ...f.app, videoThumbnails: 'true' as unknown as boolean } }))
    expect(odd.querySelector('img')).toBeNull()
  })

  test('switch on: the YouTube thumbnail, lazy and with no referrer; one that fails falls back to the text card (R27)', async () => {
    const drawer = await openVideos((f) => ({ ...f, app: { ...f.app, videoThumbnails: true } }))
    const imgs = Array.from(drawer.querySelectorAll('img'))
    expect(imgs.map((x) => x.getAttribute('src'))).toEqual(['https://i.ytimg.com/vi/UDWEAMwS7rg/hqdefault.jpg', 'https://i.ytimg.com/vi/UIf-SlmMays/hqdefault.jpg'])
    for (const img of imgs) {
      expect(img.getAttribute('referrerpolicy')).toBe('no-referrer')
      expect(img.getAttribute('loading')).toBe('lazy')
      expect(img.getAttribute('alt')).toBe('')
    }
    fireEvent.error(imgs[0]!)
    expect(drawer.querySelectorAll('img')).toHaveLength(1)
    expect(within(drawer).getAllByRole('button', { name: /Assistir aqui/ })).toHaveLength(2)
    // The player still only loads on click.
    expect(drawer.querySelector('iframe')).toBeNull()
  })

  test('packs screen: the same card, thumbnails only with the switch on and "Prévia e vídeos" open (R27, packs-screen.md R16)', async () => {
    const openPack = async (feed?: (f: Feed) => Feed) => {
      await mount(feed)
      fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Packs/ }))
      const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByText('IA grátis no seu PC'))!
      return card
    }
    let card = await openPack()
    fireEvent.click(within(card).getByText('Prévia e vídeos'))
    expect(within(card).getAllByRole('button', { name: /Assistir aqui/ }).length).toBeGreaterThanOrEqual(2)
    expect(card.querySelector('img[src^="https://i.ytimg.com/"]')).toBeNull()
    cleanup()
    card = await openPack((f) => ({ ...f, app: { ...f.app, videoThumbnails: true } }))
    fireEvent.click(within(card).getByText('Prévia e vídeos'))
    const thumbs = card.querySelectorAll('img[src^="https://i.ytimg.com/"]')
    expect(thumbs.length).toBeGreaterThanOrEqual(1)
    expect(thumbs[0]!.getAttribute('referrerpolicy')).toBe('no-referrer')
  })
})
