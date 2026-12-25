'use client'
// Pack card: theme, items (marking what is already installed or in the setup), whether it runs on the PC, "Instalar"
// (the pack page) and "Adicionar ao setup". The pack page (site/pack-page.md) reuses its pieces: usePackState, PackTags,
// PackRisk and PackActions.
import Link from '@/components/SiteLink'
import { Fragment, type CSSProperties } from 'react'
import { CATALOG, itemColor, themeColor, isAdvancedEntry, itemById, type Pack } from '@/lib/catalog'
import { COVER_SIZE, coverSrcSet, packCover, packRoute } from '@/lib/seo'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { Notice } from '@/components/Notice'
import { Button, buttonClasses } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { Tag, ThemeTag } from '@/components/Tag'
import { AdvancedPackNotice } from '../advanced/AdvancedNotice'
import { AppLinks } from '../app/AppLinks'
import { useHasApp } from '../app/useHasApp'
import { useDrawer } from '../drawer/DrawerProvider'
import { useInstalled } from '../installed/useInstalled'
import { VerdictRow } from '../my-pc/VerdictRow'
import { useVerdict } from '../my-pc/usePC'
import { packVerdict } from '../my-pc/verdict'
import { isBlocked, withRisk } from '../security/security'
import { useSetupActions } from '../setup/useSetup'
import { packVideos } from '@specialist-agent/core/media'
import { Videos } from '../media/VideoCard'
import { PackExample } from '../examples/PackExample'
import { ReferenceSource } from './ReferenceSource'
import { Preview } from '../media/Preview'
import media from '../media/Media.module.css'
import s from './PackCard.module.css'

function Progress({ n, total }: { n: number; total: number }) {
  const T = useT()
  const label = T.t('pk.prog', { n, tot: total })
  return (
    <div className={s.progress}>
      <div className={s.bar} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={n} aria-label={label}>
        <i style={{ width: `${total ? Math.round((n / total) * 100) : 0}%` }} />
      </div>
      <span>{label}</span>
    </div>
  )
}

/** What the card and the pack page share (site/packs.md R8 to R12, site/pack-page.md R2): the items, which are missing, the verdict and the items at risk. */
export function usePackState(pack: Pack) {
  const installed = useInstalled()
  const verdictOf = useVerdict()
  const items = pack.mods.flatMap((id) => itemById(id) ?? [])
  const missing = items.filter((m) => !installed(m.id))
  return { items, missing, nInst: items.length - missing.length, k: packVerdict(items.map((m) => verdictOf(m).k)), risk: withRisk(items) }
}

type PackState = ReturnType<typeof usePackState>

/**
 * The pack page's one-click links (site/one-click.md R15): the manager row of "Instalar na sua IA"
 * (site/install-with-ai.md R3). A blocked item stays out of the install (security-phase-2 R13).
 */
export function PackOneClick({ pack, state }: { pack: Pack; state: PackState }) {
  const installed = useInstalled()
  const hasApp = useHasApp()
  const { items, missing, nInst } = state
  const addable = missing.filter((m) => !isBlocked(m))
  if (!hasApp) return null
  return (
    <AppLinks
      ids={addable.map((m) => m.id)}
      combo={addable.length === items.length ? pack.id : undefined}
      remove={nInst ? items.filter((m) => installed(m.id)).map((m) => m.id) : undefined}
    />
  )
}

/**
 * The pack's cover (site/pack-cover.md R3, R5). It is decoration: the name, the theme and the warnings are in the HTML
 * next to it, so the `alt` is empty. The card loads it only when it comes near the screen; the pack page, at once. `first`:
 * the first card of the packs list, the largest picture of its first screen, loads at once and first (R5). The browser
 * takes the WebP copy of the size it needs (R9); `sizes` is the width of the card, the default, or of the page.
 */
const CARD_SIZES = '(max-width: 640px) 92vw, 400px'
export function PackCover({ pack, className, lazy, first, sizes = CARD_SIZES }: { pack: Pack; className?: string; lazy?: boolean; first?: boolean; sizes?: string }) {
  return <img data-cover="" className={className} src={packCover(pack)} srcSet={coverSrcSet(pack)} sizes={pack.cover ? sizes : undefined} alt="" width={COVER_SIZE.width} height={COVER_SIZE.height} loading={lazy && !first ? 'lazy' : undefined} fetchPriority={first ? 'high' : undefined} decoding="async" />
}

/** The theme ("Setup de referência" on a reference setup), "Pack da casa" and advanced-use tags (site/packs.md R14, R21). */
export function PackTags({ pack, items, className }: { pack: Pack; items: PackState['items']; className?: string }) {
  const T = useT()
  return (
    <div className={className ?? s.top}>
      {CATALOG.themes[pack.theme] && <ThemeTag color={themeColor(pack.theme)}>{pack.source ? T.t('ref.tag') : T.themeL(pack.theme)}</ThemeTag>}
      {pack.house ? <Tag kind="house">{T.t('tag.housePack')}</Tag> : null}
      {isAdvancedEntry(pack) || items.some(isAdvancedEntry) ? <Tag kind="advanced">{T.t('adv.tag')}</Tag> : null}
    </div>
  )
}

/** The warning naming each item with the `risk` seal, each one opening its drawer (site/packs.md R13). */
export function PackRisk({ risk }: { risk: PackState['risk'] }) {
  const T = useT()
  const { openItem } = useDrawer()
  if (!risk.length) return null
  return (
    <Notice kind="no">
      <Rich
        text={T.t('security.packRisk')}
        parts={{
          x: risk.map((m, i) => (
            <Fragment key={m.id}>
              {i > 0 && ', '}
              <button type="button" className="link" onClick={() => openItem(m.id)}>
                {T.name(m)}
              </button>
            </Fragment>
          )),
        }}
      />
    </Notice>
  )
}

/**
 * The progress and the add button (site/packs.md R10, R11). On the card (`card`), the "Instalar" link to the pack page
 * goes first and the add button is the second one, with no one-click links (R8). On the pack page the add button is the
 * main one and the one-click links follow it in "Instalar na sua IA" (R12, `PackOneClick`).
 */
export function PackActions({ pack, state, card }: { pack: Pack; state: PackState; card?: boolean }) {
  const T = useT()
  const { add } = useSetupActions()
  const { items, missing, nInst } = state
  // An item curation blocked stays out of the add and the one-click install (security-phase-2 R13); the rest goes.
  const blocked = missing.filter(isBlocked)
  const addable = missing.filter((m) => !isBlocked(m))
  const pending = addable.map((m) => m.id)
  const name = T.tx(pack, 'name')
  return (
    <>
      {nInst > 0 && <Progress n={nInst} total={items.length} />}
      <div className={s.actions}>
        {card && (
          // The pack's own page, where the install options are (site/pack-page.md R10).
          <Link className={buttonClasses('pri', 'sm')} href={packRoute(pack.id)} prefetch={false} aria-label={T.t('pk.installAria', { x: name })}>
            <Icon name="dl" />
            {T.t('pk.install')}
          </Link>
        )}
        {!missing.length ? (
          <span className={buttonClasses('done', 'sm')}>
            <Icon name="check" />
            {T.t('pk.allInst')}
          </span>
        ) : (
          <Button size="sm" variant={card ? undefined : 'pri'} icon="plug" disabled={!addable.length} onClick={() => add(pending, name)}>
            {addable.length && (nInst || blocked.length) ? T.tn('pk.addMiss', addable.length) : T.t('pk.add')}
          </Button>
        )}
      </div>
      {blocked.length > 0 && <p className="note" data-blocked="">{T.t('security.packBlocked', { x: blocked.map((m) => T.name(m)).join(', ') })}</p>}
    </>
  )
}

/**
 * nivel: the pack title is h3 below an h2, or h4 inside a group by theme (h3). `first`: the first card of the packs list.
 * `brief`: without the example and the videos, for the row of the home page, where the cards have one height (site/packs.md R8).
 */
export function PackCard({ pack, level = 3, first, brief }: { pack: Pack; level?: 3 | 4; first?: boolean; brief?: boolean }) {
  const H = `h${level}` as const
  const child = (level + 1) as 4 | 5
  const T = useT()
  const { setup } = useAppState()
  const installed = useInstalled()
  const state = usePackState(pack)
  const { items, k } = state
  const phrase = T.tx(pack, 'pitch')
  const name = T.tx(pack, 'name')
  const videos = packVideos(pack, items, T.lang)
  return (
    <article className={s.pack} id={`pack-${pack.id}`}>
      <PackCover pack={pack} className={s.cover} lazy first={first} />
      <PackTags pack={pack} items={items} />
      <H className={s.name}>{name}</H>
      {phrase && <p className={s.tagline}>{phrase}</p>}
      <p className={`note ${s.goal}`}>{T.tx(pack, 'goal')}</p>
      <ReferenceSource pack={pack} />
      <div className={s.mini}>
        {items.map((m) => {
          const inst = !!installed(m.id)
          const sel = setup.includes(m.id)
          return (
            <span key={m.id} className={inst ? s.inst : sel ? s.sel : undefined} style={{ '--c': itemColor(m) } as CSSProperties}>
              {inst ? <Icon name="check" /> : <i />}
              {T.name(m)}
              {inst ? <span className="sr"> ({T.t('mk.inst')})</span> : sel ? <span className="sr"> ({T.t('mk.sel')})</span> : null}
            </span>
          )
        })}
      </div>
      <VerdictRow k={k} text={T.t(`pk.${k}`)} />
      {!brief && <PackExample packId={pack.id} />}
      <AdvancedPackNotice pack={pack} items={items} />
      <PackRisk risk={state.risk} />
      {/* Only with something inside (site/preview-and-videos.md R8): with videos and no preview, it is the videos alone. */}
      {!brief && (pack.preview || videos.length > 0) && (
        <details className={media.more}>
          <summary>{T.t(pack.preview ? 'pv.more' : 'vd.h')}</summary>
          <div className={media.moreBody}>
            <Preview preview={pack.preview} id={`preview-pack-${pack.id}`} level={child} />
            <Videos videos={videos} id={`videos-pack-${pack.id}`} level={child} heading={!!pack.preview} />
          </div>
        </details>
      )}
      <PackActions pack={pack} state={state} card />
    </article>
  )
}
