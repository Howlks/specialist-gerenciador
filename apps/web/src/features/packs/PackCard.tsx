'use client'
// Pack card: theme, items (marking what is already installed or in the setup), whether it runs on the PC and plug in.
// The pack page (site/pack-page.md) reuses its pieces: usePackState, PackTags, PackRisk and PackActions.
import Link from 'next/link'
import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { CATALOG, itemColor, themeColor, isAdvancedEntry, itemById, type Pack } from '@/lib/catalog'
import { COVER_SIZE, packCover, packRoute } from '@/lib/seo'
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
import { withRisk } from '../security/security'
import { useSetupActions } from '../setup/useSetup'
import { packVideos } from '@specialist-agent/core/media'
import { Videos } from '../media/VideoCard'
import { PackExample } from '../examples/PackExample'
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
 * The pack's cover (site/pack-cover.md R3, R5). It is decoration: the name, the theme and the warnings are in the HTML
 * next to it, so the `alt` is empty. The card loads it only when it comes near the screen; the pack page, at once.
 */
export function PackCover({ pack, className, lazy }: { pack: Pack; className?: string; lazy?: boolean }) {
  return <img data-cover="" className={className} src={packCover(pack)} alt="" width={COVER_SIZE.width} height={COVER_SIZE.height} loading={lazy ? 'lazy' : undefined} decoding="async" />
}

/** The theme, "Pack da casa" and advanced-use tags (site/packs.md R14, R21). */
export function PackTags({ pack, items, className }: { pack: Pack; items: PackState['items']; className?: string }) {
  const T = useT()
  return (
    <div className={className ?? s.top}>
      {CATALOG.temas[pack.tema] && <ThemeTag color={themeColor(pack.tema)}>{T.themeL(pack.tema)}</ThemeTag>}
      {pack.house ? <Tag kind="house">{T.t('tag.housePack')}</Tag> : null}
      {isAdvancedEntry(pack) || items.some(isAdvancedEntry) ? <Tag kind="advanced">{T.t('adv.tag')}</Tag> : null}
    </div>
  )
}

/** The warning naming each item with the `risco` seal, each one opening its drawer (site/packs.md R13). */
export function PackRisk({ risk }: { risk: PackState['risk'] }) {
  const T = useT()
  const { openItem } = useDrawer()
  if (!risk.length) return null
  return (
    <Notice kind="no">
      <Rich
        text={T.t('seg.packRisk')}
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

/** The progress, the main button and the one-click links (site/packs.md R10 to R12). `children` goes after the button. */
export function PackActions({ pack, state, children }: { pack: Pack; state: PackState; children?: ReactNode }) {
  const T = useT()
  const installed = useInstalled()
  const hasApp = useHasApp()
  const { add } = useSetupActions()
  const { items, missing, nInst } = state
  const pending = (missing.length ? missing : items).map((m) => m.id)
  return (
    <>
      {nInst > 0 && <Progress n={nInst} total={items.length} />}
      <div className={s.actions}>
        {!missing.length ? (
          <span className={buttonClasses('done', 'sm')}>
            <Icon name="check" />
            {T.t('pk.allInst')}
          </span>
        ) : (
          <Button size="sm" variant="pri" icon="plug" onClick={() => add(missing.map((m) => m.id), T.tx(pack, 'name'))}>
            {nInst ? T.tn('pk.addMiss', missing.length) : T.t('pk.plug')}
          </Button>
        )}
        {children}
      </div>
      {hasApp && (
        <AppLinks
          ids={missing.length ? pending : []}
          combo={missing.length === items.length ? pack.id : undefined}
          remove={nInst ? items.filter((m) => installed(m.id)).map((m) => m.id) : undefined}
        />
      )}
    </>
  )
}

/** The pack's preview, or the summary of what it brings when it has none (site/preview-and-videos.md). */
export function PackPreview({ pack, items, id, level }: { pack: Pack; items: PackState['items']; id: string; level: 2 | 3 | 4 | 5 }) {
  const T = useT()
  return <Preview preview={pack.previa} id={id} level={level} summary={T.t('pv.emptyPack', { n: items.length, list: items.map((x) => T.name(x)).join(', '), goal: T.tx(pack, 'goal') })} />
}

/** nivel: the pack title is h3 below an h2, or h4 inside a group by theme (h3). */
export function PackCard({ pack, level = 3 }: { pack: Pack; level?: 3 | 4 }) {
  const H = `h${level}` as const
  const child = (level + 1) as 4 | 5
  const T = useT()
  const { setup } = useAppState()
  const installed = useInstalled()
  const state = usePackState(pack)
  const { items, k } = state
  const phrase = T.tx(pack, 'pitch')
  const name = T.tx(pack, 'name')
  return (
    <article className={s.pack} id={`pack-${pack.id}`}>
      <PackCover pack={pack} className={s.cover} lazy />
      <PackTags pack={pack} items={items} />
      <H className={s.name}>{name}</H>
      {phrase && <p className={s.tagline}>{phrase}</p>}
      <p className={`note ${s.goal}`}>{T.tx(pack, 'goal')}</p>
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
      <PackExample packId={pack.id} />
      <AdvancedPackNotice pack={pack} items={items} />
      <PackRisk risk={state.risk} />
      <details className={media.more}>
        <summary>{T.t('pv.more')}</summary>
        <div className={media.moreBody}>
          <PackPreview pack={pack} items={items} id={`preview-pack-${pack.id}`} level={child} />
          <Videos videos={packVideos(pack, items, T.lang)} id={`videos-pack-${pack.id}`} level={child} />
        </div>
      </details>
      <PackActions pack={pack} state={state}>
        {/* The pack's own page (site/pack-page.md R10). */}
        <Link className={s.page} href={packRoute(pack.id)} prefetch={false} aria-label={T.t('pp.seeAria', { x: name })}>
          {T.t('pp.see')}
          <Icon name="chevron" />
        </Link>
      </PackActions>
    </article>
  )
}
