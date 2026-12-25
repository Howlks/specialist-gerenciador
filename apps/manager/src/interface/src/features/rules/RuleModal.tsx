// Installing a rule, from a file or text of the person's or from the catalog, and taking one out (manager/rules-and-overlap.md
// R12 to R15). The plan comes from the agent after each choice; the button runs the plan on screen, and nothing else.
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { ruleGoes, ruleStops } from '../../../../shared/rule-plan'
import type { Ai, RuleApplyResult, RulePlanResult, RuleRequest, RuleTargetView } from '../../../../shared/types'
import { showHidden } from '@specialist-agent/core/private-catalog'
import { Banner, Note, PathText } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Select } from '../../components/Field'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { AI_LABEL } from '../../state/derived'
import { useActions, useApi, useI18n, useUi } from '../../state/context'
import type { RuleTask } from '../../state/store'
import { AdvancedPlanNotice } from '../advanced/AdvancedNotice'
import { advancedPacksOf, isAdvanced, securityLevel } from '../../lib/catalog'
import { Loading } from '../profiles/parts'
import { Reasons } from '../team/Policy'
import s from './Rules.module.css'

/** The limit of the core: a larger file is not even read. */
const MAX_BYTES = 64 * 1024

/** "Meu Estilo.md" suggests `meu-estilo`: the name stays the person's to change. */
const nameFrom = (file: string) =>
  file
    .replace(/\.(mdc?|markdown|txt)$/i, '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+|-+$/g, '')
    .slice(0, 64)

type Answer = { of: string; result: RulePlanResult | 'failed' | null }

export function RuleModal({ task }: { task: RuleTask }) {
  const { t, tl, tx, fmtNum } = useI18n()
  const a = useActions()
  const api = useApi()
  const rules = useUi((st) => st.rules)
  const failed = useUi((st) => st.rulesError)
  const catalog = useUi((st) => st.catalog)
  const item = useUi((st) => (task.do === 'catalog' ? st.byId[task.id] : undefined))
  const field = useId()
  const { loadRules } = a
  // Opened from Discover, the AIs and the projects of this computer may not have been read yet.
  useEffect(() => {
    if (!rules) void loadRules()
  }, [rules, loadRules])

  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [fileError, setFileError] = useState<string | null>(null)
  const [picked, setPicked] = useState<Ai[] | null>(task.do === 'remove' ? task.ais : null)
  const [project, setProject] = useState<string | null>(task.do === 'remove' ? task.project : (rules?.project ?? null))
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [read, setRead] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<RuleApplyResult | null>(null)
  const [round, setRound] = useState(0)
  const done = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (result?.ok) done.current?.focus()
  }, [result])

  const present = (rules?.ais ?? []).map((x) => x.ai)
  const ais = picked ?? (present.includes('claude') ? ['claude' as const] : present.slice(0, 1))
  const remove = task.do === 'remove'
  const ready = !!rules && ais.length > 0 && (task.do !== 'own' || (!!name.trim() && !!text.trim()))
  const request: RuleRequest = {
    ais,
    project,
    ...(task.do === 'remove' ? { do: 'remove' as const, name: task.name } : { do: 'install' as const, from: task.do === 'catalog' ? { id: task.id } : { name: name.trim(), text } }),
  }
  const asked = JSON.stringify([round, request])
  useEffect(() => {
    if (!ready || result?.ok) return
    let current = true
    const timer = setTimeout(
      () => {
        api.rulePlan((JSON.parse(asked) as [number, RuleRequest])[1]).then(
          (r) => current && setAnswer({ of: asked, result: r }),
          () => current && setAnswer({ of: asked, result: 'failed' }),
        )
      },
      task.do === 'own' ? 300 : 0,
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [api, asked, ready, result, task.do])

  const now = ready && answer?.of === asked ? answer.result : null
  const plan = now && now !== 'failed' && now.ok ? now.plan : null
  const problems = plan ? ruleStops(plan) : []
  const goes = !!plan && !plan.stops && ruleGoes(plan) && (!plan.warn || read === plan.mark)
  const same = !!plan && !plan.stops && !problems.length && plan.targets.length > 0 && plan.targets.every((x) => x.action === 'same')
  const errorText = (r: { error: string; detail: string }) => tl(`ri.err.${r.error}`, showHidden(r.detail))

  async function pickFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    // The same file again is a change too.
    e.target.value = ''
    if (!file) return
    setFileError(null)
    if (file.size > MAX_BYTES) return setFileError(t('ri.err.tooBig'))
    try {
      const whole = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      setName(nameFrom(file.name))
      setText(whole)
    } catch {
      setFileError(t('ri.err.unreadable', 'UTF-8'))
    }
  }

  async function go() {
    if (!plan || !goes || busy) return
    setBusy(true)
    const r = await api.ruleApply(request, plan.mark, read === plan.mark).catch((): RuleApplyResult => ({ ok: false, error: 'planChanged', detail: '' }))
    setBusy(false)
    // Without the window key the call comes back empty: the banner already says how to confirm.
    if (!r) return
    setResult(r)
    if (!r.ok) setRound((n) => n + 1)
    void loadRules()
  }

  const title = remove ? t('ri.removeTitle', task.name) : item ? t('ri.catalogTitle', tx(item, 'name')) : t('ri.title')
  const who = (list: readonly Ai[]) => list.map((x) => AI_LABEL[x]).join(', ')
  if (result?.ok)
    return (
      <Modal labelledBy="ri-h" width={620} onClose={a.closeModal}>
        <ModalHeader id="ri-h" title={title} />
        <ModalBody>
          <p ref={done} tabIndex={-1} className={s.result} role="status">
            <b>{t(!result.done.length ? 'ri.nothingDone' : remove ? 'ri.removed' : 'ri.installed')}</b>
          </p>
          {result.failed.map((x) => (
            <Banner key={x.file} tone="bad" icon="alert" alert>
              {who(x.ais)}: {x.why === null ? t('ri.fileChanged', x.file) : t('ri.notWritten', x.file, showHidden(x.why))}
            </Banner>
          ))}
          <ul className={s.targets}>
            {result.done.map((x) => (
              <li key={x.file}>
                <b>{who(x.ais)}</b>
                <code>{x.file}</code>
                {x.copy && (
                  <small>
                    {t('ri.copy')} <code>{x.copy}</code>
                  </small>
                )}
              </li>
            ))}
          </ul>
          {result.done.length > 0 && <Note>{t('ri.newSession')}</Note>}
          {remove && result.done.length > 0 && <Note>{t(result.unrecorded ? 'ri.unrecorded' : 'ri.undo')}</Note>}
        </ModalBody>
        <ModalFooter>
          <Button variant="pri" onClick={a.closeModal}>
            {t('a.close')}
          </Button>
        </ModalFooter>
      </Modal>
    )

  return (
    <Modal labelledBy="ri-h" width={620} onClose={a.closeModal}>
      <ModalHeader id="ri-h" title={title} sub={t(remove ? 'ri.removeSub' : 'ri.sub')} />
      <ModalBody>
        {result && (
          <Banner tone="bad" icon="alert" alert>
            {errorText(result)}
          </Banner>
        )}
        {task.do === 'own' && (
          <>
            <div className={s.file}>
              <label className={s.fileButton}>
                <input type="file" accept=".md,.mdc,.markdown,.txt,text/markdown,text/plain" onChange={(e) => void pickFile(e)} />
                <span>{t('ri.pick')}</span>
              </label>
              <small>{t('ri.pickHint')}</small>
            </div>
            {fileError && (
              <Banner tone="bad" icon="alert" alert>
                {fileError}
              </Banner>
            )}
            <div className={s.field}>
              <label htmlFor={`${field}-name`}>{t('ri.name')}</label>
              <input id={`${field}-name`} type="text" autoComplete="off" spellCheck={false} maxLength={64} value={name} aria-describedby={`${field}-hint`} onChange={(e) => setName(e.target.value)} />
              <small id={`${field}-hint`}>{t('ri.nameHint')}</small>
            </div>
            <div className={s.field}>
              <label htmlFor={`${field}-text`}>{t('ri.text')}</label>
              <textarea id={`${field}-text`} rows={6} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          </>
        )}
        {item && (
          <p className={s.source}>
            <a href={`https://github.com/${item.repo}/blob/${item.i.commit}/${item.i.file}`} target="_blank" rel="noreferrer">
              {item.repo}/{item.i.file}
            </a>
            <span>
              {t('ri.license')}: {item.gh?.license || t('ri.noLicense')}{item.security && <> · {tl(`security.${securityLevel(item)}`)}</>}
            </span>
          </p>
        )}
        {!rules ? (
          failed ? <Banner tone="bad" icon="alert" alert>{t('rl.errorSub')}</Banner> : <Loading>{t('rl.loading')}</Loading>
        ) : !present.length ? (
          <Banner tone="warn" icon="alert">{t('rl.noAiSub')}</Banner>
        ) : (
          <>
            {!remove && rules.projects.length > 0 && (
              <div className={s.pick}>
                <span aria-hidden="true">{t('ri.where')}</span>
                <Select label={t('ri.where')} value={project ?? ''} onChange={(v) => setProject(v || null)} options={[{ value: '', label: t('ri.everywhere') }, ...rules.projects.map((p) => ({ value: p.id, label: t('ov.project', p.path) }))]} />
              </div>
            )}
            <fieldset className={s.ais}>
              <legend>{t(remove ? 'ri.fromAis' : 'ri.ais')}</legend>
              {(remove ? task.ais : present).map((ai) => (
                <label key={ai}>
                  <input type="checkbox" checked={ais.includes(ai)} onChange={() => setPicked(ais.includes(ai) ? ais.filter((x) => x !== ai) : [...ais, ai])} />
                  {AI_LABEL[ai]}
                </label>
              ))}
            </fieldset>
          </>
        )}
        <div aria-live="polite" aria-busy={ready && !now ? true : undefined} className={s.plan}>
          {!ready ? (
            rules && present.length > 0 && <p className={s.none}>{t(!ais.length ? 'ri.needAi' : 'ri.needText')}</p>
          ) : !now ? (
            <Loading>{t(task.do === 'catalog' ? 'ri.downloading' : 'ri.reading')}</Loading>
          ) : now === 'failed' ? (
            <Banner tone="bad" icon="alert" action={<Button small onClick={() => setRound((n) => n + 1)}>{t('rl.retry')}</Button>}>
              {t('err.action')}
            </Banner>
          ) : !now.ok ? (
            <Banner tone="bad" icon="alert" action={now.error === 'network' || now.error === 'status' ? <Button small onClick={() => setRound((n) => n + 1)}>{t('rl.retry')}</Button> : undefined}>
              {errorText(now)}
            </Banner>
          ) : now.plan.stops ? (
            <Banner tone="bad" icon="alert">
              {t('pol.stops')}
              <Reasons list={now.plan.stops} />
            </Banner>
          ) : (
            <>
              <h3>{t('ri.plan')}</h3>
              <ul className={s.targets}>
                {now.plan.targets.map((x) => (
                  <Target key={x.file} target={x} who={who(x.ais)} />
                ))}
                {now.plan.problems.map((x) => (
                  <li key={x.ai} data-stop={problems.includes(x) || undefined}>
                    <b>{AI_LABEL[x.ai]}</b>
                    {x.file && <code>{x.file}</code>}
                    <span>{tl(`ri.p.${x.problem}`)}</span>
                  </li>
                ))}
              </ul>
              {problems.length > 0 && <p className={s.stop}>{t('ri.stopped')}</p>}
              {same && <Note icon="check">{t('ri.same')}</Note>}
            </>
          )}
        </div>
        {plan?.text !== undefined && (
          <section className={s.whole}>
            <h3>{t('ri.whole', fmtNum(plan.tokens ?? 0))}</h3>
            <pre tabIndex={0} role="region" aria-label={t('ri.wholeLabel')}>
              {showHidden(plan.text)}
            </pre>
          </section>
        )}
        {plan?.warn && item && (
          <Warn risk={securityLevel(item) === 'risk'}>
            <AdvancedPlanNotice items={isAdvanced(item) ? [item] : []} packs={advancedPacksOf(item.id, catalog.packs)} acked={read === plan.mark} onAck={(on) => setRead(on ? plan.mark : null)} />
            {!isAdvanced(item) && !advancedPacksOf(item.id, catalog.packs).length && (
              <label className={s.ack}>
                <input type="checkbox" checked={read === plan.mark} onChange={(e) => setRead(e.currentTarget.checked ? plan.mark : null)} />
                {t('adv.ack')}
              </label>
            )}
          </Warn>
        )}
      </ModalBody>
      <ModalFooter legal={t(remove ? 'ri.removeLegal' : 'ri.legal')}>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" disabled={!goes || busy} aria-busy={busy || undefined} onClick={() => void go()}>
          {t(remove ? 'ri.removeGo' : 'ri.go')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

function Warn({ risk, children }: { risk: boolean; children: ReactNode }) {
  const { t } = useI18n()
  return (
    <>
      {risk && (
        <Banner tone="bad" icon="alert">
          {t('ri.risk')}
        </Banner>
      )}
      {children}
    </>
  )
}

function Target({ target: x, who }: { target: RuleTargetView; who: string }) {
  const { t, tl, fmtNum } = useI18n()
  return (
    <li>
      <b>{who}</b>
      <code>{x.file}</code>
      <span>{tl(`ri.a.${x.action}`)}</span>
      {x.over && <span className={s.warn}>{t('ri.over', fmtNum(x.over))}</span>}
      {x.hides && <span className={s.warn}>{t('ri.hides', x.hides)}</span>}
      {x.shared && x.action !== 'same' && <span className={s.warn}>{t('ri.shared')}</span>}
    </li>
  )
}
