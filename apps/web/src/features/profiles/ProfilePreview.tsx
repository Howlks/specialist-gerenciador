'use client'
// What a profile enables, stashes and installs, with each item's seal and the advanced-use mark, and its context
// weight (docs/specs/site/profile-showcase.md R13, R14). It only reads the catalog: nothing installs from here.
import type { PreviewItem } from '@specialist-agent/core/profile-showcase'
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Translator } from '@/lib/i18n/translate'
import { Icon } from '@/components/Icon'
import { Tag } from '@/components/Tag'
import { useDrawer } from '../drawer/DrawerProvider'
import seal from '../security/SecuritySeal.module.css'
import { previewSeal, type PreviewSeal, type ProfileView } from './data'
import s from './Profiles.module.css'

const SEAL_ORDER = ['ok', 'not-analyzed', 'warning', 'risk', 'none'] as const

/** "Analisado", "Código não lido", "Revise antes", "Risco" or "Sem selo": the same words as the item seal. */
export const sealLabel = (k: PreviewSeal, T: Translator) => (k === 'none' ? T.t('pf.noSeal') : k === 'not-analyzed' ? T.t('security.label.not-analyzed') : T.t(`security.b.${k}`))

function Seal({ k }: { k: PreviewSeal }) {
  const T = useT()
  return (
    <span className={[seal.seal, k !== 'ok' && k !== 'none' && seal[k], k === 'none' && s.noSeal].filter(Boolean).join(' ')}>
      {k !== 'none' && <Icon name={k === 'ok' ? 'shield' : 'shieldx'} />}
      {sealLabel(k, T)}
    </span>
  )
}

/** The item's name in the page language; the preview carries the Portuguese one. */
const nameOf = (i: PreviewItem, T: Translator) => {
  const item = itemById(i.id)
  return item ? T.name(item) : i.name
}

function Items({ list }: { list: PreviewItem[] }) {
  const T = useT()
  const { openItem } = useDrawer()
  return (
    <ul className={s.items}>
      {list.map((i) => (
        <li key={i.id}>
          <button type="button" className={s.itemName} onClick={() => openItem(i.id)}>
            {nameOf(i, T)}
          </button>
          <Seal k={previewSeal(i)} />
          {i.advanced && <Tag kind="advanced">{T.t('adv.tag')}</Tag>}
        </li>
      ))}
    </ul>
  )
}

/** "~1.200 tokens sempre ligados", with how many have no estimate; "sem estimativa" when none has one (R14). */
export function costText(cost: ProfileView['cost'], T: Translator): string {
  if (!cost.estimated) return T.t('pf.noEstimate')
  const n = cost.tokens.toLocaleString(T.lang === 'en' ? 'en-US' : 'pt-BR')
  const main = T.t('pf.cost', { n })
  return cost.withoutEstimate ? `${main} (${T.t('pf.costSome', { x: cost.withoutEstimate })})` : main
}

export function ProfileCost({ cost }: { cost: ProfileView['cost'] }) {
  const T = useT()
  return (
    <p className={s.cost}>
      <Icon name="spark" />
      <span className="sr">{T.t('pf.costAria')}: </span>
      {costText(cost, T)}
    </p>
  )
}

/** `level`: the heading level of its lists, one below the name of the profile. */
export function ProfilePreview({ view, level = 3 }: { view: ProfileView; level?: 3 | 4 }) {
  const T = useT()
  const H = `h${level}` as const
  const seals = SEAL_ORDER.filter((k) => view.seals[k] > 0).map((k) => `${view.seals[k]} ${sealLabel(k, T).toLowerCase()}`)
  return (
    <div className={s.preview}>
      <div>
        <H className={s.previewH}>{T.t('pf.enabledH')}</H>
        <Items list={view.enabled} />
        {view.dependencies.length > 0 && (
          <p className="note">{T.tn('pf.deps', view.dependencies.length, { x: view.dependencies.map((i) => nameOf(i, T)).join(', ') })}</p>
        )}
      </div>
      {view.stashed.length > 0 && (
        <div>
          <H className={s.previewH}>{T.t('pf.stashedH')}</H>
          <Items list={view.stashed} />
        </div>
      )}
      {view.programs.length > 0 && (
        <div>
          <H className={s.previewH}>{T.t('pf.programsH')}</H>
          <Items list={view.programs} />
        </div>
      )}
      {seals.length > 0 && <p className="note">{T.t('pf.seals', { x: seals.join(', ') })}</p>}
      {view.missing.length > 0 && <p className="note">{T.tn('pf.missing', view.missing.length)}</p>}
    </div>
  )
}
