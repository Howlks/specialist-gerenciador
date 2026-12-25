'use client'
// The networks as a visible row of links, for the boxes that are only about sharing: "Compartilhar" on My setup, the
// shared pack page and the profile maker (docs/specs/site/share.md R9). Same share pages as the menu; nothing loads
// from a network before the click.
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { shareLinks } from './ShareMenu'
import s from './ShareMenu.module.css'

/** `url`: the whole address to share. `name`: what it is, for the line of text. */
export function ShareRow({ url, name }: { url: string; name: string }) {
  const T = useT()
  const { brand } = useConfig()
  return (
    <ul className={s.networks} aria-label={T.t('share.on')}>
      {shareLinks(url, T.t('share.text', { x: name, brand: brand.name })).map((l) => (
        <li key={l.id}>
          <a href={l.href} target="_blank" rel="noopener noreferrer">
            {l.label}
            <span className="sr"> {T.t('hub.newTab')}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
