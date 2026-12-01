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
import { Preview } from '../media/Preview'
import m from '../media/Media.module.css'
import s from './PackCard.module.css'

function Progress({ n, total }: { n: number; total: number }) {
  const T = useT()
  const label = T.t('pk.prog', { n, tot: total })
  return (
    <div className={s.progresso}>
      <div className={s.barra} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={n} aria-label={label}>
        <i style={{ width: `${total ? Math.round((n / total) * 100) : 0}%` }} />
      </div>
      <span>{label}</span>
    </div>
  )
}

/** nivel: the pack title is h3 below an h2, or h4 inside a group by theme (h3). */
export function PackCard({ pack, nivel = 3 }: { pack: Pack; nivel?: 3 | 4 }) {
  const H = `h${nivel}` as const
  const child = (nivel + 1) as 4 | 5
  const T = useT()
  const { setup } = useAppState()
  const installed = useInstalled()
  const verdictOf = useVerdict()
  const hasApp = useHasApp()
  const { abrirItem } = useDrawer()
  const { adicionar } = useSetupActions()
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
      <div className={s.topo}>
        {CATALOG.temas[pack.tema] && <ThemeTag cor={themeColor(pack.tema)}>{T.temaL(pack.tema)}</ThemeTag>}
        {pack.house ? <Tag tipo="casa">{T.t('tag.housePack')}</Tag> : null}
        {isAdvancedEntry(pack) || items.some(isAdvancedEntry) ? <Tag tipo="avancado">{T.t('adv.tag')}</Tag> : null}
      </div>
      <H className={s.nome}>{name}</H>
      {phrase && <p className={s.frase}>{phrase}</p>}
      <p className={`note ${s.objetivo}`}>{T.tx(pack, 'goal')}</p>
      <div className={s.mini}>
        {items.map((m) => {
          const inst = !!installed(m.id)
          const sel = setup.includes(m.id)
          return (
            <span key={m.id} className={inst ? s.inst : sel ? s.sel : undefined} style={{ '--c': itemColor(m) } as CSSProperties}>
              {inst ? <Icon nome="check" /> : <i />}
              {T.nome(m)}
              {inst ? <span className="sr"> ({T.t('mk.inst')})</span> : sel ? <span className="sr"> ({T.t('mk.sel')})</span> : null}
            </span>
          )
        })}
      </div>
      <VerdictRow k={k} texto={T.t(`pk.${k}`)} />
      <AdvancedPackNotice pack={pack} itens={items} />
      {risk.length > 0 && (
        <Notice tipo="no">
          <Rich
            texto={T.t('seg.packRisk')}
            pecas={{
              x: risk.map((m, i) => (
                <Fragment key={m.id}>
                  {i > 0 && ', '}
                  <button type="button" className="link" onClick={() => abrirItem(m.id)}>
                    {T.nome(m)}
                  </button>
                </Fragment>
              )),
            }}
          />
        </Notice>
      )}
      <details className={m.mais}>
        <summary>{T.t('pv.more')}</summary>
        <div className={m.maisCorpo}>
          <Preview
            previa={pack.previa}
            id={`previa-pack-${pack.id}`}
            nivel={child}
            resumo={T.t('pv.emptyPack', { n: items.length, lista: items.map((x) => T.nome(x)).join(', '), goal: T.tx(pack, 'goal') })}
          />
          <Videos videos={packVideos(pack, items, T.lang)} id={`videos-pack-${pack.id}`} nivel={child} />
        </div>
      </details>
      {nInst > 0 && <Progress n={nInst} total={items.length} />}
      <div className={s.acoes}>
        {!missing.length ? (
          <span className={buttonClasses('feito', 'sm')}>
            <Icon nome="check" />
            {T.t('pk.allInst')}
          </span>
        ) : (
          <Button tamanho="sm" variante="pri" icone="plug" onClick={() => adicionar(missing.map((m) => m.id), name)}>
            {nInst ? T.tn('pk.addMiss', missing.length) : T.t('pk.plug')}
          </Button>
        )}
      </div>
      {hasApp && (
        <AppLinks
          ids={missing.length ? pending : []}
          combo={missing.length === items.length ? pack.id : undefined}
          remover={nInst ? items.filter((m) => installed(m.id)).map((m) => m.id) : undefined}
        />
      )}
    </article>
  )
}
