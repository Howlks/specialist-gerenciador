import { useMemo } from 'react'
import { Stars } from '../../components/Badges'
import { Button } from '../../components/Button'
import { SectionHeader } from '../../components/Blocks'
import { ItemCard } from '../../components/ItemCard'
import { useJudge } from '../../hooks/useVerdict'
import { installedIds } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { suggestions } from './suggestion-rules'
import s from './Installed.module.css'

/** "Combina com o que você tem": complete packs and similar items. */
export function Suggestions() {
  const { t, tl, tx, ptx, fmtNum } = useI18n()
  const { openPlan } = useActions()
  const catalog = useUi((st) => st.catalog)
  const byId = useUi((st) => st.byId)
  const entries = useUi((st) => st.scan.entries)
  const destination = useUi((st) => st.destination)
  const judge = useJudge()
  const list = useMemo(() => suggestions(catalog, byId, installedIds(entries, destination), (m) => judge(m).k !== 'no'), [catalog, byId, entries, destination, judge])
  if (!list.length) return null
  return (
    <>
      <SectionHeader title={t('sug.title')} sub={t('sug.sub')} />
      <div className={s.sug}>
        {list.map((x) => {
          const title = x.pack ? ptx(x.pack, 'name') : tx(x.item, 'name')
          const action = x.pack ? t('a.complete') : t('a.install')
          // The button carries the name of the card for the screen reader (installed-screen.md R33). A pack card opens its first
          // missing item, so its name says the item and the pack.
          return (
            <ItemCard
              key={x.item.id + x.why}
              id={x.item.id}
              label={x.pack ? t('sug.packCard', tx(x.item, 'name'), title) : undefined}
              className={s.sugItem}
              eyebrow={<span className={s.why}>{tl('sug.' + x.why)}</span>}
              title={title}
              text={x.pack ? ptx(x.pack, 'pitch') || ptx(x.pack, 'goal') : tx(x.item, 'sub') + '. ' + tx(x.item, 'what')}
              foot={
                <>
                  {x.pack ? <span className={s.missing}>{t('sug.missing', x.ids.length)}</span> : <Stars count={x.item.gh?.stars || 0} text={fmtNum(x.item.gh?.stars)} />}
                  <Button variant="pri" small aria-label={t('a.named', action, title)} onClick={(e) => (e.stopPropagation(), void openPlan(x.ids, 'app'))}>
                    {action}
                  </Button>
                </>
              }
            />
          )
        })}
      </div>
    </>
  )
}
