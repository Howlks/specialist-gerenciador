'use client'
// Pack card: theme, items (marking what is already installed or in the setup), whether it runs on the PC and plug in.
import { Fragment, type CSSProperties } from 'react'
import { CATALOG, itemColor, themeColor, isAdvancedEntry, itemById, type Pack } from '@/lib/catalog'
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

/** nivel: the pack title is h3 below an h2, or h4 inside a group by theme (h3). */
export function PackCard({ pack, level = 3 }: { pack: Pack; level?: 3 | 4 }) {
  const H = `h${level}` as const
  const child = (level + 1) as 4 | 5
  const T = useT()
  const { setup } = useAppState()
  const installed = useInstalled()
  const verdictOf = useVerdict()
  const hasApp = useHasApp()
  const { openItem } = useDrawer()
  const { add } = useSetupActions()
  const items = pack.mods.flatMap((id) => itemById(id) ?? [])
  const missing = items.filter((m) => !installed(m.id))
  const nInst = items.length - missing.length
  const k = packVerdict(items.map((m) => verdictOf(m).k))
  const risk = withRisk(items)
  const pending = (missing.length ? missing : items).map((m) => m.id)
  const phrase = T.tx(pack, 'pitch')
  const name = T.tx(pack, 'name')
  return (
    <article className={s.pack} id={`pack-${pack.id}`}>
      <div className={s.top}>
        {CATALOG.temas[pack.tema] && <ThemeTag color={themeColor(pack.tema)}>{T.themeL(pack.tema)}</ThemeTag>}
        {pack.house ? <Tag kind="house">{T.t('tag.housePack')}</Tag> : null}
        {isAdvancedEntry(pack) || items.some(isAdvancedEntry) ? <Tag kind="advanced">{T.t('adv.tag')}</Tag> : null}
      </div>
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
      {risk.length > 0 && (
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
      )}
      <details className={media.more}>
        <summary>{T.t('pv.more')}</summary>
        <div className={media.moreBody}>
          <Preview
            preview={pack.previa}
            id={`preview-pack-${pack.id}`}
            level={child}
            summary={T.t('pv.emptyPack', { n: items.length, list: items.map((x) => T.name(x)).join(', '), goal: T.tx(pack, 'goal') })}
          />
          <Videos videos={packVideos(pack, items, T.lang)} id={`videos-pack-${pack.id}`} level={child} />
        </div>
      </details>
      {nInst > 0 && <Progress n={nInst} total={items.length} />}
      <div className={s.actions}>
        {!missing.length ? (
          <span className={buttonClasses('done', 'sm')}>
            <Icon name="check" />
            {T.t('pk.allInst')}
          </span>
        ) : (
          <Button size="sm" variant="pri" icon="plug" onClick={() => add(missing.map((m) => m.id), name)}>
            {nInst ? T.tn('pk.addMiss', missing.length) : T.t('pk.plug')}
          </Button>
        )}
      </div>
      {hasApp && (
        <AppLinks
          ids={missing.length ? pending : []}
          combo={missing.length === items.length ? pack.id : undefined}
          remove={nInst ? items.filter((m) => installed(m.id)).map((m) => m.id) : undefined}
        />
      )}
    </article>
  )
}
