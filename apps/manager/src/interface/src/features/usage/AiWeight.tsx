// "Peso por IA": what each AI other than Claude Code loads in every conversation, the heaviest items first
// (manage-cursor-and-codex.md R19). These AIs give no usage history, so nothing here says an item is unused.
import { Kind, Tag } from '../../components/Badges'
import { Note, SectionHeader } from '../../components/Blocks'
import { Switch } from '../../components/Switch'
import { Row, Table, cell } from '../../components/Table'
import { AI_LABEL, busyKeys, nameOf, sourceLine, tokensText, weightByAi } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Usage.module.css'

const HEAVIEST = 8

export function AiWeight() {
  const i18n = useI18n()
  const { t, lab, fmtNum } = i18n
  const a = useActions()
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  const home = useUi((st) => st.paths.home)
  const jobs = useUi((st) => st.jobs)
  const pending = useUi((st) => st.pending)
  const groups = weightByAi(entries)
  if (!groups.length) return null
  const busy = busyKeys(jobs, pending)
  return (
    <>
      <SectionHeader title={t('u.aiTitle')} sub={t('u.aiSub')} />
      {groups.map(({ ai, list, tokens }) => (
        <section key={ai} className={s.ai} aria-labelledby={`u-ai-${ai}`}>
          <h3 id={`u-ai-${ai}`} className={s.aiHead}>
            {AI_LABEL[ai]}
            <span>{t('u.aiTotal', fmtNum(tokens), list.length)}</span>
          </h3>
          <Table>
            {list.slice(0, HEAVIEST).map((e) => {
              const name = nameOf(e, entries, byId, i18n)
              return (
                <Row key={e.key} variant="idle" onOpen={() => a.openEntry(e.key)}>
                  <div>
                    <Switch checked busy={busy.has(e.key)} label={t('toggle', name)} onChange={() => void a.toggle(e.key)} />
                  </div>
                  <div className={cell.nm}>
                    <b>{name}</b>
                    <small>{sourceLine(e, t, home)}</small>
                  </div>
                  <div>
                    <Kind kind={e.kind} label={lab('kinds', e.kind)} />
                  </div>
                  <div className={cell.meta}>{e.tokensEstimated && <Tag title={t('d.estimateTip')}>{t('d.estimate')}</Tag>}</div>
                  <div className={cell.meta}>{e.tokens == null ? t('u.noTokens') : tokensText(e, e.tokens, fmtNum) + ' tokens'}</div>
                </Row>
              )
            })}
          </Table>
          {list.length > HEAVIEST && <p className={s.ctxNote}>{t('u.aiMore', list.length - HEAVIEST)}</p>}
        </section>
      ))}
      <Note>{t('u.aiNoHistory')}</Note>
    </>
  )
}