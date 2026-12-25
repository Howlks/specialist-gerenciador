// The team policy in the window (core/team-policy.md R14, R15): the marks of an installed item, the reason in the drawer
// and in the plan, and the settings section with the private catalog. The agent decides; the window only shows.
import { PRODUCT_REPO } from '@specialist-agent/core/github-repo'
import type { Plan } from '../../../../shared/types'
import { Tag } from '../../components/Badges'
import { Banner, PathText, SectionHeader } from '../../components/Blocks'
import { Button, linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { useActions, useI18n, useUi } from '../../state/context'
import { SettingRow, SettingsList } from '../settings/SettingRow'
import s from './Team.module.css'

/** "Proibido" or "Exigido" on what is installed. */
export function PolicyTag({ ids }: { ids: readonly string[] }) {
  const { t, lang } = useI18n()
  const policy = useUi((st) => st.scan.policy)
  if (!policy) return null
  const why = ids.map((id) => policy.refused[id]).find(Boolean)
  if (why) return <Tag tone="risk" title={t('pol.refusedTip', why[lang])}>{t('pol.refused')}</Tag>
  return ids.some((id) => policy.required.includes(id)) ? <Tag title={t('pol.requiredTip')}>{t('pol.required')}</Tag> : null
}

/** The same in words, in the drawer. */
export function PolicyNote({ ids }: { ids: readonly string[] }) {
  const { t, lang } = useI18n()
  const policy = useUi((st) => st.scan.policy)
  const why = ids.map((id) => policy?.refused[id]).find(Boolean)
  if (!why && !ids.some((id) => policy?.required.includes(id))) return null
  return (
    <Banner tone={why ? 'warn' : 'info'} icon={why ? 'alert' : 'info'}>
      {why ? t('pol.refusedNote', why[lang]) : t('pol.requiredNote')}
    </Banner>
  )
}

/** A list of reasons, as plain text: they carry names from a file. */
export function Reasons({ list }: { list: readonly { pt: string; en: string }[] }) {
  const { lang } = useI18n()
  return (
    <>
      {list.map((r, i) => (
        <span key={i} className={s.problem}>
          {r[lang]}
        </span>
      ))}
    </>
  )
}

/** In the plan: what the policy refuses, or the policy that cannot be used. With either, nothing installs. */
export function PlanPolicy({ plan }: { plan: Plan }) {
  const { t, tx, lang } = useI18n()
  const byId = useUi((st) => st.byId)
  const name = (id: string, fallback: string) => tx(byId[id], 'name') || fallback
  if (plan.policyProblem)
    return (
      <Banner tone="bad" icon="alert" alert>
        {t('pol.invalid', plan.policyProblem.file)}
        <Reasons list={plan.policyProblem.problems} />
      </Banner>
    )
  if (!plan.refused?.length) return null
  return (
    <Banner tone="bad" icon="alert" alert>
      {t('pol.planRefused')}
      {plan.refused.map((r) => (
        <span key={r.id} className={s.problem}>
          <b>{name(r.id, r.name)}</b>: {r.why[lang]}
          {r.via ? t('pol.via', name(r.via, r.via)) : ''}
        </span>
      ))}
    </Banner>
  )
}

/** "Catálogo privado e política da equipe" in the settings: what this computer follows, and how to set it up. */
export function TeamSection() {
  const { t, tx, lang } = useI18n()
  const a = useActions()
  const own = useUi((st) => st.scan.privateCatalog)
  const policy = useUi((st) => st.scan.policy)
  const byId = useUi((st) => st.byId)
  const names = (ids: readonly string[]) => ids.map((id) => tx(byId[id], 'name') || id).join(', ')
  const refused = Object.keys(policy?.refused ?? {})
  return (
    <>
      <SectionHeader title={t('team.title')} />
      <SettingsList>
        <SettingRow
          title={t('priv.row')}
          sub={
            !own ? (
              t('priv.rowNone')
            ) : own.problems.length ? (
              <>
                {t('priv.broken')} {t('priv.brokenHow')}
                <Reasons list={own.problems} />
              </>
            ) : (
              t('priv.rowCount', own.items, own.packs)
            )
          }
        >
          {own?.url && <PathText>{own.url}</PathText>}
        </SettingRow>
        <SettingRow
          title={t('pol.row')}
          sub={
            !policy ? (
              t('pol.rowNone')
            ) : policy.problems.length ? (
              <>
                {t('pol.invalid', policy.file)}
                <Reasons list={policy.problems} />
              </>
            ) : (
              <>
                {t(policy.onlyAllowed ? 'pol.rowOnlyAllowed' : 'pol.rowOn')}
                {!policy.missing.length && !policy.off.length && !refused.length && <span className={s.problem}>{t('pol.followed')}</span>}
                {policy.missing.length > 0 && <span className={s.problem}>{t('pol.missing', names(policy.missing))}</span>}
                {policy.off.length > 0 && <span className={s.problem}>{t('pol.off', names(policy.off))}</span>}
                {refused.length > 0 && <span className={s.problem}>{t('pol.installed', names(refused))}</span>}
              </>
            )
          }
        >
          {policy && <PathText>{policy.file}</PathText>}
          {!!policy?.missing.length && (
            <Button small onClick={() => void a.openPlan(policy.missing, 'app')}>
              {t('pol.installMissing')}
            </Button>
          )}
        </SettingRow>
        <SettingRow title={t('team.guide')} sub={t('team.guideSub')}>
          <ExternalLink href={`https://github.com/${PRODUCT_REPO}/blob/main/docs/TEAMS${lang === 'pt' ? '.pt-BR' : ''}.md`} className={linkButtonClass()}>
            <Icon name="globe" />
            {t('team.guideGo')}
          </ExternalLink>
        </SettingRow>
      </SettingsList>
    </>
  )
}
