import { Kind } from '../../components/Badges'
import { Button } from '../../components/Button'
import { SectionHeader } from '../../components/Blocks'
import { Row, Table, cell } from '../../components/Table'
import { useActions, useI18n, useUi } from '../../state/context'

/** Itens do Meu setup (escolhidos no site) que ainda não estão neste computador. */
export function ChosenOnSite() {
  const { t, tx, lab } = useI18n()
  const a = useActions()
  const account = useUi((s) => s.account)
  const byId = useUi((s) => s.byId)
  const ids = account.user ? account.chosen.filter((id) => byId[id]) : []
  if (!ids.length) return null
  return (
    <section aria-labelledby="chosen-h">
      <SectionHeader
        title={<span id="chosen-h">{t('chosen.title')}</span>}
        sub={t('chosen.sub')}
        action={
          ids.length > 1 && (
            <Button variant="pri" small onClick={() => void a.openPlan(ids, 'app')}>
              {t('chosen.installAll', ids.length)}
            </Button>
          )
        }
      />
      <Table>
        {ids.map((id) => {
          const m = byId[id]!
          return (
            <Row key={id} variant="web" onOpen={() => a.openItem(id)}>
              <div className={cell.nm}>
                <b>{tx(m, 'name')}</b>
                <small>
                  <Kind kind={m.kind} label={lab('tipos', m.kind)} /> · {tx(m, 'sub')}
                </small>
              </div>
              <div className={cell.acts}>
                <Button variant="pri" small onClick={(e) => (e.stopPropagation(), void a.openPlan([id], 'app'))}>
                  {t('chosen.install')}
                </Button>
                <Button variant="ghost" small title={t('chosen.dismissTip')} onClick={(e) => (e.stopPropagation(), void a.dismissChosen(id))}>
                  {t('chosen.dismiss')}
                </Button>
              </div>
            </Row>
          )
        })}
      </Table>
    </section>
  )
}
