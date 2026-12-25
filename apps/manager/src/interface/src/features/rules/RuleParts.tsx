// What a rule does to a file and its whole text: the same in the rule's own window and in the install plan.
import type { RuleTargetView } from '../../../../shared/types'
import { showHidden } from '@specialist-agent/core/private-catalog'
import { useI18n } from '../../state/context'
import s from './Rules.module.css'

/** One file: what happens to it, and what the person should know about it. */
export function Target({ target: x, who }: { target: RuleTargetView; who: string }) {
  const { t, tl, fmtNum } = useI18n()
  return (
    <li>
      <b>{who}</b>
      <code>{x.file}</code>
      <span>{tl(`ri.a.${x.action}`)}</span>
      {x.over && <span className={s.warn}>{t('ri.over', fmtNum(x.over))}</span>}
      {x.hides && <span className={s.warn}>{t('ri.hides', x.hides)}</span>}
      {x.shared && x.action !== 'same' && <span className={s.warn}>{t('ri.shared')}</span>}
    </li>
  )
}

/** The whole text, with invisible characters written out. It scrolls: a named region the keyboard reaches. */
export function RuleText({ text, label }: { text: string; label: string }) {
  return (
    <pre tabIndex={0} role="region" aria-label={label}>
      {showHidden(text)}
    </pre>
  )
}
