import { useEffect } from 'react'
import type { Entry } from '../../../../shared/types'
import { Kind } from '../../components/Badges'
import { Button } from '../../components/Button'
import { Empty, Note, SectionHeader } from '../../components/Blocks'
import { Switch } from '../../components/Switch'
import { Row, Table, cell } from '../../components/Table'
import { nameOf, sourceLine } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'

interface Props {
  idle: { e: Entry; u: { uses: number; last: string | null } }[]
  kindLabel: (k: string) => string
}

/** What is enabled and was not used in the period, with the token cost of leaving it enabled. */
export function IdleList({ idle, kindLabel }: Props) {
  const i18n = useI18n()
  const { t, relDay, fmtNum } = i18n
  const a = useActions()
  const entries = useUi((s) => s.scan.entries)
  const byId = useUi((s) => s.byId)
  const details = useUi((s) => s.details)
  const home = useUi((s) => s.paths.home)
  // A plugin only has a number through `claude plugin details`: fetches without waiting for the drawer to open.
  const noNumber = idle.filter((r) => r.e.source === 'plugin' && !r.e.tokens).map((r) => r.e.key)
  const prompt = noNumber.join('\n')
  useEffect(() => {
    if (prompt) void a.loadTokens(prompt.split('\n'))
  }, [a, prompt])
  const tokensOf = (e: Entry) => details[e.key]?.tokens || e.tokens || 0
  const reading = (e: Entry) => e.source === 'plugin' && !e.tokens && !details[e.key]
  const total = idle.reduce((n, r) => n + tokensOf(r.e), 0)
  // An item without a number (connector, plugin that Claude Code did not measure) stays out of the sum, and the note says how many.
  const outside = idle.filter((r) => !tokensOf(r.e) && !reading(r.e)).length
  return (
    <>
      <SectionHeader
        title={t('u.idleTitle')}
        sub={t('u.idleSub')}
        action={
          idle.length > 1 && (
            <Button small onClick={() => void a.disableIdle()}>
              {t('u.disableAll', idle.length)}
            </Button>
          )
        }
      />
      {idle.length ? (
        <>
          <Table>
            {idle.map(({ e, u }) => {
              const name = nameOf(e, entries, byId, i18n)
              return (
                <Row key={e.key} variant="idle" onOpen={() => a.openEntry(e.key)}>
                  <div>
                    <Switch checked label={t('toggle', name)} onChange={() => void a.toggle(e.key)} />
                  </div>
                  <div className={cell.nm}>
                    <b>{name}</b>
                    <small>{sourceLine(e, t, home)}</small>
                  </div>
                  <div>
                    <Kind kind={e.kind} label={kindLabel(e.kind)} />
                  </div>
                  <div className={cell.meta}>{u.last ? t('u.lastUsed', relDay(u.last)) : t('u.never')}</div>
                  <div className={cell.meta}>{tokensOf(e) ? '~' + fmtNum(tokensOf(e)) + ' tokens' : reading(e) ? '…' : t('u.noTokens')}</div>
                </Row>
              )
            })}
          </Table>
          {total > 0 && <Note>{outside ? t('u.tokensPart', fmtNum(total), outside) : t('u.tokens', fmtNum(total))}</Note>}
        </>
      ) : (
        <Empty>
          <p>{t('u.allUsed')}</p>
        </Empty>
      )}
    </>
  )
}
