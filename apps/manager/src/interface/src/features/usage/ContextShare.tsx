import { useEffect } from 'react'
import { LARGE_WINDOW, SMALL_WINDOW, contextShare, isContextWindow } from '@specialist-agent/core/context-window'
import { Card } from '../../components/Blocks'
import { Segmented } from '../../components/Segmented'
import { contextTokens, weighsOnContext } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Usage.module.css'

type Choice = 'auto' | typeof SMALL_WINDOW | typeof LARGE_WINDOW

/**
 * "Seus itens ocupam cerca de N% do contexto antes da primeira mensagem" (usage.md R24 to R27): the R13 numbers of what is
 * enabled against the window of the default model, or the one the person picked. Shown on Usage and on Installed.
 */
export function ContextShare() {
  const { t, fmtNum } = useI18n()
  const a = useActions()
  const entries = useUi((st) => st.scan.entries)
  const details = useUi((st) => st.details)
  const context = useUi((st) => st.scan.context)
  const setting = useUi((st) => st.settings.contextWindow)
  const sum = contextTokens(entries, details)
  // A plugin's number only comes from `claude plugin details`: fetched one at a time, without opening the drawer (R13).
  const ask = sum.toLoad.join('\n')
  useEffect(() => {
    if (ask) void a.loadTokens(ask.split('\n'))
  }, [a, ask])
  if (!entries.some(weighsOnContext)) return null
  const picked = isContextWindow(setting) ? setting : null
  const size = picked ?? context?.window ?? LARGE_WINDOW
  const share = contextShare(sum.tokens, size)
  const n = fmtNum(sum.tokens)
  // The window reads like its button: "1 milhão", not the compact "1 mi".
  const w = size === SMALL_WINDOW ? t('ctx.small') : size === LARGE_WINDOW ? t('ctx.large') : fmtNum(size)
  const model = context?.model || ''
  const why = picked
    ? t('ctx.whyPicked', w)
    : !context || context.reason === 'none'
      ? t('ctx.whyNone', w)
      : context.reason === 'disabled'
        ? t('ctx.whyDisabled', w)
        : context.reason === 'unknown'
          ? t('ctx.whyUnknown', model, w)
          : context.reason === 'suffix'
            ? t('ctx.whySuffix', model, w)
            : t('ctx.whyModel', model, w)
  const choice: Choice = picked ?? 'auto'
  return (
    <Card className={s.ctx}>
      <div className={s.ctxHead}>
        <p className={s.ctxShare}>{share.under1 ? t('ctx.shareUnder', n, w) : t('ctx.share', share.percent, n, w)}</p>
        <Segmented<Choice>
          label={t('ctx.window')}
          value={choice}
          onChange={(v) => void a.saveSettings({ contextWindow: v === 'auto' ? null : v })}
          options={[
            { value: 'auto', label: t('ctx.auto') },
            { value: SMALL_WINDOW, label: t('ctx.small') },
            { value: LARGE_WINDOW, label: t('ctx.large') },
          ]}
        />
      </div>
      <p className={s.ctxNote}>
        {why} {t('ctx.estimate')}
        {sum.outside > 0 && <> {t('ctx.outside', sum.outside)}</>}
        {sum.measuring > 0 && <> {t('ctx.measuring', sum.measuring)}</>}
      </p>
      <p className={s.ctxNote}>{t('ctx.session')}</p>
    </Card>
  )
}
