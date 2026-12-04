'use client'
// The example conversation in the hero: a scenario (a catalog pack) and an AI (the look of the window). The window plays
// the request, one line per connector call, the result clip and the closing line. It plays only while visible, rotates
// the scenarios until a tab is picked, and the rotation stops while the pointer or the focus is on it. With "reduce
// motion" it shows the final state, with the clip stopped on its poster.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { DEMO_MEDIA } from './media'
import { AIS, SCENARIOS, buildScript, timeline, type DemoAi, type DemoScript, type Scenario, type Timeline } from './scenarios'
import s from './HeroDemo.module.css'

const TICK = 50
const PANEL = 'demo-panel'

function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)')
    const read = () => setReduce(q.matches)
    read()
    q.addEventListener?.('change', read)
    return () => q.removeEventListener?.('change', read)
  }, [])
  return reduce
}

/** WAI-ARIA tabs: only the selected tab is in the tab order; arrows (wrapping), Home and End move and select. */
function Tabs({ label, ids, labels, active, onPick, className }: { label: string; ids: string[]; labels: string[]; active: number; onPick: (i: number) => void; className: string }) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const onKey = (e: KeyboardEvent) => {
    const n = labels.length
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : step ? (active + step + n) % n : -1
    if (to < 0) return
    e.preventDefault()
    onPick(to)
    buttons.current[to]?.focus()
  }
  return (
    <div role="tablist" aria-label={label} className={className} onKeyDown={onKey}>
      {labels.map((l, i) => (
        <button
          key={ids[i]}
          ref={(b) => {
            buttons.current[i] = b
          }}
          id={ids[i]}
          type="button"
          role="tab"
          aria-selected={i === active}
          aria-controls={PANEL}
          tabIndex={i === active ? 0 : -1}
          onClick={() => onPick(i)}
        >
          {l}
        </button>
      ))}
    </div>
  )
}

/** The clip: mounted once the calls start (so it is ready when shown), played only when asked. */
function Clip({ scenario, shown, mounted, play, onToggle }: { scenario: Scenario; shown: boolean; mounted: boolean; play: boolean; onToggle: () => void }) {
  const T = useT()
  const clip = DEMO_MEDIA[scenario.id]
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = video.current
    if (!v) return
    if (play && v.paused) v.play()?.catch(() => undefined)
    else if (!play && !v.paused) v.pause()
  }, [play, mounted])
  return (
    <figure className={s.media}>
      <div className={s.frame} style={{ aspectRatio: `${clip.width} / ${clip.height}` }}>
        {mounted && (
          <video
            ref={video}
            className={shown ? s.on : undefined}
            muted
            loop
            playsInline
            preload={play ? 'auto' : 'none'}
            poster={clip.poster}
            width={clip.width}
            height={clip.height}
            aria-label={T.t(scenario.caption)}
          >
            <source src={clip.webm} type="video/webm" />
            <source src={clip.mp4} type="video/mp4" />
          </video>
        )}
        {!shown && <span className={s.wait}>{T.t('demo.result')}</span>}
        {shown && (
          <button type="button" className={s.playBtn} aria-label={T.t(play ? 'demo.pause' : 'demo.play')} onClick={onToggle}>
            <Icon name={play ? 'pause' : 'play'} />
          </button>
        )}
      </div>
      <figcaption className={s.caption}>
        <b>{T.t(scenario.caption)}</b>: {T.t('demo.capNote')}
      </figcaption>
    </figure>
  )
}

interface TranscriptProps {
  scenario: Scenario
  script: DemoScript
  tl: Timeline
  /** ms since the start of the script; Infinity is the final state. */
  at: number
  look: DemoAi['look']
  active: boolean
  play: boolean
  onToggle: () => void
}

function Transcript({ scenario, script, tl, at, look, active, play, onToggle }: TranscriptProps) {
  const T = useT()
  const chars = at >= tl.typed ? script.request.length : Math.floor(at / tl.perChar)
  const typing = active && chars < script.request.length
  const hidden = (ms: number) => at < ms
  return (
    <ol className={s.lines} aria-hidden={!active || undefined} data-active={active || undefined}>
      <li className={s.req}>
        <span className={s.who}>{look === 'terminal' ? '>' : T.t('demo.you')}</span>
        <p>
          {script.request.slice(0, chars)}
          {typing && <i className={s.caret} data-caret aria-hidden="true" />}
          <span className={s.ghost} aria-hidden="true">
            {script.request.slice(chars)}
          </span>
        </p>
      </li>
      {script.calls.map((c, i) => {
        const t = tl.calls[i]!
        const state = at < t.start ? 'wait' : at < t.done ? 'run' : 'done'
        return (
          <li key={c.tool} className={s.call} data-state={state} aria-hidden={state === 'wait' || undefined}>
            <span className={s.mark}>{state === 'done' ? <Icon name="check" /> : <i className={s.spin} />}</span>
            <span className={s.tool}>
              <span className={s.server}>specialist-agent</span> · {c.tool}
            </span>
            <span className={s.res}>{c.result}</span>
          </li>
        )
      })}
      <li className={s.result}>
        {active ? (
          <Clip scenario={scenario} shown={!hidden(tl.media)} mounted={!hidden(tl.typed)} play={play && !hidden(tl.media)} onToggle={onToggle} />
        ) : (
          <div className={s.frame} style={{ aspectRatio: `${DEMO_MEDIA[scenario.id].width} / ${DEMO_MEDIA[scenario.id].height}` }} />
        )}
      </li>
      <li className={s.close} data-state={hidden(tl.closing) ? 'wait' : 'done'} aria-hidden={hidden(tl.closing) || undefined}>
        <span className={s.mark}>
          <Icon name="check" />
        </span>
        <p>{script.closing}</p>
      </li>
    </ol>
  )
}

/** Window chrome of each AI: generic shapes with the product name as text only. */
function Chrome({ ai, folder }: { ai: DemoAi; folder: string }) {
  const title = ai.look === 'terminal' ? `${ai.name} · ~/${folder}` : ai.look === 'editor' ? `${folder} — ${ai.name}` : ai.name
  return (
    <div className={s.bar}>
      <span className={s.dots} aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className={s.title}>{title}</span>
      {ai.look !== 'terminal' && (
        <span className={s.chip}>
          <Icon name="plug" />
          specialist-agent
        </span>
      )}
    </div>
  )
}

export function HeroDemo() {
  const T = useT()
  const reduce = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const [sc, setSc] = useState(0)
  const [ai, setAi] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [auto, setAuto] = useState(true)
  const [held, setHeld] = useState({ hover: false, focus: false })
  const [inView, setInView] = useState(true)
  const [pageVisible, setPageVisible] = useState(true)
  /** The person's play or pause on the clip, until the scenario changes. */
  const [choice, setChoice] = useState<'play' | 'pause' | null>(null)

  const scripts = useMemo(() => SCENARIOS.map((x) => buildScript(x, T)), [T])
  const lines = useMemo(() => scripts.map(timeline), [scripts])
  const tl = lines[sc]!
  const done = elapsed >= tl.end
  const running = !reduce && inView && pageVisible && !(auto && (held.hover || held.focus)) && (!done || auto)
  const at = reduce ? Infinity : elapsed
  const look = AIS[ai]!

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(!!e?.isIntersecting), { threshold: 0.2 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    const read = () => setPageVisible(document.visibilityState !== 'hidden')
    read()
    document.addEventListener('visibilitychange', read)
    return () => document.removeEventListener('visibilitychange', read)
  }, [])
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setElapsed((e) => e + TICK), TICK)
    return () => window.clearInterval(id)
  }, [running])
  // The end of a script: the next scenario while rotating.
  useEffect(() => {
    if (!done || !auto || reduce) return
    setSc((i) => (i + 1) % SCENARIOS.length)
    setElapsed(0)
    setChoice(null)
  }, [done, auto, reduce])

  const pickScenario = (i: number) => {
    setAuto(false)
    setChoice(null)
    setSc(i)
    setElapsed(0)
  }
  const pickAi = (i: number) => {
    setAuto(false)
    setAi(i)
  }
  const play = inView && pageVisible && (choice ? choice === 'play' : !reduce)

  return (
    <div
      ref={root}
      className={s.demo}
      onMouseEnter={() => setHeld((h) => ({ ...h, hover: true }))}
      onMouseLeave={() => setHeld((h) => ({ ...h, hover: false }))}
      onFocus={() => setHeld((h) => ({ ...h, focus: true }))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld((h) => ({ ...h, focus: false }))
      }}
    >
      <div className={s.head}>
        <span className={s.label}>{T.t('demo.label')}</span>
        <Tabs
          label={T.t('demo.scenarioPick')}
          className={s.tabs}
          ids={SCENARIOS.map((x) => `demo-s-${x.id}`)}
          labels={SCENARIOS.map((x) => T.t(x.label))}
          active={sc}
          onPick={pickScenario}
        />
        <Tabs label={T.t('demo.aiPick')} className={`${s.tabs} ${s.ais}`} ids={AIS.map((x) => `demo-ai-${x.id}`)} labels={AIS.map((x) => x.name)} active={ai} onPick={pickAi} />
      </div>
      <div id={PANEL} role="tabpanel" aria-labelledby={`demo-s-${SCENARIOS[sc]!.id} demo-ai-${look.id}`} className={s.window} data-look={look.look}>
        <Chrome ai={look} folder={T.t('demo.folder')} />
        <div className={s.body}>
          {look.look === 'editor' && (
            <div className={s.editor} aria-hidden="true">
              <div className={s.tree}>
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
              <div className={s.code}>
                {[62, 80, 45, 70, 30, 55, 76, 40, 66, 50].map((w, i) => (
                  <i key={i} style={{ width: `${w}%` }} />
                ))}
              </div>
            </div>
          )}
          <div className={s.talk}>
            <div className={s.stack}>
              {SCENARIOS.map((x, i) => (
                <Transcript
                  key={x.id}
                  scenario={x}
                  script={scripts[i]!}
                  tl={lines[i]!}
                  at={i === sc ? at : Infinity}
                  look={look.look}
                  active={i === sc}
                  play={i === sc && play}
                  onToggle={() => setChoice(play ? 'pause' : 'play')}
                />
              ))}
            </div>
            {look.look !== 'terminal' && (
              <div className={s.input} aria-hidden="true">
                {T.t('demo.input')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
