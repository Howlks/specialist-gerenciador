// "Dicas" (manager/system-tips.md R13): every place where Claude Code can be lighter, the greatest saving first.
import { tipsSavings } from '@specialist-agent/core/system-tips'
import { Spinner } from '../../components/Badges'
import { Card, Empty, Note } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { useActions, useI18n, useUi } from '../../state/context'
import { useSystemTips } from '../../state/system-tips'
import { TopBar } from '../shell/TopBar'
import { TipList } from './parts'
import s from './Tips.module.css'

export function TipsTop() {
  const { t } = useI18n()
  const a = useActions()
  const { dismissed } = useSystemTips()
  return <TopBar title={t('nav.tips')} sub={t('st.sub')} actions={dismissed > 0 && <Button onClick={() => void a.showDismissedTips()}>{t('st.showDismissed', dismissed)}</Button>} />
}

export function TipsBody() {
  const { t, fmtNum } = useI18n()
  const { tips, dismissed } = useSystemTips()
  const usage = useUi((st) => st.usage)
  const failed = useUi((st) => st.usageError)
  const reading = !usage && !failed
  const saves = tipsSavings(tips)
  return (
    <>
      {reading && (
        <p className={s.reading} role="status">
          <Spinner /> {t('st.reading')}
        </p>
      )}
      {tips.length > 0 ? (
        <>
          {saves > 0 && (
            <div className={s.sum}>
              <Card>
                <p className={s.total}>{t('st.total', fmtNum(saves))}</p>
              </Card>
            </div>
          )}
          <TipList tips={tips} />
        </>
      ) : (
        !reading && <Empty title={t('st.none')}>{<p>{t(dismissed ? 'st.noneDismissed' : 'st.noneSub')}</p>}</Empty>
      )}
      {!reading && !usage?.[30]?.files && <Note>{t('st.noHistory')}</Note>}
      <Note>{t('st.local')}</Note>
    </>
  )
}
