import { Tag } from '../../components/Badges'
import { Button, linkButtonClass } from '../../components/Button'
import { Card, Empty, Note, SectionHeader } from '../../components/Blocks'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { Row, Table, cell } from '../../components/Table'
import { nameOf, webSkills } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { TopBar } from '../shell/TopBar'
import s from './Web.module.css'

/** Disabled on this PC: still offered for the web, which is a separate account (on-the-web.md R14), with the mark so it is not a surprise. */
function OffTag({ off }: { off: boolean }) {
  const { t } = useI18n()
  if (!off) return null
  return (
    <>
      {' '}
      <Tag tone="off" title={t('web.offTip')}>
        {t('off')}
      </Tag>
    </>
  )
}

export function WebTop() {
  const { t } = useI18n()
  return (
    <TopBar
      title={t('nav.web')}
      sub={t('web.sub')}
      actions={
        <ExternalLink href="https://claude.ai" className={linkButtonClass(undefined, false)}>
          <Icon name="ext" />
          {t('web.openClaude')}
        </ExternalLink>
      }
    />
  )
}

function Sent() {
  const i18n = useI18n()
  const { t, relDay } = i18n
  const a = useActions()
  const web = useUi((st) => st.web)
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  if (!web.length)
    return (
      <Empty>
        <p>{t('web.none')}</p>
      </Empty>
    )
  return (
    <>
      <Table>
        {web.map((w) => {
          const e = entries.find((x) => x.key === w.key)
          const first = w.files?.[0]
          return (
            <Row key={w.key} variant="web">
              <div className={cell.nm}>
                <b>
                  {e ? nameOf(e, entries, byId, i18n) : w.name}
                  <OffTag off={e?.enabled === false} />
                </b>
                <small>
                  {(w.files || []).map((f) => f.name).join(', ')} · {t('web.when', relDay(w.at))}
                </small>
              </div>
              <div className={cell.acts}>
                {e && (
                  <Button small icon="refresh" title={t('web.regenTip')} onClick={() => void a.webExport(w.key)}>
                    {t('web.regen')}
                  </Button>
                )}
                {first && (
                  <Button small icon="folder" onClick={() => a.open({ reveal: first.file })}>
                    {t('web.show')}
                  </Button>
                )}
                <Button small variant="ghost" onClick={() => void a.webForget(w.key)}>
                  {t('web.forget')}
                </Button>
              </div>
            </Row>
          )
        })}
      </Table>
      <Note>{t('web.removeNote')}</Note>
    </>
  )
}

function Available() {
  const i18n = useI18n()
  const { t, lab, locale } = i18n
  const a = useActions()
  const web = useUi((st) => st.web)
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  const sent = new Set(web.map((w) => w.key))
  const name = (key: string) => nameOf(entries.find((e) => e.key === key)!, entries, byId, i18n)
  const avail = entries.filter((e) => webSkills(e) && !sent.has(e.key)).sort((x, y) => name(x.key).localeCompare(name(y.key), locale))
  if (!avail.length)
    return (
      <Empty>
        <p>{t(web.length ? 'web.allSent' : 'web.noneAvail')}</p>
      </Empty>
    )
  return (
    <Table>
      {avail.map((e) => (
        <Row key={e.key} variant="web">
          <div className={cell.nm}>
            <b>
              {name(e.key)}
              <OffTag off={e.enabled === false} />
            </b>
            <small>
              {e.kind === 'folder' ? t('k.folder') : lab('tipos', e.kind)} · {t('web.nSkills', webSkills(e))}
            </small>
          </div>
          <div className={cell.acts}>
            <Button small variant="pri" icon="up" onClick={() => void a.webExport(e.key)}>
              {t('web.gen')}
            </Button>
          </div>
        </Row>
      ))}
    </Table>
  )
}

/** "Na web": generates the .zip of each skill to send once to Claude.ai. */
export function WebBody() {
  const { t, tl } = useI18n()
  return (
    <>
      <Card className={s.how}>
        <b>{t('web.howH')}</b>
        <p style={{ color: 'var(--muted)' }}>{t('web.intro')}</p>
        <ol>
          {[1, 2, 3].map((n) => (
            <li key={n}>{tl('web.step' + n)}</li>
          ))}
        </ol>
        <Note>{t('web.mcpNote')}</Note>
      </Card>
      <SectionHeader title={t('web.sentH')} sub={t('web.sentSub')} />
      <Sent />
      <SectionHeader title={t('web.availH')} sub={t('web.availSub')} />
      <Available />
    </>
  )
}

export const webStepsClass = s.steps
export const webBoxClass = s.box
