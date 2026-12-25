// The item guide in the drawer and on the item page (docs/specs/core/item-guide.md R10): plain words, for the chosen
// system, in both languages, and the changes hidden for an item already on the computer.
import { useEffect } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ITEMS, itemById } from '@/lib/catalog'
import { changeState } from '@/lib/state'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { ItemDrawer } from '@/features/drawer/ItemDrawer'
import { useDrawer } from '@/features/drawer/DrawerProvider'
import { Providers } from './support'

function Open({ id }: { id: string }) {
  const { openItem } = useDrawer()
  const { setLanguage } = useLanguage()
  useEffect(() => openItem(id), [id, openItem])
  return (
    <button type="button" onClick={() => setLanguage('en')}>
      to-en
    </button>
  )
}
const open = (id: string) =>
  render(
    <Providers>
      <Open id={id} />
      <ItemDrawer />
    </Providers>,
  )
const guide = (name: RegExp = /Entenda antes de instalar/) => screen.getByRole('region', { name })

describe('item guide in the drawer', () => {
  it('says what a connector is, what changes and what the analysis found, in Portuguese and then in English', () => {
    open('playwright-mcp')
    expect(guide().textContent).toMatch(/Um conector: uma ponte/)
    expect(within(guide()).getByRole('heading', { name: 'O que muda no seu computador' })).toBeTruthy()
    expect(guide().textContent).toMatch(/Nada muda antes de você confirmar/)
    expect(guide().textContent).toMatch(/npx @playwright\/mcp/)
    fireEvent.click(screen.getByText('to-en'))
    expect(guide(/Understand it before/).textContent).toMatch(/A connector: a bridge/)
    expect(guide(/Understand it before/).textContent).not.toMatch(/conector|computador/)
  })

  it('the folder and the commands follow the chosen system', () => {
    open('kokoro')
    expect(guide().textContent).toContain('C:\\Users\\você\\SpecialistAgent\\')
    fireEvent.click(within(guide()).getByRole('button', { name: 'Mac' }))
    expect(guide().textContent).toContain('/Users/você/SpecialistAgent/')
  })

  it('an item already on the computer keeps the explanation and drops the changes', () => {
    changeState((e) => ({ ...e, have: ['kokoro'] }))
    open('kokoro')
    expect(within(guide()).queryByRole('heading', { name: 'O que muda no seu computador' })).toBeNull()
    expect(within(guide()).getByRole('heading', { name: 'O que a análise achou' })).toBeTruthy()
  })

  it('an item without an analysis says so, and does not send to the Security tab', () => {
    const item = itemById('kokoro')!
    const saved = item.security
    delete (item as { security?: unknown }).security
    try {
      open('kokoro')
      expect(guide().textContent).toMatch(/ainda não passou pela análise/)
      expect(guide().textContent).not.toMatch(/aba Segurança/)
    } finally {
      Object.assign(item, { security: saved })
    }
  })

  it('says what the analysis found and leaves what was read to the Security tab, said once', () => {
    open('kokoro')
    expect(guide().textContent).toContain('O que foi lido, o que ficou de fora e os avisos estão na aba Segurança.')
    expect(guide().textContent).not.toMatch(/Leitura (completa|parcial): |Ficou de fora:/)
  })

  it('never promises safety', () => {
    for (const id of ITEMS.slice(0, 12).map((m) => m.id)) {
      const { unmount } = open(id)
      expect(guide().textContent, id).not.toMatch(/\b(segur[oa]s?|safe|secure)\b/i)
      unmount()
    }
  })
})
