'use client'
// The example conversation in the hero: a scenario (a real example and its catalog pack) and an AI (the look of the
// window). The window plays the request, one line per connector call, the second message (the real prompt, shortened),
// one line per skill or tool that really made the example, and the result: the recording of the real example, which
// appears only when the step that makes it runs, first as "being built" and then sharp and playing. Under it, "Como foi
// feito" links to the example page's panel with the whole story. The window has a fixed height and the conversation scrolls inside it, following the newest line, so nothing
// below moves. It plays only while visible, rotates the scenarios until a tab is picked, and the rotation stops while
// the pointer or the focus is on it. With "reduce motion" it shows the final state, with the clip stopped on its poster.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { MAKING_OF_ANCHOR, exampleCaption, exampleClip, exampleHref } from '../../examples/examples'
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

/**
 * The result: exists only from the step that makes it. While being built it shows the real poster, blurred and dimmed,
 * with a progress line and "Montando o resultado…"; then the recording sharpens in and plays (when asked).
 */
function Result({ scenario, at, tl, play, still, onToggle }: { scenario: Scenario; at: number; tl: Timeline; play: boolean; still: boolean; onToggle: () => void }) {
  const T = useT()
  const clip = exampleClip(scenario.id, T.lang)
  const ready = at >= tl.media
  const progress = Math.min(1, Math.max(0, (at - tl.build) / (tl.media - tl.build)))
  const video = useRef<HTMLVideoElement>(null)
  const title = T.t(scenario.example.title)
  useEffect(() => {
    const v = video.current
    if (!v) return
    if (play && ready && v.paused) v.play()?.catch(() => undefined)
    else if ((!play || !ready) && !v.paused) v.pause()
  }, [play, ready])
  return (
    <li className={s.result} data-state={ready ? 'ready' : 'build'}>
      <div className={s.step}>
        <span className={s.mark}>{ready ? <Icon name="check" /> : <i className={s.spin} />}</span>
        <span className={s.stepText}>{title}</span>
      </div>
      <figure className={s.media}>
        <div className={s.frame} style={{ aspectRatio: `${clip.width} / ${clip.height}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the poster is a static file of the export */}
          <img className={s.poster} src={clip.poster} alt="" width={clip.width} height={clip.height} decoding="async" />
          <video ref={video} className={s.video} muted loop playsInline preload={still ? 'none' : 'auto'} poster={clip.poster} width={clip.width} height={clip.height} aria-label={title}>
            <source src={clip.webm} type="video/webm" />
            <source src={clip.mp4} type="video/mp4" />
          </video>
          {!ready && (
            <span className={s.building}>
              <span>{T.t('xmp.building')}</span>
              <span className={s.progress} aria-hidden="true">
                <i style={{ transform: `scaleX(${progress.toFixed(3)})` }} />
              </span>
            </span>
          )}
          {ready && (
            <button type="button" className={s.playBtn} aria-label={T.t(play ? 'demo.pause' : 'demo.play')} onClick={onToggle}>
              <Icon name={play ? 'pause' : 'play'} />
            </button>
          )}
        </div>
        <figcaption className={s.caption}>
          <span className={s.made}>{exampleCaption(scenario.example, T)}</span>
          <span className={s.links}>
            <a className={s.how} href={exampleHref(scenario.id, T.lang, MAKING_OF_ANCHOR)}>
              <span className={s.howWord}>{T.t('xmp.how')}</span>
              <span className="sr">{T.t('xmp.howOf', { x: title })}</span>{' '}
              <span className={s.howMeta}>{T.tn('xmp.howMeta', scenario.example.prompts, { date: T.data(scenario.example.date) })}</span>
            </a>
            <a className={s.open} href={exampleHref(scenario.id, T.lang)} aria-label={T.t('xmp.openAria', { x: title })}>
              {T.t('xmp.open')}
              <Icon name="ext" />
            </a>
          </span>
        </figcaption>
      </figure>
    </li>
  )
}

interface TranscriptProps {
  scenario: Scenario
  script: DemoScript
  tl: Timeline
  /** ms since the start of the script; Infinity is the final state. */
  at: number
  look: DemoAi['look']
  play: boolean
  /** Reduce motion: the clip loads only if the person plays it. */
  still: boolean
  onToggle: () => void
}

function Message({ text, chars, typing, who }: { text: string; chars: number; typing: boolean; who: string }) {
  return (
    <li className={s.req}>
      <span className={s.who}>{who}</span>
      <p>
        {text.slice(0, chars)}
        {typing && <i className={s.caret} data-caret aria-hidden="true" />}
        <span className={s.ghost} aria-hidden="true">
          {text.slice(chars)}
        </span>
      </p>
    </li>
  )
}

function Transcript({ scenario, script, tl, at, look, play, still, onToggle }: TranscriptProps) {
  const T = useT()
  const chars = at >= tl.typed ? script.request.length : Math.floor(at / tl.perChar)
  const chars2 = at >= tl.nextTyped ? script.next.length : Math.max(0, Math.floor((at - tl.nextStart) / tl.perChar2))
  const who = look === 'terminal' ? '›' : T.t('demo.you')
  return (
    <ol className={s.lines}>
      <Message text={script.request} chars={chars} typing={chars < script.request.length} who={who} />
      {script.calls.map((c, i) => {
        const t = tl.calls[i]!
        if (at < t.start) return null
        const state = at < t.done ? 'run' : 'done'
        return (
          <li key={c.tool} className={s.call} data-state={state}>
            <span className={s.mark}>{state === 'done' ? <Icon name="check" /> : <i className={s.spin} />}</span>
            <span className={s.tool}>
              <span className={s.server}>specialist-agent</span> · {c.tool}
            </span>
            <span className={s.res}>{c.result}</span>
          </li>
        )
      })}
      {at >= tl.nextStart && <Message text={script.next} chars={chars2} typing={chars2 < script.next.length} who={who} />}
      {script.steps.map((x, i) => {
        const t = tl.steps[i]!
        if (at < t.start) return null
        const state = at < t.done ? 'run' : 'done'
        return (
          <li key={`${x.by}-${x.name}`} className={`${s.call} ${s.work}`} data-state={state} data-step={x.by}>
            <span className={s.mark}>{state === 'done' ? <Icon name="check" /> : <i className={s.spin} />}</span>
            <span className={s.tool}>
              <span className={s.server}>{x.by}</span> · {x.name}
            </span>
            <span className={s.res}>{x.did}</span>
          </li>
        )
      })}
      {at >= tl.build && <Result scenario={scenario} at={at} tl={tl} play={play} still={still} onToggle={onToggle} />}
    </ol>
  )
}

/** Window chrome of each AI: generic shapes with the product name as text only. */
function Chrome({ ai, folder }: { ai: DemoAi; folder: string }) {
  const title = ai.look === 'terminal' ? `~/${folder} — ${ai.name}` : ai.look === 'editor' ? `${folder} — ${ai.name}` : ai.name
  return (
    <div className={s.bar}>
      <span className={s.dots} aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className={s.title}>{title}</span>
      <span className={s.chip}>
        <Icon name="plug" />
        specialist-agent
      </span>
    </div>
  )
}

const FILES = ['index.html', 'style.css', 'main.js', 'README.md']

/** Cursor: a generic editor beside the chat, with the project's files and a few lines of code (decoration only). */
function Editor({ folder }: { folder: string }) {
  return (
    <div className={s.editor} aria-hidden="true">
      <div className={s.tree}>
        <span className={s.treeHead}>{folder}</span>
        {FILES.map((f, i) => (
          <span key={f} className={i === 0 ? s.fileOn : undefined}>
            {f}
          </span>
        ))}
      </div>
      <div className={s.code}>
        <span className={s.tabFile}>index.html</span>
        <pre>
          <b>{'<main'}</b> <i>class</i>=<u>&quot;hero&quot;</u>
          <b>{'>'}</b>
          {'\n  '}
          <b>{'<h1>'}</b>
          {'…'}
          <b>{'</h1>'}</b>
          {'\n  '}
          <b>{'<canvas'}</b> <i>id</i>=<u>&quot;scene&quot;</u>
          <b>{'>'}</b>
          <b>{'</canvas>'}</b>
          {'\n'}
          <b>{'</main>'}</b>
          {'\n'}
          <b>{'<script'}</b> <i>type</i>=<u>&quot;module&quot;</u> <i>src</i>=<u>&quot;main.js&quot;</u>
          <b>{'>'}</b>
          <b>{'</script>'}</b>
        </pre>
      </div>
    </div>
  )
}

export function HeroDemo() {
  const T = useT()
  const reduce = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  /** The person scrolled the conversation up: stop following the newest line until they come back down. */
  const away = useRef(false)
  /** When the window last scrolled by itself: its own smooth scroll is not the person scrolling. */
  const autoAt = useRef(0)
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

  // The conversation follows its newest line inside the window (never the page), and starts at the top on a new scenario.
  const script = scripts[sc]!
  const shownCalls = tl.calls.filter((c) => at >= c.start).length
  const shownSteps = tl.steps.filter((c) => at >= c.start).length
  const stage = [at >= tl.typed, shownCalls, at >= tl.calls.at(-1)!.done, at >= tl.nextStart, Math.floor(Math.max(0, Math.min(at, tl.nextTyped) - tl.nextStart) / 400), shownSteps, at >= tl.build, at >= tl.media].join()
  useEffect(() => {
    away.current = false
    const el = scroller.current
    if (el) el.scrollTop = 0
  }, [sc])
  useEffect(() => {
    const el = scroller.current
    if (!el || away.current) return
    const top = el.scrollHeight - el.clientHeight
    if (top <= el.scrollTop + 1) return
    autoAt.current = Date.now()
    if (reduce || typeof el.scrollTo !== 'function') el.scrollTop = top
    else el.scrollTo({ top, behavior: 'smooth' })
  }, [stage, ai, reduce])
  const onUserScroll = () => {
    const el = scroller.current
    if (!el || Date.now() - autoAt.current < 800) return
    away.current = el.scrollHeight - el.clientHeight - el.scrollTop > 24
  }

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
          {look.look === 'editor' && <Editor folder={T.t('demo.folder')} />}
          <div className={s.talk}>
            {look.look === 'editor' && <span className={s.paneHead} aria-hidden="true">Chat</span>}
            <div ref={scroller} className={s.scroll} onScroll={onUserScroll} data-testid="demo-scroll">
              <Transcript
                key={SCENARIOS[sc]!.id}
                scenario={SCENARIOS[sc]!}
                script={script}
                tl={tl}
                at={at}
                look={look.look}
                play={play}
                still={reduce && choice !== 'play'}
                onToggle={() => setChoice(play ? 'pause' : 'play')}
              />
            </div>
            <div className={s.input} aria-hidden="true">
              {look.look === 'terminal' ? (
                <>
                  <span className={s.prompt}>›</span>
                  <i className={s.caretIdle} />
                </>
              ) : (
                <>
                  <span>{T.t('demo.input')}</span>
                  <span className={s.send}>
                    <Icon name="up" />
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
