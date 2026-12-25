/** @vitest-environment jsdom */
// Preview and videos in the catalog drawer and in the packs: own card before the click, official player after.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { Preview as PreviewData } from '@specialist-agent/core/media'
import { SITE_ORIGIN } from '../../src/shared/site'
import { App } from '../../src/interface/src/App'
import { Preview, Score } from '../../src/interface/src/features/media/Media'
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

describe('preview and videos in the manager', () => {
  test('drawer of a catalog item: honest empty state and videos that only load on click', async () => {
    const { store } = await mount()
    store.set({ drawer: { id: 'n8n' } })
    const drawer = await screen.findByRole('dialog', { name: 'n8n' })
    expect(within(drawer).getByText('Ainda sem prévia')).toBeTruthy()
    expect(drawer.querySelector('iframe')).toBeNull()
    fireEvent.click(within(drawer).getByRole('tab', { name: /^Vídeos/ }))
    const buttons = within(drawer).getAllByRole('button', { name: /Assistir aqui/ })
    expect(buttons.length).toBeGreaterThanOrEqual(2)
    fireEvent.click(buttons[0]!)
    const frame = drawer.querySelector('iframe')!
    expect(frame.getAttribute('src')).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}$/)
    expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
    expect(within(drawer).getAllByRole('link', { name: 'Ver no site original' }).length).toBe(buttons.length)
  })

  test('a preview file outside /previas/<id>/ is not shown, and the files come from the content policy origin (R15)', async () => {
    const api = createDemoApi()
    const boot = await api.boot()
    // A catalog whose `site` points elsewhere does not move the preview: the content policy only accepts SITE_ORIGIN.
    const store = createStore({ ...initialState(boot), lang: 'pt', catalog: { ...boot.catalog, site: 'https://outro.example' } })
    const img = (src: string) => ({ src, alt: 'Imagem de teste da prévia', altEn: 'Preview test image' })
    const preview = (before: string, after: string, clip?: string): PreviewData => ({
      before: img(before),
      after: img(after),
      task: 'Uma tarefa',
      taskEn: 'A task',
      ...(clip ? { clip: { ...img(clip), segundos: 10 } } : {}),
      credit: { autor: 'Equipe', licenca: 'proprio' },
    })
    const show = (p: PreviewData) =>
      render(
        <AppProvider store={store} api={api}>
          <Preview preview={p} summary="Resumo do item" />
        </AppProvider>,
      ).container
    let box = show(preview('/previas/n8n/antes.webp', '/previas/n8n/depois.webp', '/previas/n8n/clipe.mp4'))
    expect([...box.querySelectorAll('img')].map((x) => x.getAttribute('src'))).toEqual([SITE_ORIGIN + '/previas/n8n/antes.webp', SITE_ORIGIN + '/previas/n8n/depois.webp'])
    expect(box.querySelector('video')!.getAttribute('src')).toBe(SITE_ORIGIN + '/previas/n8n/clipe.mp4')
    cleanup()
    for (const bad of ['x.png', '//evil.com/x.png', '.evil.com/x.png', 'https://evil.com/previas/n8n/x.png', '/previas/../x.png']) {
      box = show(preview(bad, '/previas/n8n/depois.webp'))
      expect(box.querySelector('img'), bad).toBeNull()
      expect(within(box).getByText('Resumo do item')).toBeTruthy()
      cleanup()
      box = show(preview('/previas/n8n/antes.webp', bad))
      expect(box.querySelector('img'), bad).toBeNull()
      cleanup()
    }
    // A clip outside the format drops only the clip.
    box = show(preview('/previas/n8n/antes.webp', '/previas/n8n/depois.webp', '//evil.com/c.mp4'))
    expect(box.querySelectorAll('img').length).toBe(2)
    expect(box.querySelector('video')).toBeNull()
  })

  test('measured score: the section shows a measurement, and a skill without one says so (core/eval-score.md R12, R13)', async () => {
    const api = createDemoApi()
    const boot = await api.boot()
    const store = createStore({ ...initialState(boot), lang: 'pt' })
    const item = boot.catalog.items.find((m) => m.kind === 'skill')!
    const evaluation = { ...{ task: 'Crie uma página de preços com três planos.', taskEn: 'Build a pricing page with three plans.', model: 'test-model', evaluatedOn: '2026-12-20', commit: 'a'.repeat(40), runs: 10, without: { success: 55, tokens: 12000 }, with: { success: 90, tokens: 9000 } }, gain: 35 }
    const show = (m: typeof item) =>
      render(
        <AppProvider store={store} api={api}>
          <Score item={m} />
        </AppProvider>,
      ).container
    expect(show({ ...item, evaluation: undefined }).textContent).toBe('Nota medidaNinguém mediu esta skill ainda. A nota só aparece depois de um teste de verdade, sem e com a skill.')
    cleanup()
    expect(show({ ...item, kind: 'plugin', evaluation: undefined }).textContent).toBe('')
    cleanup()
    const text = show({ ...item, evaluation, security: undefined }).textContent
    expect(text).toMatch(/Nota medida.*\+35 pontos · −25% de tokens.*10 rodadas, test-model, 20\/12\/2026/)
    expect(text).not.toContain('mudou depois')
  })

  test('packs: preview and videos of the items inside "Prévia e vídeos"', async () => {
    await mount()
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Packs/ }))
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByText('IA grátis no seu PC'))!
    fireEvent.click(within(card).getByText('Prévia e vídeos'))
    expect(within(card).getByText(/Instala 3 itens/)).toBeTruthy()
    expect(within(card).getAllByRole('button', { name: /Assistir aqui/ }).length).toBeGreaterThanOrEqual(2)
  })
})
