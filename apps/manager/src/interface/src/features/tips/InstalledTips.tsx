// The first tips on Installed (manager/system-tips.md R12); with none, nothing shows.
import { Button } from '../../components/Button'
import { SectionHeader } from '../../components/Blocks'
import { useActions, useI18n } from '../../state/context'
import { useSystemTips } from '../../state/system-tips'
import { TipList } from './parts'

const FIRST = 3

export function InstalledTips() {
  const { t } = useI18n()
  const a = useActions()
  const { tips } = useSystemTips()
  if (!tips.length) return null
  return (
    <>
      <SectionHeader
        title={t('st.title')}
        sub={t('st.sub')}
        action={
          <Button small onClick={() => a.nav('tips')}>
            {t('st.all', tips.length)}
          </Button>
        }
      />
      <TipList tips={tips.slice(0, FIRST)} />
    </>
  )
}
