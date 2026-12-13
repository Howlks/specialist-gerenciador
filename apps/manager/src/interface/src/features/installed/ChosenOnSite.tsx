import { Kind } from '../../components/Badges'
import { Button } from '../../components/Button'
import { SectionHeader } from '../../components/Blocks'
import { Row, Table, cell } from '../../components/Table'
import { blockedReason } from '../../lib/catalog'
import { useActions, useI18n, useUi } from '../../state/context'

/** My setup items (chosen on the site) that are not on this computer yet. */
export function ChosenOnSite() {
  const { t, tx, lab, lang } = useI18n()
  const a = useActions()
  const account = useUi((s) => s.account)
  const byId = useUi((s) => s.byId)
  const ids = account.user ? account.chosen.filter((id) => byId[id]) : []
  if (!ids.length) return null
  // Curation blocked it (security-phase-2 R13): its button is disabled and "install all" leaves it out.
  const reason = (id: string) => blockedReason(byId[id], t('security.label.bloqueado'), lang)
  const open = ids.filter((id) => !reason(id))
  return (
    <section aria-labelledby="chosen-h">
      <SectionHeader
        title={<span id="chosen-h">{t('chosen.title')}</span>}
        sub={t('chosen.sub')}
        action={
          open.length > 1 && (
            <Button variant="pri" small onClick={() => void a.openPlan(open, 'app')}>
              {t('chosen.installAll', open.length)}
            </Button>
          )
        }
      />
      <Table>
        {ids.map((id) => {
          const m = byId[id]!
          const blocked = reason(id)
          return (
            <Row key={id} variant="web" onOpen={() => a.openItem(id)}>
              <div className={cell.nm}>
                <b>{tx(m, 'name')}</b>
                <small>
                  <Kind kind={m.kind} label={lab('kinds', m.kind)} /> · {tx(m, 'sub')}
                </small>
              </div>
              <div className={cell.acts}>
                <Button
                  variant="pri"
                  small
                  aria-label={blocked ? `: ${blocked}` : undefined}
                  title={blocked || undefined}
                  disabled={!!blocked}
                  onClick={(e) => (e.stopPropagation(), void a.openPlan([id], 'app'))}
                >
                  {blocked ? t('security.label.bloqueado') : t('chosen.install')}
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
