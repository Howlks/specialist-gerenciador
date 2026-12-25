'use client'
// "Como funciona em 3 passos" on the home page: install Specialist Agent (the command, or the scripts path with no agent
// published), check the PC (how many projects run on it) and ask the AI (the connector command) or click install.
import Link from '@/components/SiteLink'
import type { ReactNode } from 'react'
import { useSiteRouter } from '@/lib/i18n/site-path'
import { ITEMS, STAR_THRESHOLD } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { Section } from '@/components/Section'
import { InstallCommand } from '../app/InstallCommand'
import { hasAgent, managerAddress } from '../app/links'
import { commandSystem, useOnPhone } from '../app/useHasApp'
import { winMcp } from '../installer/common'
import { browserSystem } from '../my-pc/detection'
import { longPc, pcIsKnown } from '../my-pc/pc'
import { usePC, useVerdict } from '../my-pc/usePC'
import { useWindows } from '../windows/WindowsProvider'
import { CONNECT_COMMAND, CopyLine } from './AskYourAi'
import s from './Steps.module.css'

function Step({ n, title, id, children }: { n: number; title: string; id?: string; children: ReactNode }) {
  const T = useT()
  return (
    <li className={s.step} id={id}>
      <span className={s.n} aria-hidden="true">
        {n}
      </span>
      <h3>
        <span className="sr">{T.t('steps.n', { n })}: </span>
        {title}
      </h3>
      {children}
    </li>
  )
}

/** The anchor the manager's update window opens (`<site>/#instalar`): a public address, so it keeps its name. */
const INSTALL_ANCHOR = 'instalar'

/** Step 1: with the agent published, the install command and the manager buttons; otherwise My setup and npx. */
function Install() {
  const T = useT()
  const { app, npm } = useConfig()
  const { open } = useWindows()
  const phone = useOnPhone()
  if (hasAgent(app))
    return (
      <Step n={1} title={T.t('app.cardH')} id={INSTALL_ANCHOR}>
        <p className="note">{T.t('qa.appSub')}</p>
        <InstallCommand compact />
        <div className={`row-btns ${s.end}`}>
          <Button size="sm" onClick={() => open('app')}>
            {T.t('qa.appSee')}
          </Button>
          {!phone && (
            <Button size="sm" icon="app" href={managerAddress(app.port)} external>
              {T.t('qa.appOpen')}
            </Button>
          )}
        </div>
      </Step>
    )
  return (
    <Step n={1} title={T.t('qa.instH')} id={INSTALL_ANCHOR}>
      <p className="note">{T.t('qa.instSub')}</p>
      {npm.version && (
        <>
          <span className="note">{T.t('qa.instCli')}</span>
          <pre className={s.cmd}>npx specialist-agent</pre>
        </>
      )}
      <div className={`row-btns ${s.end}`}>
        <Button size="sm" variant="pri" href="/setup">
          {T.t('qa.instBtn')}
        </Button>
      </div>
    </Step>
  )
}

/** Step 2: the computer and how many programs run well, at the limit or do not run. */
function CheckPc() {
  const T = useT()
  const pc = usePC()
  const verdictOf = useVerdict()
  const { open } = useWindows()
  const router = useSiteRouter()
  const count = { ok: 0, slow: 0, no: 0, none: 0 }
  for (const m of ITEMS) {
    if (!m.env.includes('app') || m.gh.stars < STAR_THRESHOLD) continue
    const k = verdictOf(m).k
    count[k === 'addon' ? 'ok' : k]++
  }
  const known = pcIsKnown(pc) && !count.none
  return (
    <Step n={2} title={T.t('how.p2T')}>
      <p className="note">{T.t('steps.2sub')}</p>
      {pcIsKnown(pc) && <p className={s.pc}>{longPc(pc, T)}</p>}
      {known ? (
        <>
          <div className={s.bar} role="img" aria-label={T.t('pcs.aria', { ok: count.ok, slow: count.slow, no: count.no })}>
            <i className={s.ok} style={{ flex: count.ok }} />
            <i className={s.slow} style={{ flex: count.slow }} />
            <i className={s.no} style={{ flex: count.no }} />
          </div>
          <div className={s.legend}>
            <span className={s.ok}>{T.t('pcs.ok', { n: count.ok })}</span>
            <span className={s.slow}>{T.t('pcs.slow', { n: count.slow })}</span>
            <span className={s.no}>{T.t('pcs.no', { n: count.no })}</span>
          </div>
        </>
      ) : (
        <p className="note">{pc.os === 'mobile' ? T.t('pcs.mobile') : T.t('pcs.tell')}</p>
      )}
      <div className={`row-btns ${s.end}`}>
        <Button size="sm" icon="chip" onClick={() => open('pc')}>
          {T.t('pcs.adjust')}
        </Button>
        {pcIsKnown(pc) && (
          <button type="button" className="link" onClick={() => router.push('/explore?fits=1')}>
            {T.t('pcs.fits')}
          </button>
        )}
      </div>
    </Step>
  )
}

/** Step 3: the command that turns on the connector (with `cmd /c` on Windows), only with the CLI on npm; or the packs. */
function Connect() {
  const T = useT()
  const { npm } = useConfig()
  const { pc } = useAppState()
  const browser = useMounted() ? browserSystem() : ''
  const command = commandSystem(pc.os, browser) === 'win' ? winMcp(CONNECT_COMMAND) : CONNECT_COMMAND
  return (
    <Step n={3} title={T.t('steps.3T')} id="connect">
      {npm.version ? (
        <>
          <p className="note">{T.t('steps.3sub')}</p>
          <span className="lbl">{T.t('ask.connect')}</span>
          <div className={s.command}>
            <CopyLine text={command} okKey="app.copied" label={T.t('ask.copyCmd')} className={s.cmd} />
          </div>
          <p className="note">{T.t('ask.connectNote')}</p>
          <p className="note">
            {T.t('steps.3chat')}{' '}
            <Link className="link" href="/explore?ai=chatgpt">
              {T.t('steps.3chatLink')}
            </Link>
          </p>
        </>
      ) : (
        <p className="note">{T.t('steps.3noNpm')}</p>
      )}
      <Link className={`link ${s.end}`} href="/packs">
        {T.t('steps.packs')}
      </Link>
    </Step>
  )
}

export function Steps() {
  const T = useT()
  return (
    <Section id="steps" title={T.t('steps.h')} sub={T.t('steps.sub')}>
      <ol className={s.steps}>
        <Install />
        <CheckPc />
        <Connect />
      </ol>
    </Section>
  )
}
