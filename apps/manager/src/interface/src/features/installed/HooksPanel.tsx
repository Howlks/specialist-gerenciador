// "Hooks e permissões" (spec manager/hooks-and-permissions.md): each Claude Code hook and permission rule with its
// source, the risky ones flagged, and the safe switch-off. Everything shown comes from the agent already masked: no
// secret value reaches the window, and the window never sends a path, only the entry's id.
import type { ReactNode } from 'react'
import type { HookRun, HookView, ModeView, PermissionView, StashedView } from '../../../../shared/types'
import { Spinner, Tag } from '../../components/Badges'
import { Banner, Note, PathText } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { busyKeys } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Installed.module.css'

type I18n = ReturnType<typeof useI18n>

/** A prompt can be long: the row shows its start, the whole text stays in the title. */
const short = (x: string, max = 160) => (x.length > max ? x.slice(0, max - 1) + '…' : x)

/** What a handler runs, by type (R3): the command, the address, the connector and tool, or the prompt. */
export function runText(run: HookRun): string {
  if (run.type === 'command') return run.command || ''
  if (run.type === 'http') return run.url || ''
  if (run.type === 'mcp_tool') return [run.server, run.tool].filter(Boolean).join(' › ')
  return run.prompt || ''
}

/** The handler types with a translated name (R3); another type shows its own name. */
const KNOWN_RUNS: readonly string[] = ['command', 'http', 'mcp_tool', 'prompt', 'agent']

function RunLine({ run, i18n: { tl } }: { run: HookRun; i18n: I18n }) {
  const text = runText(run)
  return (
    <span className={s.hkRun}>
      <span className={s.hkRunType}>{KNOWN_RUNS.includes(run.type) ? tl(`hk.run.${run.type}`) : run.type}</span>
      {text && <code title={text}>{short(text)}</code>}
    </span>
  )
}

/** A hook's name in a button or a title: the event, with its matcher. */
const hookLabel = (x: { event?: string; matcher?: string }) => (x.matcher ? `${x.event} (${x.matcher})` : x.event || '')
/** A rule's name in a button or a title: its list and the rule ("permitir Bash(rm:*)"). */
const ruleLabel = (x: { list?: string; rule?: string }, tl: I18n['tl']) => [x.list && tl(`rep.list.${x.list}`), x.rule].filter(Boolean).join(' ')

/** Where it comes from: the source, the project and the file (paths already with `~`). */
function Where({ source, file, project, i18n: { t, tl } }: { source: string; file: string; project?: string; i18n: I18n }) {
  // A project or local source already says "projeto": only the folder follows.
  const inProject = project && (source === 'project' || source === 'local' ? project : t('hk.inProject', project))
  return (
    <span className={s.hkWhere}>
      <span>{[tl(`rep.src.${source}`), inProject].filter(Boolean).join(' · ')}</span>
      <code>{file}</code>
    </span>
  )
}

function Row({ head, children, action }: { head: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <li className={s.hkRow}>
      <div className={s.hkBody}>
        <div className={s.hkHead}>{head}</div>
        {children}
      </div>
      {action && <div className={s.hkAction}>{action}</div>}
    </li>
  )
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <section className={s.hkSection} aria-label={title}>
      <h3>{title}</h3>
      {count ? <ul className={s.hkList}>{children}</ul> : <p className={s.hkNone}>{t('hk.none')}</p>}
    </section>
  )
}

/** Who switches a hook off when it is not here (R5): read-only policy, or its plugin, skill or subagent. */
function HookAction({ h, busy }: { h: HookView; busy: boolean }) {
  const { t } = useI18n()
  const a = useActions()
  const entries = useUi((st) => st.scan.entries)
  if (h.stashable)
    return (
      <Button small disabled={busy} aria-label={t('hk.offAria', hookLabel(h))} onClick={() => a.askSettingOff(h)}>
        {busy ? <Spinner size="xs" /> : null}
        {t('hk.off')}
      </Button>
    )
  if (h.source === 'managed') return <span className={s.hkWhy}>{t('hk.readOnly')}</span>
  const o = h.owner
  if (!o) return null
  if (o.kind === 'plugin') {
    const key = `plugin:${o.name}`
    const has = entries.some((e) => e.key === key)
    return (
      <span className={s.hkWhy}>
        {t('hk.byPlugin', o.name.split('@')[0] || o.name)}
        {has && (
          <Button small onClick={() => a.openEntry(key)}>
            {t('hk.seePlugin')}
          </Button>
        )}
      </span>
    )
  }
  if (o.kind === 'skill') {
    const key = `skill:${o.name}`
    const has = !o.project && entries.some((e) => e.key === key)
    return (
      <span className={s.hkWhy}>
        {t('hk.bySkill', o.name)}
        {has && (
          <Button small onClick={() => a.openEntry(key)}>
            {t('hk.seeSkill')}
          </Button>
        )}
      </span>
    )
  }
  return <span className={s.hkWhy}>{t('hk.byAgent', o.name)}</span>
}

function HookRow({ h, busy, i18n }: { h: HookView; busy: boolean; i18n: I18n }) {
  const { t } = i18n
  return (
    <Row
      head={
        <>
          <b>{h.event}</b>
          {h.matcher && <span className={s.hkMuted}>{t('hk.matcher', h.matcher)}</span>}
          {!h.enabled && <Tag tone="off">{t('hk.flag.off')}</Tag>}
          {h.plainSecret && <Tag tone="risk">{t('hk.flag.secret')}</Tag>}
          {h.addsToContext && <Tag>{t('hk.flag.context')}</Tag>}
        </>
      }
      action={<HookAction h={h} busy={busy} />}
    >
      <RunLine run={h.run} i18n={i18n} />
      <Where source={h.source} file={h.file} project={h.project} i18n={i18n} />
    </Row>
  )
}

function RuleRow({ p, busy, i18n }: { p: PermissionView; busy: boolean; i18n: I18n }) {
  const { t, tl } = i18n
  const a = useActions()
  return (
    <Row
      head={
        <>
          <Tag>{tl(`rep.list.${p.list}`)}</Tag>
          <code className={s.hkRule}>{p.rule}</code>
          {p.broad && <Tag tone="risk">{t('hk.flag.broad')}</Tag>}
        </>
      }
      action={
        p.stashable ? (
          <Button small disabled={busy} aria-label={t('hk.offAria', ruleLabel(p, tl))} onClick={() => a.askSettingOff(p)}>
            {busy ? <Spinner size="xs" /> : null}
            {t('hk.off')}
          </Button>
        ) : p.source === 'managed' ? (
          <span className={s.hkWhy}>{t('hk.readOnly')}</span>
        ) : null
      }
    >
      <Where source={p.source} file={p.file} project={p.project} i18n={i18n} />
    </Row>
  )
}

function ModeRow({ m, i18n }: { m: ModeView; i18n: I18n }) {
  const { t } = i18n
  return (
    <Row
      head={
        <>
          <span>{t('hk.mode')}</span>
          <code className={s.hkRule}>{m.mode}</code>
          {m.bypass && <Tag tone="risk">{t('hk.flag.bypass')}</Tag>}
        </>
      }
    >
      <Where source={m.source} file={m.file} project={m.project} i18n={i18n} />
    </Row>
  )
}

function StashedRow({ x, busy, i18n }: { x: StashedView; busy: boolean; i18n: I18n }) {
  const { t, tl, rel } = i18n
  const a = useActions()
  return (
    <Row
      head={
        x.kind === 'hook' ? (
          <>
            <b>{x.event}</b>
            {x.matcher && <span className={s.hkMuted}>{t('hk.matcher', x.matcher)}</span>}
            <Tag tone="off">{t('hk.offAt', rel(x.at))}</Tag>
          </>
        ) : (
          <>
            {x.list && <Tag>{tl(`rep.list.${x.list}`)}</Tag>}
            {x.rule && <code className={s.hkRule}>{x.rule}</code>}
            <Tag tone="off">{t('hk.offAt', rel(x.at))}</Tag>
          </>
        )
      }
      action={
        <Button small disabled={busy} aria-label={t('hk.onAria', x.kind === 'hook' ? hookLabel(x) : ruleLabel(x, tl))} onClick={() => a.askSettingOn(x)}>
          {busy ? <Spinner size="xs" /> : null}
          {t('hk.on')}
        </Button>
      }
    >
      {x.run && <RunLine run={x.run} i18n={i18n} />}
      <Where source={x.source} file={x.file} project={x.project} i18n={i18n} />
    </Row>
  )
}

/** The tab's content: what was read, the switched-off entries and the files that could not be read. */
export function HooksPanel() {
  const i18n = useI18n()
  const { t } = i18n
  const a = useActions()
  const v = useUi((st) => st.hooks)
  const failed = useUi((st) => st.hooksError)
  const jobs = useUi((st) => st.jobs)
  const pending = useUi((st) => st.pending)
  const busy = busyKeys(jobs, pending)
  const isBusy = (id: string) => busy.has(`setting:${id}`)
  if (!v)
    return failed ? (
      <Banner tone="warn" icon="alert" action={<Button small onClick={() => void a.loadHooks()}>{t('hk.retry')}</Button>}>
        {t('hk.failed')}
      </Banner>
    ) : (
      <p className={s.hkLoading}>
        <Spinner />
        {t('hk.loading')}
      </p>
    )
  return (
    <div className={s.hk}>
      <Note>{t('hk.note', v.projects)}</Note>
      {failed && (
        <Banner tone="warn" icon="alert" action={<Button small onClick={() => void a.loadHooks()}>{t('hk.retry')}</Button>}>
          {t('hk.failed')}
        </Banner>
      )}
      {v.unreadable.length > 0 && (
        <Banner tone="warn" icon="alert">
          <span>{t('hk.unreadable', v.unreadable.length)}</span>
          {/* The banner's text is a <p>, so each error is a block span, not a list item. */}
          <span className={s.hkPlain}>
            {v.unreadable.map((u) => (
              <span key={u.file}>{u.error}</span>
            ))}
          </span>
        </Banner>
      )}
      {v.stashUnreadable && (
        <Banner tone="warn" icon="alert">
          {t('hk.stashUnreadable')}
        </Banner>
      )}
      {v.modes.length > 0 && (
        <Section title={t('hk.modes')} count={v.modes.length}>
          {v.modes.map((m) => (
            <ModeRow key={`${m.source}:${m.file}`} m={m} i18n={i18n} />
          ))}
        </Section>
      )}
      <Section title={t('hk.hooks', v.hooks.length)} count={v.hooks.length}>
        {v.hooks.map((h) => (
          <HookRow key={h.id} h={h} busy={isBusy(h.id)} i18n={i18n} />
        ))}
      </Section>
      <Section title={t('hk.permissions', v.permissions.length)} count={v.permissions.length}>
        {v.permissions.map((p) => (
          <RuleRow key={p.id} p={p} busy={isBusy(p.id)} i18n={i18n} />
        ))}
      </Section>
      {v.stashed.length > 0 && (
        <Section title={t('hk.stashed', v.stashed.length)} count={v.stashed.length}>
          {v.stashed.map((x) => (
            <StashedRow key={`${x.id}:${x.at}`} x={x} busy={isBusy(x.id)} i18n={i18n} />
          ))}
        </Section>
      )}
    </div>
  )
}

/** The confirmation before switching an entry off or back on (R6, R7): what it is, what it runs and its file. */
export function SettingModal({ entry, on }: { entry: HookView | PermissionView | StashedView; on: boolean }) {
  const i18n = useI18n()
  const { t, tl } = i18n
  const a = useActions()
  const hook = 'event' in entry && entry.event !== undefined
  const label = hook ? hookLabel(entry as { event: string; matcher?: string }) : ruleLabel(entry as { list?: string; rule?: string }, tl)
  const title = hook ? (on ? 'hk.onHook' : 'hk.offHook') : on ? 'hk.onRule' : 'hk.offRule'
  const run = 'run' in entry ? entry.run : undefined
  // Switching off a deny or ask rule takes a protection away: the person is told what it was holding back.
  const list = !hook && !on ? (entry as { list?: string }).list : undefined
  return (
    <Modal labelledBy="hk-h" width={540} onClose={a.closeModal}>
      <ModalHeader id="hk-h" title={t(title, label)} sub={t(on ? 'hk.onText' : 'hk.offText')} />
      <ModalBody>
        {(list === 'deny' || list === 'ask') && (
          <Banner tone="warn" icon="alert">
            {t(list === 'deny' ? 'hk.offDeny' : 'hk.offAsk')}
          </Banner>
        )}
        {run && runText(run) && <PathText>{runText(run)}</PathText>}
        <PathText>{entry.file}</PathText>
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" onClick={() => void a.setting(entry.id, on)}>
          {t(on ? 'hk.on' : 'hk.off')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
