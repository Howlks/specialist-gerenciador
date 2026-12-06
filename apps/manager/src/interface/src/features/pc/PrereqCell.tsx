import { Icon } from '../../components/Icon'
import { cx } from '../../lib/format'
import { useActions, useI18n, useUi } from '../../state/context'
import { UpdateClaudeButton, useClaudeCode, useClaudeUpdating } from '../claude/ClaudeCodeBanner'
import s from './Pc.module.css'

/** A tool of the computer with the "?" that explains what it is for and how many items use it. */
export function PrereqCell({ id, ok }: { id: string; ok: boolean | null }) {
  const { t, tl, lab, preInfo } = useI18n()
  const a = useActions()
  const open = useUi((st) => st.preHelp.has(id))
  const users = useUi((st) => st.catalog.itens.filter((m) => (m.need || []).includes(id)).length)
  const name = lab('prerequisitos', id)
  const info = preInfo(id)
  const state = ok === true ? 'y' : ok === false ? 'n' : 'u'
  const stateText = tl('pre.' + state)
  return (
    <div className={cx(s.item, open && s.open)}>
      <div className={s.head}>
        <span className={cx(s.state, s[state])} title={stateText}>
          <Icon name={ok === true ? 'check' : ok === false ? 'x' : 'info'} />
          <span className={s.sr}>{stateText}</span>
        </span>
        <b>{name}</b>
        {info && (
          <button type="button" className={s.qm} aria-expanded={open} aria-controls={'pre-' + id} title={t('pre.what', name)} aria-label={t('pre.what', name)} onClick={() => a.togglePreHelp(id)}>
            ?
          </button>
        )}
      </div>
      {id === 'claude' && <ClaudeVersion />}
      {info && open && (
        <p id={'pre-' + id}>
          {info}
          {users > 0 && <span className={s.users}> {t('pre.users', users)}</span>}
        </p>
      )}
    </div>
  )
}

/** The claude row: the installed version and, below the minimum, the out-of-date state with the button (claude-code-version.md R10). */
function ClaudeVersion() {
  const { t } = useI18n()
  const cc = useClaudeCode()
  const updating = useClaudeUpdating()
  if (!cc?.version) return null
  return (
    <>
      <p>
        {t('cc.version', cc.version)}
        {cc.outdated && <span className={s.n}> · {t('cc.old')}</span>}
      </p>
      {cc.outdated && !updating && cc.result?.kind !== 'blocked' && (
        <div>
          <UpdateClaudeButton />
        </div>
      )}
    </>
  )
}

export const preGridClass = s.pre
