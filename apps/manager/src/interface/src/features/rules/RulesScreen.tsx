// "Regras e sobreposição" (manager/rules-and-overlap.md): the instruction and rule files each AI reads, and what is repeated
// across the projects. Everything comes from the agent; storing an item, bringing it back and creating a file ask first.
import { useEffect, useState } from 'react'
import type { AiRules, RuleView, RulesView, UnifyResult } from '../../../../shared/types'
import { Tag } from '../../components/Badges'
import { ActionsRow, Banner, Empty, Note, PathText, SectionHeader } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Select } from '../../components/Field'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { Tabs } from '../../components/Tabs'
import { AI_LABEL, busyKeys } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { Loading } from '../profiles/parts'
import { TopBar } from '../shell/TopBar'
import { OverlapPanel } from './OverlapPanel'
import s from './Rules.module.css'

type Tab = 'rules' | 'overlap'

export function RulesTop() {
  const { t } = useI18n()
  const a = useActions()
  const overlapRead = useUi((st) => !!st.overlap)
  return (
    <TopBar
      title={t('rl.title')}
      sub={t('rl.sub')}
      actions={
        <Button
          icon="refresh"
          onClick={() => {
            void a.loadRules()
            if (overlapRead) void a.loadOverlap()
          }}
        >
          {t('rl.refresh')}
        </Button>
      }
    />
  )
}

export function RulesBody() {
  const { t } = useI18n()
  const [tab, setTab] = useState<Tab>('rules')
  return (
    <>
      <Tabs<Tab>
        label={t('rl.tabs')}
        tabs={[
          { id: 'rules', label: t('rl.tab.rules') },
          { id: 'overlap', label: t('rl.tab.overlap') },
        ]}
        active={tab}
        onPick={setTab}
        idPrefix="rl-tab-"
        panelId="rl-panel"
      />
      <div id="rl-panel" role="tabpanel" aria-labelledby={`rl-tab-${tab}`} className={s.panel}>
        {tab === 'rules' ? <RulesPanel /> : <OverlapPanel />}
      </div>
    </>
  )
}

function RulesPanel() {
  const { t, fmtNum } = useI18n()
  const { loadRules } = useActions()
  const v = useUi((st) => st.rules)
  const failed = useUi((st) => st.rulesError)
  const entries = useUi((st) => st.scan.entries)
  // On opening, and again whenever a scan brings another list: a job that ended (R9).
  useEffect(() => void loadRules(), [loadRules, entries])
  const retry = <Button onClick={() => void loadRules()}>{t('rl.retry')}</Button>
  if (!v)
    return failed ? (
      <Empty title={t('rl.error')}>
        <p>{t('rl.errorSub')}</p>
        {retry}
      </Empty>
    ) : (
      <Loading>{t('rl.loading')}</Loading>
    )
  return (
    <>
      {failed && (
        <Banner tone="warn" icon="alert" alert action={retry}>
          {t('rl.errorSub')}
        </Banner>
      )}
      <Note>{t('rl.note')}</Note>
      {v.projects.length > 0 && (
        <div className={s.pick}>
          <span aria-hidden="true">{t('rl.where')}</span>
          <Select label={t('rl.where')} value={v.project ?? ''} onChange={(id) => void loadRules(id || null)} options={[{ value: '', label: t('rl.everywhere') }, ...v.projects.map((p) => ({ value: p.id, label: p.path }))]} />
        </div>
      )}
      <Unify view={v} />
      {!v.ais.length && (
        <Empty title={t('rl.noAi')}>
          <p>{t('rl.noAiSub')}</p>
        </Empty>
      )}
      {v.ais.map((r) => (
        <AiSection key={r.ai} rules={r} />
      ))}
      <InstalledRules view={v} />
      {v.others.length > 0 && (
        <section>
          <SectionHeader title={t('rl.others')} sub={t('rl.othersSub')} />
          <ul className={s.list}>
            {v.others.map((o) => (
              <li key={o.path} className={s.row}>
                <div className={s.body}>
                  <code>{o.path}</code>
                </div>
                <span className={s.tokens}>{o.unreadable ? t('rl.st.unreadable') : t('rl.tokens', fmtNum(o.tokens))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** The rules this program put in the AIs, with the way out, and the two ways to put another one (R12, R14). */
function InstalledRules({ view }: { view: RulesView }) {
  const { t } = useI18n()
  const a = useActions()
  if (!view.ais.length) return null
  return (
    <section>
      <SectionHeader title={t('ri.mine')} sub={t('ri.mineSub')} />
      <ActionsRow>
        <Button variant="pri" small icon="file" onClick={() => a.askRule({ do: 'own' })}>
          {t('ri.new')}
        </Button>
        <Button small icon="search" onClick={a.showCatalogRules}>
          {t('ri.fromCatalog')}
        </Button>
      </ActionsRow>
      {view.installed.length ? (
        <ul className={s.list}>
          {view.installed.map((r) => (
            <li key={`${r.project ?? ''}:${r.name}`} className={s.row}>
              <div className={s.body}>
                <div className={s.head}>
                  <b>{r.name}</b>
                  {r.project && <Tag>{t('rl.st.project')}</Tag>}
                </div>
                <span className={s.why}>{r.ais.map((x) => AI_LABEL[x]).join(', ')}</span>
              </div>
              <Button small aria-label={t('ri.removeAria', r.name)} onClick={() => a.askRule({ do: 'remove', name: r.name, ais: r.ais, project: r.project })}>
                {t('ri.remove')}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.none}>{t('ri.mineNone')}</p>
      )}
    </section>
  )
}

/** Whether Claude Code reads the project's AGENTS.md, and the way to make it (R6). */
function Unify({ view }: { view: RulesView }) {
  const { t } = useI18n()
  const a = useActions()
  const { unify: u, project } = view
  if (!u || !project) return null
  if (u.status === 'uses') return <Note icon="check">{t('rl.unify.uses', u.file)}</Note>
  if (u.status === 'unreadable') return <Banner tone="warn" icon="alert">{t('rl.unify.unreadable')} {u.text}</Banner>
  if (u.status === 'exists')
    return (
      <Banner tone="info" icon="info">
        {t('rl.unify.exists', u.file)} <PathText>{u.text}</PathText>
      </Banner>
    )
  return (
    <Banner
      tone="info"
      icon="file"
      action={
        <Button small onClick={() => a.askUnify(project, u.file, u.text)}>
          {t('rl.unify.go')}
        </Button>
      }
    >
      {t('rl.unify.create')}
    </Banner>
  )
}

function AiSection({ rules: r }: { rules: AiRules }) {
  const { t, fmtNum } = useI18n()
  return (
    <section>
      <SectionHeader title={r.name} sub={t('rl.total', fmtNum(r.total))} />
      {r.files.length ? (
        <ul className={s.list}>
          {r.files.map((f) => (
            <FileRow key={f.id} f={f} ai={r.ai} name={r.name} />
          ))}
        </ul>
      ) : (
        <p className={s.none}>{t('rl.none')}</p>
      )}
    </section>
  )
}

function FileRow({ f, ai, name }: { f: RuleView; ai: AiRules['ai']; name: string }) {
  const { t, tl, fmtNum } = useI18n()
  const a = useActions()
  const jobs = useUi((st) => st.jobs)
  const pending = useUi((st) => st.pending)
  const stored = f.state === 'library'
  const busy = busyKeys(jobs, pending).has(`library:${f.id}`)
  return (
    <li className={s.row}>
      <div className={s.body}>
        <div className={s.head}>
          <b>{f.name}</b>
          <Tag>{tl(`rl.kind.${f.kind}`)}</Tag>
          <Tag tone={f.state === 'unreadable' ? 'risk' : f.state === 'off' || stored ? 'off' : undefined}>{tl(`rl.st.${f.state}`)}</Tag>
        </div>
        <code>{f.path}</code>
        {f.reason && <span className={s.why}>{f.reason}</span>}
        {f.imports.map((i) => (
          <span key={i.path} className={s.why}>
            {i.state === 'ok' ? t('rl.import', i.path, fmtNum(i.tokens)) : t(i.state === 'missing' ? 'rl.importMissing' : 'rl.importUnreadable', i.path)}
          </span>
        ))}
        {f.truncated && <span className={s.why}>{t('rl.truncated', name)}</span>}
      </div>
      <span className={s.tokens}>{f.state === 'unreadable' ? '' : stored ? t('rl.wouldAdd', fmtNum(f.cost)) : t('rl.tokens', fmtNum(f.tokens))}</span>
      {f.movable && (
        <Button small disabled={busy} aria-label={t(stored ? 'rl.returnAria' : 'rl.storeAria', f.name)} onClick={() => void a.askProfile({ mode: stored ? 'return' : 'store', ai, id: f.id, name: f.name })}>
          {t(stored ? 'rl.return' : 'rl.store')}
        </Button>
      )}
    </li>
  )
}

/** The confirmation of the CLAUDE.md: where it goes and what it has (R6). */
export function UnifyModal({ file, text, busy, error }: { file: string; text: string; busy?: boolean; error?: Extract<UnifyResult, { ok: false }> }) {
  const { t } = useI18n()
  const a = useActions()
  return (
    <Modal labelledBy="un-h" width={540} onClose={a.closeModal}>
      <ModalHeader id="un-h" title={t('rl.um.title')} sub={t('rl.um.sub')} />
      <ModalBody>
        {error && (
          <Banner tone="bad" icon="alert" alert>
            {error.error === 'noAgents' || error.error === 'exists' ? t(`rl.um.err.${error.error}`) : t(`rl.um.err.${error.error}`, error.detail)}
          </Banner>
        )}
        <PathText>{file}</PathText>
        <p className={s.content}>
          {t('rl.um.content')}: <code>{text}</code>
        </p>
        <Note>{t('rl.um.note')}</Note>
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" disabled={busy} aria-busy={busy || undefined} onClick={() => void a.confirmUnify()}>
          {t('rl.um.go')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
