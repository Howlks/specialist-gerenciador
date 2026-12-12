/** @vitest-environment jsdom */
// The pack cover on the Packs screen (docs/specs/manager/packs-screen.md R18, docs/specs/site/pack-cover.md R8).
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { PacksBody } from '../../src/interface/src/features/packs/PacksScreen'
import { packCoverSrc } from '../../src/interface/src/lib/catalog'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import { SITE_ORIGIN } from '../../src/shared/site'

async function mount(covers: (string | undefined)[]) {
  const api = createDemoApi()
  const initial = initialState(await api.boot())
  const pacotes = initial.catalog.pacotes.slice(0, covers.length).map((p, i) => ({ ...p, cover: covers[i] }))
  const store = createStore({ ...initial, catalog: { ...initial.catalog, pacotes } })
  const view = render(
    <AppProvider store={store} api={api}>
      <PacksBody />
    </AppProvider>,
  )
  return view.container
}

afterEach(cleanup)

describe('the pack cover (R18)', () => {
  test('only a /covers/<name>.png address, at the site origin the content policy allows', () => {
    expect(packCoverSrc({ cover: '/covers/agencia.png' })).toBe(`${SITE_ORIGIN}/covers/agencia.png`)
    expect(packCoverSrc({ cover: '/covers/theme-dev.png' })).toBe(`${SITE_ORIGIN}/covers/theme-dev.png`)
    for (const bad of [undefined, '', '/og.png', 'https://example.com/covers/a.png', '/covers/../x.png', '/covers/A.png', '/covers/a.jpg', '//evil/covers/a.png']) expect(packCoverSrc({ cover: bad })).toBeNull()
  })

  test('each card with a cover shows it first, with an empty alt, its size, lazy and with no referrer; a card without one shows none', async () => {
    const container = await mount(['/covers/agencia.png', undefined])
    const [withCover, without] = screen.getAllByRole('article')
    const img = withCover!.querySelector('img')!
    expect(withCover!.firstElementChild).toBe(img)
    expect(img.getAttribute('src')).toBe(`${SITE_ORIGIN}/covers/agencia.png`)
    expect(img.getAttribute('alt')).toBe('')
    expect([img.getAttribute('width'), img.getAttribute('height')]).toEqual(['1200', '630'])
    expect(img.getAttribute('loading')).toBe('lazy')
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(without!.querySelector('img')).toBeNull()
    expect(container.querySelectorAll('img').length).toBe(1)
  })

  test('without network (the image fails), the card stays, without the cover', async () => {
    await mount(['/covers/agencia.png'])
    const card = screen.getByRole('article')
    fireEvent.error(card.querySelector('img')!)
    expect(card.querySelector('img')).toBeNull()
    expect(card.querySelector('h2')!.textContent).toBeTruthy()
  })
})
