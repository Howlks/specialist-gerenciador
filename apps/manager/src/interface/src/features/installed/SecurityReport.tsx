// "Relatório de segurança" (security-report.md R9): the same report as `specialist-agent report`, built by the agent.
// The view only shows what the report carries: no secret value and no home folder spelled out (R5). Saving asks the
// agent, which asks for the window key and the folder.
import type { ReactNode } from 'react'
import { Note } from '../../components/Blocks'
import { Spinner, Tag } from '../../components/Badges'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { useActions, useI18n } from '../../state/context'
import { fromLibrarySeal } from '@specialist-agent/core/context-catalog'
import type { ReportHook, ReportItem, ReportPermission, ReportSignal, SecurityReport } from '../../../../shared/types'
import s from './SecurityReport.module.css'

const AI_NAME: Record<string, string> = { claude: 'Claude Code', cursor: 'Cursor', codex: 'Codex' }

type I18n = ReturnType<typeof useI18n>

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <section className={s.section}>
      <h3>{title}</h3>
      {count ? <ul className={s.list}>{children}</ul> : <p className={s.none}>{t('rep.none')}</p>}
    </section>
  )
}

/** One line: plain words, then paths and rules in code. */
function Line({ words, code = [], tag }: { words: (string | false | undefined)[]; code?: string[]; tag?: ReactNode }) {
  return (
    <li>
      {tag}
      <span>{words.filter(Boolean).join(' · ')}</span>
      {code.map((c, i) => (
        <code key={i}>{c}</code>
      ))}
    </li>
  )
}

const findingsText = (f: Record<string, number>, { t, tl }: I18n) => {
  // The report is the library's: its levels are `atencao` and `risco`, shown under the catalog's names.
  const parts = Object.entries(f).map(([level, n]) => `${n} ${tl(`rep.level.${fromLibrarySeal(level)}`)}`)
  return parts.length ? t('rep.findings', parts.join(', ')) : t('rep.noFindings')
}

function ItemLine({ i, i18n }: { i: ReportItem; i18n: I18n }) {
  const { t, tl } = i18n
  const level = fromLibrarySeal(i.seal)
  const seal = level === 'none' ? t('rep.noSeal') : tl(`security.${level}`)
  return (
    <Line
      tag={<Tag tone={level === 'risk' ? 'risk' : 'plain'}>{seal}</Tag>}
      words={[AI_NAME[i.ai] || i.ai, tl(`rep.kind.${i.kind}`), i.name, i.scope === 'project' && t('rep.inProject'), i.checkedAt && t('rep.checkedAt', i.checkedAt), findingsText(i.findings, i18n)]}
    />
  )
}

const SignalLine = ({ x, i18n: { t, tl } }: { x: ReportSignal; i18n: I18n }) => (
  <Line tag={<Tag tone={x.kind === 'secret' ? 'risk' : 'plain'}>{tl(`rep.sig.${x.kind}`)}</Tag>} words={[AI_NAME[x.ai] || x.ai, x.event !== undefined ? t('rep.hook', x.event) : x.item, x.field]} code={x.file ? [x.file] : []} />
)

const HookLine = ({ h, i18n: { t, tl } }: { h: ReportHook; i18n: I18n }) => (
  <Line
    words={[h.event, h.matcher && t('rep.matcher', h.matcher), tl(`rep.src.${h.source}`), h.enabled ? t('rep.on') : t('rep.off'), h.item && t('rep.goesOffWith', h.item), h.addsToContext && t('rep.addsToContext')]}
    code={[h.target, h.file]}
  />
)

const PermissionLine = ({ p, i18n: { t, tl } }: { p: ReportPermission; i18n: I18n }) => (
  <Line tag={p.broad ? <Tag tone="risk">{t('rep.broad')}</Tag> : undefined} words={[tl(`rep.list.${p.list}`), tl(`rep.src.${p.source}`)]} code={[p.rule, p.file]} />
)

export function ReportView({ r }: { r: SecurityReport }) {
  const i18n = useI18n()
  const { t, tl } = i18n
  const broad = r.permissions.filter((p) => p.broad)
  return (
    <div className={s.report}>
      <p className={s.facts}>{t('rep.facts', r.date, r.version, r.catalogDate)}</p>
      <div className={s.warnings}>
        <Note icon="alert">{t('rep.warnAnalyzed')}</Note>
        <Note icon="info">{t('rep.warnOutside')}</Note>
      </div>
      <Section title={t('rep.atRisk', r.atRisk.length)} count={r.atRisk.length}>
        {r.atRisk.map((i, n) => <ItemLine key={n} i={i} i18n={i18n} />)}
      </Section>
      <Section title={t('rep.signals', r.signals.length)} count={r.signals.length}>
        {r.signals.map((x, n) => <SignalLine key={n} x={x} i18n={i18n} />)}
      </Section>
      <Section title={t('rep.fromCatalog', r.fromCatalog.length)} count={r.fromCatalog.length}>
        {r.fromCatalog.map((i, n) => <ItemLine key={n} i={i} i18n={i18n} />)}
      </Section>
      <Section title={t('rep.outside', r.outside.length)} count={r.outside.length}>
        {r.outside.map((i, n) => (
          <Line key={n} tag={<Tag>{t('rep.notRead')}</Tag>} words={[AI_NAME[i.ai] || i.ai, tl(`rep.kind.${i.kind}`), i.name, i.scope === 'project' && t('rep.inProject')]} />
        ))}
      </Section>
      <Section title={t('rep.hooks', r.hooks.length)} count={r.hooks.length}>
        {r.hooks.map((h, n) => <HookLine key={n} h={h} i18n={i18n} />)}
      </Section>
      <Section title={t('rep.permissions', r.permissions.length)} count={r.permissions.length}>
        {r.permissions.map((p, n) => <PermissionLine key={n} p={p} i18n={i18n} />)}
      </Section>
      <Section title={t('rep.bypass', r.bypass.length)} count={r.bypass.length}>
        {r.bypass.map((b, n) => <Line key={n} words={[tl(`rep.src.${b.source}`)]} code={[b.file]} />)}
      </Section>
      <Section title={t('rep.broadAllow', broad.length)} count={broad.length}>
        {broad.map((p, n) => <PermissionLine key={n} p={p} i18n={i18n} />)}
      </Section>
      {r.unreadable.length > 0 && (
        <Section title={t('rep.unreadable', r.unreadable.length)} count={r.unreadable.length}>
          {r.unreadable.map((u, n) => <Line key={n} words={[u.error]} code={[u.file]} />)}
        </Section>
      )}
    </div>
  )
}

export function SecurityReportModal({ report, failed, saving }: { report: SecurityReport | null; failed?: boolean; saving?: boolean }) {
  const { t } = useI18n()
  const a = useActions()
  return (
    <Modal labelledBy="rep-h" width={780} onClose={a.closeModal}>
      <ModalHeader
        id="rep-h"
        title={
          <>
            <Icon name="shield" />
            {t('rep.title')}
          </>
        }
        sub={t('rep.sub')}
      />
      <ModalBody>
        {report ? (
          <ReportView r={report} />
        ) : failed ? (
          <Note icon="alert">{t('rep.failed')}</Note>
        ) : (
          <p className={s.loading} role="status">
            <Spinner size="sm" />
            {t('rep.loading')}
          </p>
        )}
      </ModalBody>
      <ModalFooter legal={t('rep.saveNote')}>
        <Button onClick={a.closeModal}>{t('a.close')}</Button>
        <Button variant="pri" icon="folder" disabled={!report || saving} aria-busy={saving || undefined} onClick={() => void a.saveSecurityReport()}>
          {t('rep.save')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
