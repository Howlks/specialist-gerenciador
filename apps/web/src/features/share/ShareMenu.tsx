'use client'
// "Compartilhar" on the item and pack pages (site/share.md): a menu of plain links to each network's own share page, plus
// "Copiar link". On a touch screen with the system share sheet, the button opens that sheet instead, where Instagram is
// too. Nothing loads from the networks before a click: each one is only a link.
import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useLocalPath } from '@/lib/i18n/site-path'
import { Icon } from '@/components/Icon'
import { useToast } from '@/components/Toast'
import s from './ShareMenu.module.css'

/** The share pages of the networks, in menu order, for an address and a line of text (R2). */
export function shareLinks(url: string, text: string): { id: string; label: string; href: string }[] {
  const u = encodeURIComponent(url)
  const t = encodeURIComponent(text)
  const both = encodeURIComponent(`${text} ${url}`)
  return [
    { id: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${both}` },
    { id: 'linkedin', label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { id: 'x', label: 'X', href: `https://x.com/intent/tweet?text=${t}&url=${u}` },
    { id: 'reddit', label: 'Reddit', href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
    { id: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { id: 'threads', label: 'Threads', href: `https://www.threads.net/intent/post?text=${both}` },
    { id: 'bluesky', label: 'Bluesky', href: `https://bsky.app/intent/compose?text=${both}` },
  ]
}

/** The address to share: the page on the site's own domain, with no language or other parameter (R1). */
export const shareUrl = (site: string, path: string) => `${String(site || '').replace(/\/$/, '')}${path}`

export function ShareMenu({ path, name }: { path: string; name: string }) {
  const T = useT()
  const { brand } = useConfig()
  const notify = useToast()
  const ref = useRef<HTMLDetailsElement>(null)
  // The address of the page the person is on: the Portuguese one on /pt (R1).
  const url = shareUrl(brand.url, useLocalPath()(path))
  const text = T.t('share.text', { x: name, brand: brand.name })
  // Esc and a click outside close the menu, and Esc gives the focus back to the button (R4).
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && el.open) {
        el.open = false
        el.querySelector('summary')?.focus()
      }
    }
    const onDown = (e: PointerEvent) => {
      if (el.open && !el.contains(e.target as Node)) el.open = false
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [])
  const open = (e: MouseEvent) => {
    // A touch screen with the system sheet gets the sheet (R3); a mouse gets the menu.
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
    if (coarse && typeof navigator.share === 'function') {
      e.preventDefault()
      navigator.share({ title: name, text, url: url || location.href }).catch(() => {})
    }
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url || location.href)
      notify(T.t('share.copied'))
    } catch {
      notify(T.t('share.copyFail'))
    }
    if (ref.current) ref.current.open = false
  }
  return (
    <details ref={ref} className={s.share}>
      <summary className={s.button} onClick={open}>
        <Icon name="share" />
        {T.t('share.btn')}
      </summary>
      <div className={s.menu}>
        <p className={s.title}>{T.t('share.on')}</p>
        <ul>
          {shareLinks(url, text).map((l) => (
            <li key={l.id}>
              <a href={l.href} target="_blank" rel="noopener noreferrer">
                {l.label}
                <Icon name="ext" />
              </a>
            </li>
          ))}
        </ul>
        <button type="button" className={s.copy} onClick={copy}>
          <Icon name="copy" />
          {T.t('share.copy')}
        </button>
      </div>
    </details>
  )
}

/** The trail of a page with "Compartilhar" at the right of its row (R1). */
export function WithShare({ path, name, children }: { path: string; name: string; children: ReactNode }) {
  return (
    <div className={s.top}>
      {children}
      <ShareMenu path={path} name={name} />
    </div>
  )
}
