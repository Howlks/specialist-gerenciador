// Which AI an install goes into: the choice inside the plan and the line that says it on the screens that list what is missing.
import { AI_LABEL, type InstallAi } from '@specialist-agent/core/ai-recipe'
import { Banner } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Segmented } from '../../components/Segmented'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Plan.module.css'

/** "Instalar em": Claude Code and the other AIs on this computer; with only one, there is nothing to choose (R15). */
export function DestinationPicker({ value, options, onChange }: { value: InstallAi; options: readonly InstallAi[]; onChange: (ai: InstallAi) => void }) {
  const { t } = useI18n()
  if (options.length < 2) return null
  return (
    <div className={s.destination}>
      <span aria-hidden="true">{t('plan.to')}</span>
      <Segmented label={t('plan.to')} value={value} options={options.map((ai) => ({ value: ai, label: AI_LABEL[ai] }))} onChange={onChange} />
    </div>
  )
}

/** With another AI picked, "instalado" on the screen is about that AI: says which one, and the way back to Claude Code (R17). */
export function DestinationNote() {
  const { t } = useI18n()
  const a = useActions()
  const ai = useUi((st) => st.destination)
  if (ai === 'claude') return null
  return (
    <Banner
      tone="info"
      icon="info"
      action={
        <Button small onClick={a.installInClaude}>
          {t('plan.backToClaude')}
        </Button>
      }
    >
      {t('plan.toNote', AI_LABEL[ai])}
    </Banner>
  )
}