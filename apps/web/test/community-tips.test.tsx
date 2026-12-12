// Community tips in the site drawer and on the item page (docs/specs/operations/community-tips.md R14, R15, R20, R22):
// read at build time from catalog/tips.json, shown as plain text in the Details tab, in the page language.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { useEffect } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { TipsFile } from '@specialist-agent/core/community-tips'
import { itemById } from '@/lib/catalog'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { TEXTS } from '@/lib/i18n/texts'
import { CommunityTips, TIPS } from '@/features/drawer/CommunityTips'
import { ItemDrawer } from '@/features/drawer/ItemDrawer'
import { useDrawer } from '@/features/drawer/DrawerProvider'
import { ItemPage } from '@/features/items/ItemPage'
import { Providers } from './support'

const ROOT = join(__dirname, '..', '..', '..')
const tip = (number: number, text = `Comece pelo modelo menor, dica ${number}.`) => ({
  number,
  about: { kind: 'item' as const, id: 'ollama' },
  text,
  author: 'ana-dev',
  url: `https://github.com/Howlks/specialist-gerenciador/issues/${number}`,
  createdAt: '2026-12-10',
})
const file = (extra: Partial<TipsFile> = {}): TipsFile => ({ version: 1, generatedAt: '2026-12-12T00:00:00.000Z', enabled: true, repository: 'Howlks/specialist-gerenciador', tips: [tip(4), tip(3, 'Use <b>isto</b> quando a placa for fraca.')], ...extra })

let saved: TipsFile
beforeEach(() => void (saved = { ...TIPS }))
afterEach(() => void Object.assign(TIPS, saved))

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

const tipsRegion = (root: HTMLElement, name: RegExp) => within(root).getByRole('region', { name })

describe('community tips in the site drawer (R15)', () => {
  it('the Details tab: text as plain text, the login, the date, the issue in a new tab and the prefilled form', () => {
    Object.assign(TIPS, file())
    render(
      <Providers>
        <Open id="ollama" />
        <ToEnglish />
        <ItemDrawer />
      </Providers>,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Detalhes' }))
    const section = tipsRegion(screen.getByRole('dialog'), /^Dicas da comunidade$/)
    expect(within(section).getByRole('heading', { level: 3 })).toBeTruthy()
    const items = within(section).getAllByRole('listitem')
    expect(items.map((li) => li.querySelector('p')!.textContent)).toEqual(['Comece pelo modelo menor, dica 4.', 'Use <b>isto</b> quando a placa for fraca.'])
    // Third-party text never becomes markup.
    expect(section.querySelector('b')).toBeNull()
    expect(items[0]!.textContent).toContain('por ana-dev')
    expect(items[0]!.textContent).toContain('10 de dezembro de 2026')
    const github = within(items[0]!).getByRole('link', { name: /Ver no GitHub/ })
    expect(github.getAttribute('href')).toBe('https://github.com/Howlks/specialist-gerenciador/issues/4')
    expect(github.getAttribute('target')).toBe('_blank')
    expect(github.getAttribute('rel')).toBe('noopener noreferrer')
    const send = within(section).getByRole('link', { name: /^Enviar uma dica/ })
    const url = new URL(send.getAttribute('href')!)
    expect(url.searchParams.get('template')).toBe('tip.yml')
    expect(url.searchParams.get('about')).toBe('item:ollama')
    expect(send.getAttribute('target')).toBe('_blank')
    expect(send.getAttribute('rel')).toBe('noopener noreferrer')
    fireEvent.click(screen.getByRole('button', { name: 'to-en' }))
    const en = tipsRegion(screen.getByRole('dialog'), /^Community tips$/)
    expect(en.textContent).toContain('by ana-dev')
    expect(en.textContent).toContain('December 10, 2026')
    expect(within(en).getAllByRole('link', { name: /See on GitHub/ })).toHaveLength(2)
    expect(within(en).getByRole('link', { name: /^Send a tip/ })).toBeTruthy()
    // The tip text itself is not translated.
    expect(en.textContent).toContain('Comece pelo modelo menor, dica 4.')
  })

  it('no tip for the item: the empty line and the button; another item does not get these tips', () => {
    Object.assign(TIPS, file())
    render(
      <Providers>
        <CommunityTips item={itemById('superpowers')!} />
      </Providers>,
    )
    const section = tipsRegion(document.body, /^Dicas da comunidade$/)
    expect(section.textContent).toContain('Ainda sem dicas para este item.')
    expect(within(section).queryByRole('listitem')).toBeNull()
    expect(new URL(within(section).getByRole('link', { name: /^Enviar uma dica/ }).getAttribute('href')!).searchParams.get('about')).toBe('item:superpowers')
  })

  it('off: no block, no button (R14); no repository: no button', () => {
    const { unmount } = render(
      <Providers>
        <CommunityTips item={itemById('ollama')!} file={file({ enabled: false })} />
      </Providers>,
    )
    expect(screen.queryByRole('region', { name: /Dicas da comunidade/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /Enviar uma dica/ })).toBeNull()
    unmount()
    render(
      <Providers>
        <CommunityTips item={itemById('ollama')!} file={file({ repository: '' })} />
      </Providers>,
    )
    expect(screen.getByRole('region', { name: /Dicas da comunidade/ })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /Enviar uma dica/ })).toBeNull()
  })
})

describe('community tips on the item page (R15)', () => {
  it('the same block in the Details tab, with an h2 heading', async () => {
    Object.assign(TIPS, file())
    render(
      <Providers>
        <ItemPage id="ollama" />
      </Providers>,
    )
    await act(async () => {})
    fireEvent.click(screen.getByRole('tab', { name: 'Detalhes' }))
    const section = screen.getByRole('region', { name: /^Dicas da comunidade$/ })
    expect(within(section).getByRole('heading', { level: 2, name: 'Dicas da comunidade' })).toBeTruthy()
    expect(within(section).getAllByRole('listitem')).toHaveLength(2)
  })
})

describe('the data the site reads (R11, R20, R22)', () => {
  it('the build file is on with the repository, and the block reads it at build time only', () => {
    const built = JSON.parse(readFileSync(join(ROOT, 'catalog', 'tips.json'), 'utf8'))
    expect(built.enabled).toBe(true)
    expect(TIPS.enabled).toBe(true)
    expect(TIPS.repository).toBe(built.repository)
    const source = readFileSync(join(ROOT, 'apps', 'web', 'src', 'features', 'drawer', 'CommunityTips.tsx'), 'utf8')
    expect(source).not.toMatch(/fetch\(|api\.github\.com|dangerouslySetInnerHTML/)
  })
  it('every new text in both languages, without "seguro", "segura", "safe" or "secure"', () => {
    const keys = Object.keys(TEXTS).filter((k) => k.startsWith('tips.'))
    expect(keys.sort()).toEqual(['tips.by', 'tips.empty', 'tips.github', 'tips.h', 'tips.send'])
    for (const k of keys) {
      const [pt, en] = TEXTS[k as keyof typeof TEXTS] as readonly [string, string]
      expect(pt && en && pt !== en).toBeTruthy()
      expect(`${pt} ${en}`).not.toMatch(/\bsegur[oa]\b|\bsafe\b|\bsecure\b/i)
    }
  })
})
