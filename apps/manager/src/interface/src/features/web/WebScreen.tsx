import { Pill, Tag } from '../../components/Badges'
import { Button, linkButtonClass } from '../../components/Button'
import { Card, Empty, Note, SectionHeader } from '../../components/Blocks'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { Row, Table, cell } from '../../components/Table'
import { CLAUDE_CONNECTORS_URL, CLAUDE_SKILLS_URL, remoteConnectorUrl } from '../../lib/claude-web'
import { isOtherAi, nameOf } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { TopBar } from '../shell/TopBar'
import { GuideSteps, PathToPaste } from './WebGuide'
import { type WebRow, fileName, inClaude, toSend, webRows } from './rows'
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
        <ExternalLink href={CLAUDE_SKILLS_URL} className={linkButtonClass(undefined, false)}>
          <Icon name="ext" />
          {t('web.openClaude')}
        </ExternalLink>
      }
    />
  )
}

/** The rows of the screen, with the name the user knows: the standalone skill's title, or the skill and its plugin. */
function useRows() {
  const i18n = useI18n()
  const web = useUi((st) => st.web)
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  const rows = webRows(entries, web)
  const itemName = (r: WebRow) => (r.entry ? nameOf(r.entry, entries, byId, i18n) : web.find((w) => w.key === r.key)?.name || r.key)
  const label = (r: WebRow) => (r.entry?.source === 'skill' ? itemName(r) : r.name)
  return { rows, label, itemName, locale: i18n.locale }
}

/** The guide in place, under the row that was just sent (R10). */
function Guide({ row }: { row: WebRow }) {
  const { t } = useI18n()
  const a = useActions()
  const g = useUi((st) => st.webGuide)
  if (!g) return null
  return (
    <div role="row" className={s.guide}>
      <div role="cell" aria-label={t('web.guideH')}>
        <b>{t('web.guideH')}</b>
        <GuideSteps />
        <PathToPaste path={g.file} copied={g.copied} />
        <div className={s.guideActs}>
          <Button small variant="pri" icon="check" onClick={() => void a.webMarkSent(row.key, [row.name])}>
            {t('web.markSent')}
          </Button>
          <ExternalLink href={CLAUDE_SKILLS_URL} className={linkButtonClass()}>
            <Icon name="ext" />
            {t('web.openAgain')}
          </ExternalLink>
          <Button small variant="ghost" onClick={a.closeWebGuide}>
            {t('web.later')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ToSend() {
  const { t, lab, relDay } = useI18n()
  const a = useActions()
  const guide = useUi((st) => st.webGuide)
  const { rows, label, itemName, locale } = useRows()
  const list = toSend(rows, label, locale)
  const keys = [...new Set(list.map((r) => r.key))]
  return (
    <>
      <SectionHeader
        title={t('web.todoH')}
        sub={t('web.todoSub')}
        action={
          list.length > 1 && (
            <Button small variant="pri" icon="up" onClick={() => void a.webSendMany(keys)}>
              {t('web.sendAll', list.length)}
            </Button>
          )
        }
      />
      {!list.length ? (
        <Empty>
          <p>{t(rows.length ? 'web.allSent' : 'web.noneAvail')}</p>
        </Empty>
      ) : (
        <Table>
          {list.map((r) => {
            const open = guide?.key === r.key && guide.name === r.name
            const changed = r.state === 'changed'
            const what = r.entry!.source === 'plugin' ? t('web.ofPlugin', itemName(r)) : r.entry!.kind === 'folder' ? t('k.folder') : lab('tipos', r.entry!.kind)
            return [
              <Row key={r.key + '\n' + r.name} variant="web">
                <div className={cell.nm}>
                  <b>
                    {label(r)}
                    <OffTag off={r.entry!.enabled === false} />
                    {changed && (
                      <>
                        {' '}
                        <Pill tone="up" title={t('web.changedTip')}>
                          {t('web.changed')}
                        </Pill>
                      </>
                    )}
                  </b>
                  <small>
                    {what}
                    {changed && r.file?.sentAt ? ' · ' + t('web.sentWhen', relDay(r.file.sentAt)) : r.state === 'new' ? ' · ' + t('web.ready') : ''}
                  </small>
                </div>
                <div className={cell.acts}>
                  <Button small variant={changed ? 'pri' : undefined} icon={changed ? 'refresh' : 'up'} title={changed ? t('web.changedTip') : undefined} aria-label={t('a.named', changed ? t('web.sendAgain') : t('web.send'), label(r))} onClick={() => void a.webSend(r.key, r.name)}>
                    {changed ? t('web.sendAgain') : t('web.send')}
                  </Button>
                  {r.state === 'new' && !open && (
                    <Button small variant="ghost" icon="check" aria-label={t('a.named', t('web.markSent'), label(r))} onClick={() => void a.webMarkSent(r.key, [r.name])}>
                      {t('web.markSent')}
                    </Button>
                  )}
                </div>
              </Row>,
              open && <Guide key={'guide\n' + r.key + '\n' + r.name} row={r} />,
            ]
          })}
        </Table>
      )}
    </>
  )
}

function InClaude() {
  const { t, relDay } = useI18n()
  const a = useActions()
  const { rows, label, itemName, locale } = useRows()
  const list = inClaude(rows).sort((x, y) => label(x).localeCompare(label(y), locale))
  return (
    <>
      <SectionHeader title={t('web.sentH')} sub={t('web.sentSub')} />
      {!list.length ? (
        <Empty>
          <p>{t('web.none')}</p>
        </Empty>
      ) : (
        <>
          <Table>
            {list.map((r) => (
              <Row key={r.key + '\n' + r.name} variant="web">
                <div className={cell.nm}>
                  <b>
                    {label(r)}
                    <OffTag off={r.entry?.enabled === false} />
                  </b>
                  <small>
                    {[
                      r.entry?.source === 'plugin' || (!r.entry && r.name !== itemName(r)) ? t('web.ofPlugin', itemName(r)) : null,
                      r.file?.sentAt ? t('web.sentWhen', relDay(r.file.sentAt)) : t('web.notSent'),
                      r.entry ? null : t('web.gone'),
                      r.file ? fileName(r.file.file) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </div>
                <div className={cell.acts}>
                  {r.file && (
                    <Button small icon="folder" aria-label={t('a.named', t('web.show'), label(r))} onClick={() => a.open({ reveal: r.file!.file })}>
                      {t('web.show')}
                    </Button>
                  )}
                  <Button small variant="ghost" aria-label={t('a.named', t('web.forget'), label(r))} onClick={() => void a.webForget(r.key, r.name)}>
                    {t('web.forget')}
                  </Button>
                </div>
              </Row>
            ))}
          </Table>
          <Note>{t('web.removeNote')}</Note>
        </>
      )}
    </>
  )
}

// Every row button carries the skill's or the connector's name for the screen reader (R23).
/** Installed connectors: one on the internet can be added in Claude.ai by its address; a local one only runs here (R22). */
function Connectors() {
  const i18n = useI18n()
  const { t } = i18n
  const a = useActions()
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  // Claude Code's connectors only: a Cursor or Codex connector is not offered for Claude.ai (manager-across-ais.md R11).
  const list = entries.filter((e) => e.source === 'mcp' && !isOtherAi(e))
  if (!list.length) return null
  return (
    <>
      <SectionHeader title={t('web.conH')} sub={t('web.conSub')} />
      <Table>
        {list.map((e) => {
          const url = remoteConnectorUrl(e)
          return (
            <Row key={e.key} variant="web">
              <div className={cell.nm}>
                <b>{nameOf(e, entries, byId, i18n)}</b>
                <small>{url ? url : t('web.conLocal')}</small>
              </div>
              <div className={cell.acts}>
                {url && (
                  <>
                    <Button small icon="copy" aria-label={t('a.named', t('web.copyUrl'), nameOf(e, entries, byId, i18n))} onClick={() => void a.copy(url)}>
                      {t('web.copyUrl')}
                    </Button>
                    <ExternalLink href={CLAUDE_CONNECTORS_URL} className={linkButtonClass()}>
                      <Icon name="ext" />
                      {t('web.openConnectors')}
                    </ExternalLink>
                  </>
                )}
              </div>
            </Row>
          )
        })}
      </Table>
      <Note>{t('web.conHow')}</Note>
    </>
  )
}

/** "Na web": sends each skill to Claude.ai with as few steps as Claude.ai allows. */
export function WebBody() {
  const { t } = useI18n()
  return (
    <>
      <Card className={s.how}>
        <b>{t('web.howH')}</b>
        <p>{t('web.why')}</p>
        <Note>{t('web.mcpNote')}</Note>
      </Card>
      <ToSend />
      <InClaude />
      <Connectors />
    </>
  )
}

export const webStepsClass = s.steps
export const webBoxClass = s.box
