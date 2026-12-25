// The analysis of what is outside the catalog (manager/analyze-in-the-window.md): the button in the drawer of an installed
// thing, the drawer with the address field, the question before anything, and the result. Paths, lines and names come from
// someone else's files: always plain text.
import { useState, type FormEvent, type ReactNode } from 'react'
import { githubAddress } from '@specialist-agent/core/github-address'
import type { AnalysisView, Entry } from '../../../../shared/types'
import { Pill, Spinner } from '../../components/Badges'
import { ActionsRow, Banner } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Drawer } from '../../components/Drawer'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { cx } from '../../lib/format'
import { ADDRESS, entryMark } from '../../state/analysis-actions'
import { useActions, useI18n, useUi } from '../../state/context'
import { SecurityChecks, SecurityFinding } from '../drawer/SecuritySection'
import d from '../drawer/Details.module.css'
import s from './Analysis.module.css'

const LEFT_OUT = ['large', 'overLimit', 'binaries', 'otherSource', 'skipped', 'links'] as const
const TONE = { ok: 'ok', warning: 'stale', risk: 'dead' } as const

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={s.block}>
      <h4>{title}</h4>
      {children}
    </section>
  )
}

function Reading({ a, connector }: { a: AnalysisView; connector: boolean }) {
  const { t, tl } = useI18n()
  const r = a.reading
  const total = r.files.length + r.more
  const agents = new Set(r.agents)
  const left = [...LEFT_OUT.filter((k) => r[k] > 0).map((k) => tl(`ana.left.${k}`, r[k])), ...(r.partial ? [t('ana.left.partial')] : [])]
  return (
    <Block title={t('ana.read')}>
      {total ? (
        <details className={s.more}>
          <summary>{t('ana.readFiles', total)}</summary>
          <ul>
            {r.files.map((f) => (
              <li key={f}>
                <code>{f}</code>
                {agents.has(f) && <span> ({t('ana.agent')})</span>}
              </li>
            ))}
            {r.more > 0 && <li>{t('ana.more', r.more)}</li>}
          </ul>
        </details>
      ) : (
        <p>{t(connector ? 'ana.readCommand' : 'ana.readNone')}</p>
      )}
      {left.length > 0 && (
        <p>
          {t('ana.left')}: {left.join('; ')}.
        </p>
      )}
      {a.unchecked.length > 0 && (
        <p>
          {t('ana.unchecked')}:{' '}
          {a.unchecked.map((p, i) => (
            <span key={`${p.eco}:${p.name}:${p.version}`}>
              {i > 0 && ', '}
              <code>{`${p.eco}:${p.name}${p.version ? `@${p.version}` : ''}`}</code>
            </span>
          ))}
        </p>
      )}
      {a.repo && !a.facts && <p>{t('ana.noFacts')}</p>}
    </Block>
  )
}

function InstallAnswer({ of }: { of: NonNullable<AnalysisView['install']> }) {
  const { t, lang } = useI18n()
  return (
    <>
      {of.policyInvalid && (
        <Banner tone="bad" icon="alert">
          {t('ana.policyInvalid')}
        </Banner>
      )}
      {of.refused.length > 0 && (
        <Banner tone="bad" icon="alert">
          <b>{t('ana.refused')}</b>
          {of.refused.map((r, i) => (
            <span key={i} className={s.line}>
              {r.name}: {r.why[lang]} <code>{r.file}</code>
            </span>
          ))}
        </Banner>
      )}
      {of.blocked.length > 0 && (
        <Banner tone="bad" icon="alert">
          <b>{t('ana.blocked')}</b>
          {of.blocked.map((b, i) => (
            <span key={i} className={s.line}>
              {[b.name, b.note[lang]].filter(Boolean).join(': ')}
            </span>
          ))}
        </Banner>
      )}
    </>
  )
}

function Result({ a, connector = false }: { a: AnalysisView; connector?: boolean }) {
  const { t, tl, fmtDay } = useI18n()
  const limit = useUi((st) => st.catalog?.starThreshold ?? 500)
  const read = a.label !== 'not-analyzed'
  const tone = TONE[a.level]
  return (
    <div className={cx(d.security, (read || a.level !== 'ok') && d[tone])}>
      <div className={d.securityTop}>
        <Pill tone={read ? tone : 'off'} icon="shield">
          {t(`ana.label.${a.label}`)}
        </Pill>
        {a.level !== 'risk' && (
          <Pill tone={a.level === 'warning' ? 'stale' : ''} bare>
            {t(`ana.level.${a.level}`)}
          </Pill>
        )}
        <span className={d.small}>{t(read ? 'ana.when' : 'ana.whenNotRead', fmtDay(a.date), a.commit?.slice(0, 7))}</span>
      </div>
      {a.install && <InstallAnswer of={a.install} />}
      {a.findings.length > 0 && (
        <Block title={t('ana.findings')}>
          {a.findings.map((f, i) => (
            <SecurityFinding key={f.id + i} finding={f} limit={limit} />
          ))}
        </Block>
      )}
      <Reading a={a} connector={connector} />
      <Block title={t('ana.layers')}>
        <ul className={s.layers}>
          {a.layers.map((l) => (
            <li key={l.id}>
              <span>{tl(`ana.layer.${l.id}`)}</span>
              <span>{[!l.read && t('ana.notChecked'), (l.read || l.findings > 0) && t('ana.warnings', l.findings)].filter(Boolean).join(', ')}</span>
            </li>
          ))}
        </ul>
      </Block>
      <Block title={t('ana.checks')}>
        <SecurityChecks checks={a.checks} limit={limit} />
      </Block>
      <p className={d.small}>{t('ana.foot')}</p>
    </div>
  )
}

/** The state of one target: running, what stopped it, or the result. The short line is what a screen reader hears. */
function Outcome({ id, connector, mark }: { id: string; connector?: boolean; mark?: string }) {
  const { t, tl } = useI18n()
  const a = useActions()
  const state = useUi((st) => st.analyses[id])
  const r = state?.result
  return (
    <>
      <div role="status" className={state?.busy ? s.wait : s.quiet}>
        {state?.busy ? (
          <>
            <Spinner />
            <span>{t(state.stopping ? 'ana.stopping' : 'ana.wait')}</span>
          </>
        ) : r?.ok ? (
          `${t('ana.done')} ${t(`ana.label.${r.analysis.label}`)}`
        ) : r?.error === 'stopped' ? (
          t('ana.err.stopped')
        ) : null}
      </div>
      {r && !r.ok && r.error === 'stopped' && (
        <Banner icon="info">{t('ana.err.stopped')}</Banner>
      )}
      {r && !r.ok && r.error !== 'stopped' && (
        <Banner
          tone="warn"
          icon="alert"
          alert
          action={
            r.error === 'busy' && (
              <Button small icon="x" onClick={() => void a.stopAnalysis(id)}>
                {t('ana.stopOther')}
              </Button>
            )
          }
        >
          {tl(`ana.err.${r.error}`)}
        </Banner>
      )}
      {r?.ok && mark !== undefined && state?.mark !== mark && (
        <Banner tone="warn" icon="alert">
          {t('ana.old')}
        </Banner>
      )}
      {r?.ok && <Result a={r.analysis} connector={connector} />}
    </>
  )
}

/** One button that starts and, while it runs, stops: the keyboard stays on it the whole time. */
function AnalyzeButton({ id, onClick, submit, disabled, children }: { id: string; onClick?: () => void; submit?: boolean; disabled?: boolean; children: ReactNode }) {
  const { t } = useI18n()
  const a = useActions()
  const state = useUi((st) => st.analyses[id])
  const busy = !!state?.busy
  return (
    <Button
      type={submit && !busy ? 'submit' : 'button'}
      variant={submit && !busy ? 'pri' : undefined}
      icon={busy ? 'x' : 'shield'}
      disabled={!busy && disabled}
      aria-disabled={state?.stopping || undefined}
      onClick={(ev) => {
        if (!busy) return onClick?.()
        // It is "submit" again as soon as it stops: this click must not send the form.
        ev.preventDefault()
        void a.stopAnalysis(id)
      }}
    >
      {busy ? t(state?.stopping ? 'ana.stoppingShort' : 'ana.stop') : children}
    </Button>
  )
}

/** "Segurança" in the drawer of an installed thing with no catalog item. */
export function EntryAnalysis({ entry: e, name }: { entry: Entry; name: string }) {
  const { t } = useI18n()
  const a = useActions()
  const state = useUi((st) => st.analyses[e.key])
  const connector = e.source === 'mcp'
  return (
    <div className={s.section}>
      <h3>{t('security.title')}</h3>
      <p className={d.small}>{t(connector ? 'ana.introConnector' : 'ana.intro')}</p>
      <ActionsRow>
        <AnalyzeButton id={e.key} onClick={() => a.askAnalysis({ key: e.key, name })}>
          {t(state?.result?.ok ? 'ana.again' : 'ana.button')}
        </AnalyzeButton>
      </ActionsRow>
      <Outcome id={e.key} connector={connector} mark={entryMark(e)} />
    </div>
  )
}

/** "Analisar um endereço": the field and the result, in the drawer. */
export function AddressDrawer() {
  const { t } = useI18n()
  const a = useActions()
  const state = useUi((st) => st.analyses[ADDRESS])
  const shown = state?.result?.ok ? state.result.analysis.repo : null
  const [url, setUrl] = useState(shown ? `https://github.com/${shown}` : '')
  const [refused, setRefused] = useState(false)
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    if (state?.busy) return
    const found = githubAddress(url.trim())
    setRefused(!found)
    if (found) a.askAnalysis({ url: `https://github.com/${found.repo}`, name: found.repo })
  }
  return (
    <Drawer title={t('ana.address')} tags={null} closeLabel={t('a.close')} onClose={a.closeDrawer}>
      <div className={s.section}>
        <p className={d.small}>{t('ana.addressIntro')}</p>
        <form className={s.form} onSubmit={submit} noValidate>
          <label htmlFor="ana-url">{t('ana.url')}</label>
          <input
            id="ana-url"
            type="url"
            autoComplete="off"
            spellCheck={false}
            maxLength={500}
            placeholder="https://github.com/"
            aria-describedby={refused ? 'ana-url-error' : 'ana-url-hint'}
            aria-invalid={refused || undefined}
            value={url}
            onChange={(ev) => (setUrl(ev.target.value), setRefused(false))}
          />
          {refused ? (
            <small id="ana-url-error" role="alert" className={s.error}>
              {t('ana.err.address')}
            </small>
          ) : (
            <small id="ana-url-hint">{t('ana.urlHint')}</small>
          )}
          <ActionsRow>
            <AnalyzeButton id={ADDRESS} submit disabled={!url.trim()}>
              {t('ana.go')}
            </AnalyzeButton>
          </ActionsRow>
        </form>
        {shown && !state?.busy && (
          <h3 className={s.repo}>
            <code>{shown}</code>
          </h3>
        )}
        <Outcome id={ADDRESS} />
      </div>
    </Drawer>
  )
}

/** The question: what leaves this computer. Nothing is read before the answer. */
export function AnalyzeModal() {
  const { t } = useI18n()
  const a = useActions()
  const m = useUi((st) => st.modal)
  if (m?.type !== 'analyze') return null
  const address = 'url' in m.target
  return (
    <Modal labelledBy="ana-h" width={560} onClose={a.closeModal}>
      <ModalHeader id="ana-h" title={t('ana.modal', m.target.name)} sub={t('ana.modalSub')} />
      <ModalBody>
        <div className={s.leaves}>
          <h3>{t('ana.leaves')}</h3>
          <ul>
            {address && <li>{t('ana.leavesAddress')}</li>}
            <li>{t('ana.leavesPackages')}</li>
          </ul>
          {!address && <p>{t('ana.offlineNote')}</p>}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        {!address && <Button onClick={() => void a.analyze(false)}>{t('ana.goOffline')}</Button>}
        <Button variant="pri" onClick={() => void a.analyze(true)}>
          {t('ana.go')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
