'use client'
// Small image gallery: thumbnails that open a lightbox (a native <dialog>, so the browser keeps focus inside and Esc
// closes it). Arrows move between the images; closing gives the focus back to the thumbnail that opened it.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import s from './Gallery.module.css'

export interface GalleryImage {
  src: string
  alt: string
  /** Short visible caption ("Sem", "Com"). */
  caption: string
}

export function Gallery({ images, label }: { images: readonly GalleryImage[]; label: string }) {
  const T = useT()
  const [index, setIndex] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const thumbs = useRef<(HTMLButtonElement | null)[]>([])
  const opener = useRef(0)
  const n = images.length
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    // jsdom and old browsers have no showModal: the open attribute is enough there.
    if (index !== null && !d.open) {
      if (typeof d.showModal === 'function') d.showModal()
      else d.setAttribute('open', '')
    } else if (index === null && d.open) {
      if (typeof d.close === 'function') d.close()
      else d.removeAttribute('open')
      // Only after the dialog closes: while it is open, the page behind it cannot take the focus.
      thumbs.current[opener.current]?.focus()
    }
  }, [index])
  if (!n) return null
  const open = (i: number) => {
    opener.current = i
    setIndex(i)
  }
  const close = () => setIndex(null)
  const go = (step: number) => setIndex((i) => (i === null ? i : (i + step + n) % n))
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      go(e.key === 'ArrowRight' ? 1 : -1)
    } else if (e.key === 'Escape') {
      // Only the lightbox closes: the drawer under it must not see this Esc.
      e.preventDefault()
      e.stopPropagation()
      close()
    }
  }
  const current = index === null ? null : images[index]
  return (
    <>
      <ul className={s.thumbs} aria-label={label}>
        {images.map((im, i) => (
          <li key={im.src}>
            <button
              type="button"
              ref={(b) => {
                thumbs.current[i] = b
              }}
              className={s.thumb}
              onClick={() => open(i)}
              aria-label={T.t('gal.open', { x: `${im.caption}: ${im.alt}` })}
            >
              <img src={im.src} alt="" loading="lazy" decoding="async" />
              <span className={s.zoom} aria-hidden="true">
                <Icon name="search" />
              </span>
            </button>
            <span className={s.caption} aria-hidden="true">
              {im.caption}
            </span>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className={s.box}
        aria-label={current ? `${label}: ${current.caption}` : label}
        onClose={close}
        onKeyDown={onKey}
        onClick={(e) => {
          if (e.target === e.currentTarget) close()
        }}
      >
        {current && index !== null && (
          <div className={s.inner}>
            <div className={s.bar}>
              <p className={s.where} aria-live="polite">
                <b>{current.caption}</b>
                {n > 1 && <span>{T.t('gal.count', { i: index + 1, n })}</span>}
              </p>
              <button type="button" className={s.round} onClick={close} aria-label={T.t('ui.close')}>
                <Icon name="x" />
              </button>
            </div>
            <figure className={s.stage}>
              <img src={current.src} alt={current.alt} decoding="async" />
              <figcaption>{current.alt}</figcaption>
            </figure>
            {n > 1 && (
              <>
                <button type="button" className={`${s.round} ${s.prev}`} onClick={() => go(-1)} aria-label={T.t('gal.prev')}>
                  <Icon name="chevron" />
                </button>
                <button type="button" className={`${s.round} ${s.next}`} onClick={() => go(1)} aria-label={T.t('gal.next')}>
                  <Icon name="chevron" />
                </button>
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  )
}
