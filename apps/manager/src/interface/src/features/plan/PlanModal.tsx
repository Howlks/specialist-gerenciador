import { useState } from 'react'
import { AI_LABEL } from '@specialist-agent/core/ai-recipe'
import type { Limits } from '@specialist-agent/core/sandbox'
import { planRuleGoes } from '../../../../shared/rule-plan'
import type { InstallAi, Plan, RequestOrigin } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { Note } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Chips, StaticChip } from '../../components/Chip'
import { Icon } from '../../components/Icon'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { useActions, useI18n, useUi } from '../../state/context'
import { advancedPacksForPlan, blockedReason, isAdvanced } from '../../lib/catalog'
import { fmtNum } from '../../lib/format'
import { useStepText } from '../activity/JobSteps'
import { AdvancedPlanNotice } from '../advanced/AdvancedNotice'
import { PlanPolicy } from '../team/Policy'
import { ConnectorLimits } from './ConnectorLimits'
import { DestinationPicker } from './Destination'
import { PlanItems, type PlanLine } from './PlanItems'
import { PlanRules, RuleRetry, RuleRisk, useRuleReason } from './PlanRules'
import { planWarnings } from './planWarnings'
import s from './Plan.module.css'

const RUNS = ['exec', 'shell', 'copy']

function PlanContent({ plan, from, ai, limits, busy }: { plan: Plan; from: RequestOrigin; ai: InstallAi; limits: Limits | null; busy: boolean }) {
  const { t, tx, lab, preInfo, lang } = useI18n()
  const a = useActions()
  const byId = useUi((st) => st.byId)
  const catalog = useUi((st) => st.catalog)
  const stepText = useStepText()
  const ruleReason = useRuleReason()
  const active = plan.items.filter((i) => i.status !== 'skip')
  // Weight in the conversation (R23): the catalog's always-on estimate `tok` of each item that goes in.
  const tokOf = (id: string) => (typeof byId[id]?.tok === 'number' ? (byId[id]!.tok as number) : null)
  const weighed = active.map((i) => tokOf(i.id)).filter((n): n is number => n !== null)
  const weight = weighed.reduce((sum, n) => sum + n, 0)
  const unweighed = active.length - weighed.length
  const tokNote = (id: string) => (tokOf(id) ? t('plan.itemTok', fmtNum(tokOf(id), lang)) : '')
  const withTok = (id: string, note?: string) => [note, tokNote(id)].filter(Boolean).join(' · ') || undefined
  const destinations = plan.destinations ?? []
  const choice = destinations.length > 1
  const lines: PlanLine[] = plan.items.map((i) => {
    const name = tx(byId[i.id], 'name') || i.name
    // A blocked item (security-phase-2 R13) is skipped with curation's reason, in the window language.
    const blocked = blockedReason(byId[i.id], t('security.label.blocked'), lang)
    // The AI of each line only where there is a choice of AI, and only for what goes into one (R15).
    const to = choice && i.ai ? AI_LABEL[i.ai] : undefined
    if (i.status === 'skip') return { key: i.id, icon: 'x', tone: 'no', name, note: blocked || ruleReason(plan.rules?.find((r) => r.id === i.id)) || i.reason || t('plan.skip') }
    if (i.status === 'manual') return { key: i.id, icon: 'hand', tone: 'slow', name, to, note: withTok(i.id, t('plan.manual')) }
    return { key: i.id, icon: 'check', tone: 'ok', name, to, note: withTok(i.id, [plan.sandbox?.limits && plan.sandbox.ids.includes(i.id) && t('lim.tag'), i.why && t('plan.why', tx(byId[i.why], 'name'))].filter(Boolean).join(' · ') || undefined) }
  })
  const warns = planWarnings(plan, byId, catalog, (m) => tx(m, 'name'), t)
  // Advanced use: the marked items that will be installed and the advanced-use packs that apply to them
  // (even installing only part of the pack, through an SA- code or through "completar") or that come whole in the plan.
  // The check is for the plan it was made on: another plan (another AI, a changed catalog) starts over (R8).
  const [ackedPlan, setAckedPlan] = useState<Plan | null>(null)
  const acked = ackedPlan === plan
  const advItems = active.map((i) => byId[i.id]).filter((m) => !!m && isAdvanced(m))
  const advPacks = advancedPacksForPlan(
    plan.items.map((i) => i.id),
    active.map((i) => i.id),
    catalog.packs,
  )
  const advanced = advItems.length + advPacks.length > 0
  // A rule with the risk seal asks for the check on its own window, and here too (R25).
  const ruleRisk = (plan.rules ?? []).some((r) => r.plan?.warn && planRuleGoes(r))
  const mustAck = advanced || ruleRisk
  const prefix = (k: string) => (k === 'note' || k === 'fn' ? 'i ' : k === 'open' ? '→ ' : k === 'copy' ? '(terminal) $ ' : '$ ')
  const cmds = plan.steps
    .filter((st) => st.k !== 'mkdir')
    .map((st) => (st.k === 'header' ? '\n# ' + stepText(st) : prefix(st.k) + stepText(st)))
    .join('\n')
    .trim()
  const runs = plan.steps.filter((st) => RUNS.includes(st.k)).length
  // No command, only what the agent itself does (an entry in another AI's file): the line says so, instead of "(0)" (R7).
  const does = plan.steps.filter((st) => st.k !== 'header' && st.k !== 'mkdir').length
  const sub = from === 'site' ? t('plan.fromSite') : from === 'link' ? t('plan.fromLink') : t('plan.sub', plan.base)
  return (
    <>
      <ModalHeader id="plan-h" title={active.length ? t('plan.title', active.length) : t('plan.nothing')} sub={sub} />
      <ModalBody>
        <DestinationPicker value={ai} options={destinations} onChange={(to) => void a.planFor(to)} />
        <PlanPolicy plan={plan} />
        <PlanItems items={lines} />
        {/* Every item skipped: say so, instead of "Instalar 0 itens" (R10). */}
        {!active.length && !plan.refused?.length && !plan.policyProblem && <Note icon="alert">{t('plan.nothingSub')}</Note>}
        {plan.sandbox && <ConnectorLimits view={plan.sandbox} limits={limits} />}
        {weight > 0 && <Note icon="info">{t('plan.weight', fmtNum(weight, lang)) + (unweighed ? ' ' + t('plan.weightSome', unweighed) : '')}</Note>}
        {plan.prereqs.length > 0 && (
          <div className={s.pre}>
            <h3>{t('plan.prereqs')}</h3>
            <Chips>
              {plan.prereqs.map((x) => (
                <StaticChip key={x.id} title={preInfo(x.id)}>
                  <Icon name={x.found === true ? 'check' : x.found === false ? 'x' : 'info'} label={t(x.found === true ? 'plan.preHas' : x.found === false ? 'plan.preMissing' : 'plan.preUnknown')} />
                  {lab('prerequisites', x.id)}
                  {x.found === false ? ' · ' + t('plan.willInstall') : ''}
                </StaticChip>
              ))}
            </Chips>
          </div>
        )}
        {plan.rules && <RuleRetry rules={plan.rules} busy={busy} />}
        {plan.rules && <PlanRules rules={plan.rules} />}
        <AdvancedPlanNotice items={advItems} packs={advPacks} acked={acked} onAck={(on) => setAckedPlan(on ? plan : null)} />
        {ruleRisk && !advanced && <RuleRisk acked={acked} onAck={(on) => setAckedPlan(on ? plan : null)} />}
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
          <summary>{runs || !does ? t('plan.cmds', runs) : t('plan.does', does)}</summary>
          {/* It scrolls inside the modal: a named region the keyboard reaches and scrolls (R7). */}
          <pre tabIndex={0} role="region" aria-label={t('plan.cmdsLabel')}>
            {cmds}
          </pre>
        </details>
      </ModalBody>
      <ModalFooter legal={t('plan.legal')}>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" disabled={busy || !active.length || !!plan.sandbox?.problems?.length || (mustAck && !acked)} onClick={() => void a.confirmPlan(acked)}>
          {/* With nothing to install, a plain "Instalar" (R10): no "Instalar 0 itens". */}
          {active.length ? t('a.installN', active.length) : t('a.install')}
        </Button>
      </ModalFooter>
    </>
  )
}

/** Install plan to review beforehand: items, missing tools, warnings and commands. */
export function PlanModal({ plan, from, ai = 'claude', limits = null, busy = false }: { plan: Plan | null; from: RequestOrigin; ai?: InstallAi; limits?: Limits | null; busy?: boolean }) {
  const { t } = useI18n()
  const a = useActions()
  if (!plan)
    return (
      <Modal labelledBy="plan-h" onClose={a.closeModal}>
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
      <PlanContent plan={plan} from={from} ai={ai} limits={limits} busy={busy} />
    </Modal>
  )
}
