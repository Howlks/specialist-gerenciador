/** @vitest-environment jsdom */
// Preview and videos in the catalog drawer and in the packs: own card before the click, official player after.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount() {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang: 'pt' })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return { store }
}

afterEach(cleanup)

describe('prévia e vídeos no gerenciador', () => {
  test('gaveta de um item do catálogo: vazio honesto e vídeos que só carregam no clique', async () => {
    const { store } = await mount()
    store.set({ drawer: { id: 'n8n' } })
    const drawer = await screen.findByRole('dialog', { name: 'n8n' })
    expect(within(drawer).getByText('Ainda sem prévia')).toBeTruthy()
    expect(drawer.querySelector('iframe')).toBeNull()
    const botoes = within(drawer).getAllByRole('button', { name: /Assistir aqui/ })
    expect(botoes.length).toBeGreaterThanOrEqual(2)
    fireEvent.click(botoes[0]!)
    const frame = drawer.querySelector('iframe')!
    expect(frame.getAttribute('src')).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}$/)
    expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
    expect(within(drawer).getAllByRole('link', { name: 'Ver no site original' }).length).toBe(botoes.length)
  })

  test('packs: prévia e vídeos dos itens dentro de "Prévia e vídeos"', async () => {
    await mount()
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Packs/ }))
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByText('IA grátis no seu PC'))!
    fireEvent.click(within(card).getByText('Prévia e vídeos'))
    expect(within(card).getByText(/Instala 3 itens/)).toBeTruthy()
    expect(within(card).getAllByRole('button', { name: /Assistir aqui/ }).length).toBeGreaterThanOrEqual(2)
  })
})
