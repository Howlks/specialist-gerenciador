import { Fragment, useEffect } from 'react'
import type { AgentSource, UsageTotals } from '../../../../shared/types'
import { Tag } from '../../components/Badges'
import { Button, linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { cx } from '../../lib/format'
import { nameOf } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Usage.module.css'

/** The last part of a folder path, for "do projeto <pasta>". */
const folderName = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() || p

/** A plugin's agent shows without the `<plugin>:` prefix (usage.md R20). */
export const agentLabel = (name: string, src: AgentSource | undefined) => (src?.kind === 'plugin' && name.includes(':') ? name.slice(name.indexOf(':') + 1) : name)

/** "Agentes mais chamados": each agent's bar, where it comes from and what can be done with it (usage.md R19 to R22). */
export function AgentList({ tt, keys }: { tt: UsageTotals; keys: [string, number][] }) {
  const i18n = useI18n()
  const { t, relDay } = i18n
  const a = useActions()
  const sources = useUi((st) => st.agentSources)
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  const scannedAt = useUi((st) => st.scan.scannedAt)
  const asked = keys.map(([k]) => k.slice(6)).join('\n')
  // Asks again when the names shown, the scan (a plugin installed or removed) or the usage read change (R22).
  useEffect(() => {
    if (asked) void a.loadAgentSources(asked.split('\n'))
  }, [a, asked, scannedAt, tt.updatedAt])
  const max = Math.max(1, ...keys.map(([, n]) => n))
  return (
    <div className={s.bars}>
      {keys.map(([k, n]) => {
        const name = k.slice(6)
        const src = sources[name]
        const plugin = src?.kind === 'plugin' ? entries.find((e) => e.key === src.key) : undefined
        const repo = plugin?.itemId ? byId[plugin.itemId]?.repo : undefined
        const file = (src?.kind === 'user' || src?.kind === 'project') && src.path ? src.path : null
        const label = agentLabel(name, src)
        const sub = !src
          ? t('u.agent')
          : src.kind === 'plugin'
            ? t('ua.plugin', plugin ? nameOf(plugin, entries, byId, i18n) : name.split(':')[0])
            : src.kind === 'user'
              ? t('ua.user')
              : src.kind === 'project'
                ? t('ua.project', folderName(src.project || ''))
                : src.kind === 'missing'
                  ? t('ua.missing')
                  : t('u.agent')
        // The same name in other projects: one line each, with its own file (usage.md R19, R21).
        const also = src?.kind === 'project' ? src.also || [] : []
        return (
          <Fragment key={k}>
          <div className={cx(s.brow, s.arow)}>
            <div className={s.lbl}>
              <b>
                {label}
                {src?.kind === 'builtin' && (
                  <>
                    {' '}
                    <Tag title={t('ua.builtinTip')}>{t('ua.builtin')}</Tag>
                  </>
                )}
              </b>
              <small title={file || undefined}>{sub}</small>
            </div>
            <div className={s.track}>
              <i style={{ width: `${Math.max(3, Math.round((n / max) * 100))}%` }} />
            </div>
            <div className={s.n}>{n}</div>
            <div className={s.when}>{relDay(tt.last[k])}</div>
            <div className={s.acts}>
              {plugin && (
                <Button small onClick={() => a.openEntry(plugin.key)}>
                  {t('ua.seePlugin')}
                </Button>
              )}
              {repo && (
                <ExternalLink href={'https://github.com/' + repo} className={linkButtonClass()}>
                  <Icon name="gh" />
                  GitHub
                </ExternalLink>
              )}
              {file && (
                <>
                  <Button small icon="folder" aria-label={t('ua.showLabel', label)} onClick={() => void a.open({ reveal: file })}>
                    {t('ua.show')}
                  </Button>
                  <Button small variant="danger" icon="trash" aria-label={t('ua.removeLabel', label)} onClick={() => a.askRemoveAgent(name, src?.id)}>
                    {t('a.remove')}
                  </Button>
                </>
              )}
            </div>
          </div>
          {also.map((o) => (
            <div key={o.path} className={cx(s.brow, s.arow)}>
              <div className={s.lbl}>
                <b>{label}</b>
                <small title={o.path}>{t('ua.project', folderName(o.project))}</small>
              </div>
              <div />
              <div />
              <div />
              <div className={s.acts}>
                <Button small icon="folder" aria-label={t('ua.showLabel', label + ' · ' + folderName(o.project))} onClick={() => void a.open({ reveal: o.path })}>
                  {t('ua.show')}
                </Button>
                <Button small variant="danger" icon="trash" aria-label={t('ua.removeLabel', label + ' · ' + folderName(o.project))} onClick={() => a.askRemoveAgent(name, o.id)}>
                  {t('a.remove')}
                </Button>
              </div>
            </div>
          ))}
          </Fragment>
        )
      })}
    </div>
  )
}
