// One system tip, the same on Installed and on its own screen (manager/system-tips.md R12, R13).
import type { SystemTip } from '@specialist-agent/core/system-tips'
import { projectScopeCommand } from '@specialist-agent/core/system-tips'
import { Button } from '../../components/Button'
import { useJudge } from '../../hooks/useVerdict'
import { busyKeys, nameOf } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Tips.module.css'

/** The names and the reason of a tip, in the window's language. */
export function useTipText() {
  const i18n = useI18n()
  const { t, relDay } = i18n
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  const names = useUi((st) => st.usage?.[90]?.folderNames)
  const judge = useJudge()
  const nameByKey = (key: string) => {
    const e = entries.find((x) => x.key === key)
    return e ? nameOf(e, entries, byId, i18n) : key
  }
  return (tip: SystemTip): { name: string; why: string } => {
    const name = nameByKey(tip.target)
    const r = tip.reason
    if (r.type === 'unused') return { name, why: r.last ? t('st.unusedLast', relDay(r.last)) : t('st.unused') }
    if (r.type === 'heavy') return { name, why: r.uses === null ? t('st.heavyNoHistory') : t('st.heavy', r.uses) }
    if (r.type === 'duplicate') return { name, why: t(r.because === 'same-item' ? 'st.sameItem' : 'st.equivalent', nameByKey(r.other)) }
    if (r.type === 'scope') return { name, why: t('st.scope', names?.[r.folder] ?? r.folder, r.uses) }
    const item = byId[entries.find((x) => x.key === tip.target)?.itemId ?? '']
    return { name, why: item ? t('st.cannotRunWhy', judge(item).t) : t('st.cannotRun') }
  }
}

export function TipList({ tips }: { tips: readonly SystemTip[] }) {
  const { t, fmtNum } = useI18n()
  const a = useActions()
  const text = useTipText()
  const entries = useUi((st) => st.scan.entries)
  const jobs = useUi((st) => st.jobs)
  const pending = useUi((st) => st.pending)
  const busy = busyKeys(jobs, pending)
  return (
    <ul className={s.list}>
      {tips.map((tip) => {
        const { name, why } = text(tip)
        const id = entries.find((e) => e.key === tip.target)?.id ?? ''
        const action = tip.action === 'copy-command' ? t('st.copy') : tip.action === 'remove' ? t('a.remove') : t('st.disable')
        return (
          <li key={tip.id}>
            <div className={s.text}>
              <button type="button" className={s.name} onClick={() => a.openEntry(tip.target)}>
                {name}
              </button>
              <p>{why}</p>
              {tip.action === 'copy-command' && <code>{projectScopeCommand(id)}</code>}
            </div>
            <b className={s.saves}>{tip.saves > 0 && t('st.saves', fmtNum(tip.saves))}</b>
            <div className={s.acts}>
              <Button small disabled={busy.has(tip.target)} aria-label={t('a.named', action, name)} onClick={() => (tip.action === 'copy-command' ? void a.copyTip(tip) : a.askTip(tip))}>
                {action}
              </Button>
              <Button small variant="ghost" aria-label={t('a.named', t('st.dismiss'), name)} onClick={() => void a.dismissTip(tip.id)}>
                {t('st.dismiss')}
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
