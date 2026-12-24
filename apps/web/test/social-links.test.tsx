// The links to videos and posts in the Details tab (docs/specs/operations/social-links.md R10): plain links, both languages.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SocialLink } from '@specialist-agent/core/social-links'
import { SocialLinks } from '@/features/drawer/SocialLinks'
import { itemById } from '@/lib/catalog'
import { TEXTS } from '@/lib/i18n/texts'
import { Providers } from './support'

const item = itemById('ollama')!
const REPO = 'Howlks/specialist-gerenciador'
const link: SocialLink = { number: 7, item: 'ollama', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'Ollama <b>em 10 minutos</b>', author: 'Canal Exemplo', failingSince: '', dead: false }
const show = (props: Partial<Parameters<typeof SocialLinks>[0]>) =>
  render(
    <Providers>
      <SocialLinks item={item} links={[link]} on repository={REPO} {...props} />
    </Providers>,
  )

describe('social links on the item', () => {
  it('title, author and network, as a plain link in a new tab, with the removal request; nothing embedded', () => {
    const { container } = show({})
    const section = screen.getByRole('region', { name: 'Vídeos e posts sobre este item' })
    const a = within(section).getByRole('link', { name: /Ollama <b>em 10 minutos<\/b>.*abre o YouTube em outra aba/ })
    expect(a.getAttribute('href')).toBe(link.url)
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer nofollow ugc')
    expect(section.textContent).toContain('Canal Exemplo, no YouTube')
    const remove = new URL(within(section).getByRole('link', { name: /^Pedir a remoção do link/ }).getAttribute('href')!)
    expect(remove.searchParams.get('link')).toBe(link.url)
    expect(container.querySelector('iframe, img, script, video, b')).toBeNull()
  })
  it('no link for the item: the invitation and the prefilled form; off or without a repository, nothing', () => {
    const { unmount } = show({ links: [{ ...link, item: 'superpowers' }] })
    const section = screen.getByRole('region', { name: 'Vídeos e posts sobre este item' })
    expect(within(section).queryByRole('listitem')).toBeNull()
    expect(new URL(within(section).getByRole('link', { name: /^Sugerir um link/ }).getAttribute('href')!).searchParams.get('about')).toBe('item:ollama')
    unmount()
    const off = show({ on: false })
    expect(screen.queryByRole('region')).toBeNull()
    off.unmount()
    show({ links: [], repository: '' })
    expect(screen.queryByRole('region')).toBeNull()
  })
  it('no request to a network in the source, and every text in both languages', () => {
    const source = readFileSync(join(__dirname, '..', 'src', 'features', 'drawer', 'SocialLinks.tsx'), 'utf8')
    expect(source).not.toMatch(/fetch\(|<iframe|<img|dangerouslySetInnerHTML/)
    const keys = Object.keys(TEXTS).filter((k) => k.startsWith('social.'))
    expect(keys).toHaveLength(7)
    for (const k of keys) {
      const [pt, en] = TEXTS[k as keyof typeof TEXTS] as readonly [string, string]
      expect(pt && en && pt !== en).toBeTruthy()
    }
  })
})
