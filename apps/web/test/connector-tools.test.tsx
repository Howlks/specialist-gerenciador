// A connector's tools in the site drawer and on the item page (docs/specs/core/connector-tools.md R6): the author's
// list, the day it was checked and the estimate, in the page language; nothing for an item without a list.
import { useEffect } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { itemById, type Item } from '@/lib/catalog'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { ItemDrawer } from '@/features/drawer/ItemDrawer'
import { useDrawer } from '@/features/drawer/DrawerProvider'
import { ItemPage } from '@/features/items/ItemPage'
import { Providers } from './support'

const ID = 'playwright-mcp'
const LIST: Pick<Item, 'tools' | 'toolsCheckedAt' | 'toolsSource' | 'toolsTok'> = {
  tools: [
    { name: 'browser_click', desc: 'Clica num elemento da página.', descEn: 'Clicks an element on the page.' },
    { name: 'browser_close', desc: 'Fecha o navegador.' },
  ],
  toolsCheckedAt: '2026-12-01',
  toolsSource: 'author',
  toolsTok: 1234,
}
const KEYS = Object.keys(LIST) as (keyof typeof LIST)[]
let saved: Partial<Item> = {}

beforeEach(() => {
  const item = itemById(ID)!
  saved = Object.fromEntries(KEYS.map((k) => [k, item[k]]))
  Object.assign(item, LIST)
})
afterEach(() => {
  const item = itemById(ID)!
  for (const k of KEYS) {
    if (saved[k] === undefined) delete item[k]
    else Object.assign(item, { [k]: saved[k] })
  }
})

function Open({ id }: { id: string }) {
  const { openItem } = useDrawer()
  useEffect(() => openItem(id), [id, openItem])
  return null
}

function ToEnglish() {
  const { setLanguage } = useLanguage()
  return (
    <button type="button" onClick={() => setLanguage('en')}>
      to-en
    </button>
  )
}

const toolsSection = (root: HTMLElement, name: RegExp) => within(root).getByRole('region', { name })

describe('connector tools in the site drawer (R6)', () => {
  it('the author list with the date and the estimate marked as one, in Portuguese and then English', () => {
    render(
      <Providers>
        <Open id={ID} />
        <ToEnglish />
        <ItemDrawer />
      </Providers>,
    )
    const dialog = screen.getByRole('dialog')
    const section = toolsSection(dialog, /^Ferramentas$/)
    expect(within(section).getByRole('heading', { level: 3 })).toBeTruthy()
    expect(section.textContent).toContain('2 ferramentas na lista do autor, conferida em 1 de dezembro de 2026.')
    expect(within(section).getByText('browser_click')).toBeTruthy()
    expect(section.textContent).toContain('Clica num elemento da página.')
    expect(section.textContent).toMatch(/~1,2\smil tokens: estimativa só com os nomes e as descrições/)
    expect(section.textContent).toMatch(/parâmetros de cada ferramenta ficam de fora/)
    fireEvent.click(screen.getByRole('button', { name: 'to-en' }))
    const en = toolsSection(screen.getByRole('dialog'), /^Tools$/)
    expect(en.textContent).toContain("2 tools in the author's list, checked on December 1, 2026.")
    expect(en.textContent).toContain('Clicks an element on the page.')
    expect(en.textContent).toContain('Fecha o navegador.')
    expect(en.textContent).toMatch(/an estimate from the names and descriptions only/)
  })

  it('one tool reads in the singular, and an item without a list has no tools section', () => {
    Object.assign(itemById(ID)!, { tools: [LIST.tools![0]] })
    const { unmount } = render(
      <Providers>
        <Open id={ID} />
        <ItemDrawer />
      </Providers>,
    )
    expect(toolsSection(screen.getByRole('dialog'), /^Ferramentas$/).textContent).toContain('1 ferramenta na lista do autor')
    unmount()
    render(
      <Providers>
        <Open id="superpowers" />
        <ItemDrawer />
      </Providers>,
    )
    expect(within(screen.getByRole('dialog')).queryByRole('region', { name: /^Ferramentas$/ })).toBeNull()
  })
})

describe('connector tools on the item page (R6)', () => {
  it('the same section, with an h2 heading', async () => {
    render(
      <Providers>
        <ItemPage id={ID} />
      </Providers>,
    )
    await act(async () => {})
    const section = screen.getByRole('region', { name: /^Ferramentas$/ })
    expect(within(section).getByRole('heading', { level: 2, name: 'Ferramentas' })).toBeTruthy()
    expect(section.textContent).toContain('browser_close')
  })
})
