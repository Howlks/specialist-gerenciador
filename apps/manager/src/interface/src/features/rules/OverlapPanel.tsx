// The "Sobreposição" tab (manager/rules-and-overlap.md R8 to R10; the rules are core/cross-project-overlap.md): it shows and
// suggests. The only thing it changes is storing one of the global copies, after the confirmation.
import { useEffect } from 'react'
import type { Ai, OverlapView } from '../../../../shared/types'
import { Tag } from '../../components/Badges'
import { ScanCube } from '../../components/Logo'
import { Banner, Empty, LoadingPanel, ProgressBar, SectionHeader, loadingClass } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { useActions, useI18n, useUi } from '../../state/context'
import { useKindLabel } from '../profiles/parts'
import s from './Rules.module.css'

type Group = OverlapView['ais'][number]['groups'][number]
const FILES_SHOWN = 4

function useSuggestion() {
  const { t, tl } = useI18n()
  return (g: Group): string => {
    if (g.suggestion !== 'keep-required') return [tl(`ov.s.${g.suggestion}`), g.mostUsed && t('ov.s.mostUsed', g.mostUsed)].filter(Boolean).join(' ')
    const others = g.names.filter((n) => !g.required.includes(n)).join(', ')
    return [t('ov.s.keep-required', g.required.join(', ')), g.type === 'versions' ? t('ov.s.sameVersion') : others && t('ov.s.others', others)].filter(Boolean).join(' ')
  }
}

function GroupCard({ g, ai }: { g: Group; ai: Ai }) {
  const { t, tl, fmtNum } = useI18n()
  const a = useActions()
  const kind = useKindLabel()
  const suggestion = useSuggestion()
  const kept = g.places.find((p) => p.id === g.store)
  return (
    <li className={s.group}>
      <div className={s.head}>
        <h3>{g.names.join(', ')}</h3>
        <Tag>{tl(`ov.type.${g.type}`)}</Tag>
        <Tag>{kind(g.kind)}</Tag>
        {g.leftover > 0 && <span className={s.over}>{t('ov.leftover', fmtNum(g.leftover))}</span>}
      </div>
      {g.similarity !== null && <span className={s.why}>{t('ov.alike', Math.floor(g.similarity * 100))}</span>}
      <ul className={s.places}>
        {g.places.map((p, i) => (
          <li key={`${p.path}:${p.name}:${i}`}>
            <span className={s.place}>
              {g.type === 'similar' && <b>{p.name}</b>}
              <span>{p.project === null ? t('ov.global') : t('ov.project', p.project)}</span>
              <small>
                {[
                  p.enabled ? t('rl.tokens', fmtNum(p.tokens)) : t('ov.off'),
                  g.type === 'versions' && p.path === g.newest && t('ov.newest'),
                  p.differs.length > 0 && t('ov.differs', p.differs.slice(0, FILES_SHOWN).join(', '), Math.max(0, p.differs.length - FILES_SHOWN)),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </span>
            <code>{p.path}</code>
          </li>
        ))}
      </ul>
      {g.uses30 && <span className={s.why}>{t('ov.uses', g.names.map((n) => (g.names.length > 1 ? `${n} ${fmtNum(g.uses30![n])}` : fmtNum(g.uses30![n]))).join(', '))}</span>}
      <div className={s.suggest}>
        <p>{suggestion(g)}</p>
        {g.store && (
          <Button small onClick={() => void a.askProfile({ mode: 'store', ai, id: g.store!, name: kept?.name ?? g.names[0]! })}>
            {t('ov.store')}
          </Button>
        )}
      </div>
    </li>
  )
}

export function OverlapPanel() {
  const { t } = useI18n()
  const { loadOverlap } = useActions()
  const v = useUi((st) => st.overlap)
  const failed = useUi((st) => st.overlapError)
  const reading = useUi((st) => st.overlapReading)
  // Only on opening: it reads every project, so a scan does not start it again.
  useEffect(() => void loadOverlap(), [loadOverlap])
  const retry = <Button onClick={() => void loadOverlap()}>{t('rl.retry')}</Button>
  if (!v)
    return failed && !reading ? (
      <Empty title={t('ov.error')}>
        <p>{t('rl.errorSub')}</p>
        {retry}
      </Empty>
    ) : (
      <LoadingPanel visual={<ScanCube />} title={t('ov.loading')} sub={t('ov.loadingSub')}>
        <ProgressBar label={t('ov.loading')} className={loadingClass.panelBar} />
      </LoadingPanel>
    )
  return (
    <div className={s.panel} aria-busy={reading || undefined}>
      <p className={s.intro}>
        {t('ov.sub')} <b>{t('ov.read', v.projects)}.</b> {v.overLimit > 0 && t('ov.overLimit', v.overLimit)}
      </p>
      {failed && (
        <Banner tone="warn" icon="alert" alert action={retry}>
          {t('rl.errorSub')}
        </Banner>
      )}
      {v.invalidPolicies.length > 0 && (
        <Banner tone="warn" icon="alert">
          {t('ov.invalid', v.invalidPolicies.join(', '))}
        </Banner>
      )}
      {!v.ais.length && (
        <Empty title={t('rl.noAi')}>
          <p>{t('rl.noAiSub')}</p>
        </Empty>
      )}
      {v.ais.map((x) => (
        <section key={x.ai}>
          <SectionHeader title={x.name} />
          {x.groups.length ? (
            <ul className={s.groups}>
              {x.groups.map((g) => (
                <GroupCard key={`${g.type}:${g.kind}:${g.names.join('|')}`} g={g} ai={x.ai} />
              ))}
            </ul>
          ) : (
            <p className={s.none}>{t('ov.none')}</p>
          )}
        </section>
      ))}
    </div>
  )
}
