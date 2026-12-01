import { useState } from 'react'
import type { Plan, RequestOrigin } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { Button } from '../../components/Button'
import { Chips, StaticChip } from '../../components/Chip'
import { Icon } from '../../components/Icon'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { useActions, useI18n, useUi } from '../../state/context'
import { advancedPacksForPlan, advancedPacksOf, isAdvanced } from '../../lib/catalog'
import { useStepText } from '../activity/JobSteps'
import { AdvancedPlanNotice } from '../advanced/AdvancedNotice'
import { PlanItems, type PlanLine } from './PlanItems'
import { planWarnings } from './planWarnings'
import s from './Plan.module.css'

const RUNS = ['exec', 'shell', 'copy']

function PlanContent({ plan, from }: { plan: Plan; from: RequestOrigin }) {
  const { t, tx, lab, preInfo } = useI18n()
  const a = useActions()
  const byId = useUi((st) => st.byId)
  const catalog = useUi((st) => st.catalog)
  const stepText = useStepText()
  const active = plan.items.filter((i) => i.status !== 'skip')
  const lines: PlanLine[] = plan.items.map((i) => {
    const name = tx(byId[i.id], 'name') || i.name
    if (i.status === 'skip') return { key: i.id, icon: 'x', tone: 'no', name, note: i.reason || t('plan.skip') }
    if (i.status === 'manual') return { key: i.id, icon: 'hand', tone: 'slow', name, note: t('plan.manual') }
    return { key: i.id, icon: 'check', tone: 'ok', name, note: i.why ? t('plan.why', tx(byId[i.why], 'name')) : undefined }
  })
  const warns = planWarnings(plan, byId, catalog, (m) => tx(m, 'name'), t)
  // Uso avançado: os itens marcados que vão ser instalados e os packs de uso avançado que valem para eles
  // (mesmo instalando só uma parte do pack, por um código SA- ou pelo "completar") ou que vêm inteiros no plano.
  const [acked, setAcked] = useState(false)
  // Item de uso avançado só pelo pack entra para levar o aviso de rede dele (o risco é o do pack, que já aparece).
  const advItems = active.map((i) => byId[i.id]).filter((m) => !!m && (isAdvanced(m) || (advancedPacksOf(m.id, catalog.pacotes).length > 0 && !!tx(m, 'rede'))))
  const advPacks = advancedPacksForPlan(
    plan.items.map((i) => i.id),
    active.map((i) => i.id),
    catalog.pacotes,
  )
  const mustAck = advItems.length + advPacks.length > 0
  const prefix = (k: string) => (k === 'note' ? 'i ' : k === 'open' ? '→ ' : k === 'copy' ? '(terminal) $ ' : '$ ')
  const cmds = plan.steps
    .filter((st) => st.k !== 'mkdir')
    .map((st) => (st.k === 'header' ? '\n# ' + st.label : prefix(st.k) + stepText(st)))
    .join('\n')
    .trim()
  const sub = from === 'site' ? t('plan.fromSite') : from === 'link' ? t('plan.fromLink') : t('plan.sub', plan.base)
  return (
    <>
      <ModalHeader id="plan-h" title={t('plan.title', active.length)} sub={sub} />
      <ModalBody>
        <PlanItems items={lines} />
        {plan.prereqs.length > 0 && (
          <div className={s.pre}>
            <h3>{t('plan.prereqs')}</h3>
            <Chips>
              {plan.prereqs.map((x) => (
                <StaticChip key={x.id} title={preInfo(x.id)}>
                  <Icon name={x.found === true ? 'check' : x.found === false ? 'x' : 'info'} label={t(x.found === true ? 'plan.preHas' : x.found === false ? 'plan.preMissing' : 'plan.preUnknown')} />
                  {lab('prerequisitos', x.id)}
                  {x.found === false ? ' · ' + t('plan.willInstall') : ''}
                </StaticChip>
              ))}
            </Chips>
          </div>
        )}
        <AdvancedPlanNotice items={advItems} packs={advPacks} acked={acked} onAck={setAcked} />
        {warns.length > 0 && (
          <div className={s.warns}>
            {warns.map((w) => (
              <div key={w}>
                <Icon name="alert" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
        <details className={s.cmds}>
          <summary>{t('plan.cmds', plan.steps.filter((st) => RUNS.includes(st.k)).length)}</summary>
          <pre>{cmds}</pre>
        </details>
      </ModalBody>
      <ModalFooter legal={t('plan.legal')}>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" disabled={!active.length || (mustAck && !acked)} onClick={() => void a.confirmPlan(acked)}>
          {t('a.installN', active.length)}
        </Button>
      </ModalFooter>
    </>
  )
}

/** Plano de instalação para conferir antes: itens, ferramentas que faltam, avisos e comandos. */
export function PlanModal({ plan, from }: { plan: Plan | null; from: RequestOrigin }) {
  const { t } = useI18n()
  const a = useActions()
  if (!plan)
    return (
      <Modal labelledBy="plan-h">
        <ModalHeader
          id="plan-h"
          title={
            <>
              <Spinner /> {t('plan.loading')}
            </>
          }
        />
      </Modal>
    )
  return (
    <Modal labelledBy="plan-h" onClose={a.closeModal}>
      <PlanContent plan={plan} from={from} />
    </Modal>
  )
}
