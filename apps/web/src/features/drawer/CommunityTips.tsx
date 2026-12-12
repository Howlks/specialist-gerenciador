'use client'
// "Dicas da comunidade" in the Details tab of the drawer and of the item page (operations/community-tips.md R14, R15):
// the approved tips of catalog/tips.json, read at build time, as plain text. Nothing is fetched in the browser (R20).
import rawTips from '../../../../../catalog/tips.json'
import { readTips, sendTipUrl, tipsFor, type TipsFile } from '@specialist-agent/core/community-tips'
import { itemExists, type Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { usePanelScope } from './panel-scope'
import d from './ItemDrawer.module.css'
import s from './CommunityTips.module.css'

/** The tips the build read: the core check again against the site's own catalog. */
export const TIPS: TipsFile = readTips(rawTips, { itemExists })

export function CommunityTips({ item, file = TIPS }: { item: Item; file?: TipsFile }) {
  const T = useT()
  const { id, H } = usePanelScope()
  if (!file.enabled) return null
  const tips = tipsFor(file, 'item', item.id)
  const send = sendTipUrl(file.repository, 'item', item.id)
  const heading = id(`tips-${item.id}`)
  return (
    <section className={d.block} aria-labelledby={heading}>
      <H id={heading} className={d.h}>
        {T.t('tips.h')}
      </H>
      {tips.length ? (
        <ul className={s.list}>
          {tips.map((tip) => (
            <li key={tip.number} className={s.tip}>
              {/* Third-party text: always a plain text node, never markup or a link. */}
              <p className={s.text}>{tip.text}</p>
              <p className={s.meta}>
                <span>{T.t('tips.by', { x: tip.author })}</span>
                {tip.createdAt && <time dateTime={tip.createdAt}>{T.data(tip.createdAt)}</time>}
                <a className={s.link} href={tip.url} target="_blank" rel="noopener noreferrer">
                  {T.t('tips.github')}
                  <span className="sr"> {T.t('report.newTab')}</span>
                </a>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="note">{T.t('tips.empty')}</p>
      )}
      {send && (
        <div className="row-btns">
          <Button size="sm" icon="github" href={send} external rel="noopener noreferrer" aria-label={`${T.t('tips.send')} ${T.t('report.newTab')}`}>
            {T.t('tips.send')}
          </Button>
        </div>
      )}
    </section>
  )
}
