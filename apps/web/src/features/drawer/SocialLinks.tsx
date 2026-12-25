'use client'
// "Vídeos e posts sobre este item" in the Details tab of the drawer and of the item page (operations/social-links.md R10):
// the approved links of data/social.json, read at build time, as plain links. No embed, no thumbnail and no request to a
// network: it only hears from the visitor who clicks.
import rawSocial from '../../../../../data/social.json'
import { NETWORK_NAMES, readSocial, removeLinkUrl, socialUrl, suggestLinkUrl, type SocialLink } from '@specialist-agent/core/social-links'
import { itemExists, type Item } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { TIPS } from './CommunityTips'
import { usePanelScope } from './panel-scope'
import d from './ItemDrawer.module.css'
import s from './SocialLinks.module.css'

const LINKS = readSocial(rawSocial, itemExists)

export function SocialLinks({ item, links = LINKS, on, repository = TIPS.repository }: { item: Item; links?: readonly SocialLink[]; on?: boolean; repository?: string }) {
  const T = useT()
  const { id, H } = usePanelScope()
  const shown = useConfig().community.social
  if (!(on ?? shown)) return null
  const list = links.filter((l) => l.item === item.id)
  const suggest = suggestLinkUrl(repository, item.id)
  if (!list.length && !suggest) return null
  const heading = id(`social-${item.id}`)
  return (
    <section className={d.block} aria-labelledby={heading}>
      <H id={heading} className={d.h}>
        {T.t('social.h')}
      </H>
      {list.length ? (
        <ul className={s.list}>
          {list.map((l) => {
            const network = NETWORK_NAMES[socialUrl(l.url)!.network]
            const remove = removeLinkUrl(repository, l.url)
            return (
              <li key={l.url} className={s.link}>
                <a className={s.title} href={l.url} target="_blank" rel="noopener noreferrer nofollow ugc">
                  {l.title}
                  <span className="sr"> {T.t('social.newTab', { x: network })}</span>
                </a>
                <p className={s.meta}>
                  <span>{T.t('social.by', { x: l.author, y: network })}</span>
                  {remove && (
                    <a className={s.remove} href={remove} target="_blank" rel="noopener noreferrer" aria-label={T.t('social.removeAria', { x: l.title })}>
                      {T.t('social.remove')}
                    </a>
                  )}
                </p>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="note">{T.t('social.empty')}</p>
      )}
      {suggest && (
        <div className="row-btns">
          <Button size="sm" icon="github" href={suggest} external rel="noopener noreferrer" aria-label={`${T.t('social.suggest')} ${T.t('report.newTab')}`}>
            {T.t('social.suggest')}
          </Button>
        </div>
      )}
    </section>
  )
}
