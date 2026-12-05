// Analema landing page: hero sun, cyanotype prints, the ?autoplay=1 tour and the example form.
const SA = window.SAExample || { lang: 'pt', t: (o) => o.pt }
const root = document.documentElement
const AUTOPLAY = new URLSearchParams(location.search).get('autoplay') === '1'
const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)')
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches
let reduced = reduceMQ.matches && !AUTOPLAY

const $ = (s, el = document) => el.querySelector(s)
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s))
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)
const easeOut = (u) => 1 - Math.pow(1 - u, 3)
const barH = () => parseFloat(getComputedStyle(root).getPropertyValue('--sa-bar-h')) || 48

const hero = $('.hero')
const heroCanvas = $('.hero-canvas')
const works = $$('.work')
const prints = $$('.print')
const readout = { time: $('.sun-time'), az: $('.sun-az'), alt: $('.sun-alt'), dot: $('.sun-dot'), hint: $('.sun-hint') }

/* ---------------------------------------------------------------- text */

function setHint() {
  const place = 'Recife, 8° S'
  let extra = ''
  if (heroGL && !reduced && !AUTOPLAY) extra = fine ? SA.t({ pt: 'mova o cursor para mudar a hora', en: 'move the pointer to change the hour' }) : SA.t({ pt: 'role a página para passar o dia', en: 'scroll to move through the day' })
  readout.hint.textContent = extra ? place + ' · ' + extra : place
}

/* ---------------------------------------------------------------- reveal */

if (!AUTOPLAY && !reduced && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) }
  }, { rootMargin: '0px 0px -12% 0px' })
  prints.forEach((p) => io.observe(p))
} else prints.forEach((p) => p.classList.add('is-in'))

/* ---------------------------------------------------------------- 3D */

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') || c.getContext('webgl')
    if (!gl) return false
    const lose = gl.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
    return true
  } catch (e) {
    return false
  }
}

let S = null // scene module
let glDone = false
let printsFailed = false
let heroGL = null
let printsGL = null
let heroVisible = true
let heroDirty = true
const BASE = { yaw: 0.6, pitch: 0.3 }
const st = { hour: 7.9, yaw: BASE.yaw, pitch: BASE.pitch, sunYaw: 0 }
const goal = { hour: 7.9, yaw: BASE.yaw, pitch: BASE.pitch }
const pointer = { x: 0, y: 0 }
let shown = ''

function updateReadout() {
  const s = S.sunAt(st.hour)
  const mins = Math.round((st.hour * 60) / 5) * 5
  const hh = String(Math.floor(mins / 60)).padStart(2, '0')
  const mm = String(mins % 60).padStart(2, '0')
  const key = hh + mm + Math.round(s.az) + Math.round(s.alt)
  if (key === shown) return
  shown = key
  readout.time.textContent = hh + ':' + mm
  readout.az.textContent = Math.round(s.az) + '°'
  readout.alt.textContent = Math.round(s.alt) + '°'
  const f = s.f, a = 1 - f
  readout.dot.setAttribute('cx', (a * a * 4 + 2 * a * f * 60 + f * f * 116).toFixed(1))
  readout.dot.setAttribute('cy', (a * a * 38 + 2 * a * f * -18 + f * f * 38).toFixed(1))
}

// Free vertical band between the header and the title, as fractions of the hero height.
// offsetTop ignores the entrance transform, so the band is stable while the copy rises.
function heroBand() {
  const h = hero.clientHeight || 1
  const head = $('.head', hero)
  const copy = $('.hero-copy', hero)
  return { top: (head.offsetTop + head.offsetHeight) / h, bottom: (copy.offsetTop - 12) / h }
}

const printState = prints.map(() => ({ lit: 0, target: 0, dirty: true }))

function initPrints() {
  if (printsGL || !S) return
  try {
    printsGL = S.createPrints($$('.print-canvas'))
  } catch (e) {
    printsGL = null
    printsFailed = true
    return
  }
  printState.forEach((p) => (p.dirty = true))
  wake()
}

async function init3D() {
  if (!hasWebGL()) return
  try {
    S = await import('./scene.js')
    heroGL = S.createHero(heroCanvas)
  } catch (e) {
    S = null
    heroGL = null
    return
  }
  if ('ResizeObserver' in window) new ResizeObserver(() => { heroGL.resize(heroBand()); heroDirty = true; wake() }).observe(heroCanvas)
  else heroGL.resize(heroBand())
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((e) => { heroVisible = e[e.length - 1].isIntersecting; wake() }).observe(hero)
    const near = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { initPrints(); near.disconnect() } }, { rootMargin: '600px 0px' })
    near.observe($('.works'))
  } else initPrints()
  if (AUTOPLAY) initPrints()
  setHint()
  wake()
}

/* ---------------------------------------------------------------- input */

window.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return
  pointer.x = (e.clientX / innerWidth) * 2 - 1
  pointer.y = (e.clientY / innerHeight) * 2 - 1
}, { passive: true })
document.addEventListener('pointerleave', () => { pointer.x = 0; pointer.y = 0 })

works.forEach((w, i) => {
  const on = () => setLit(i, 1)
  const off = () => setLit(i, 0)
  if (fine) { w.addEventListener('pointerenter', on); w.addEventListener('pointerleave', off) }
})
function setLit(i, v) {
  if (AUTOPLAY) return
  const p = printState[i]
  p.target = v
  if (reduced) { p.lit = v; p.dirty = true }
  wake()
}

let rt = 0
window.addEventListener('resize', () => {
  clearTimeout(rt)
  rt = setTimeout(() => { printState.forEach((p) => (p.dirty = true)); refit(); tour.measure() }, 120)
})
function refit() {
  if (heroGL) heroGL.resize(heroBand())
  heroDirty = true
  wake()
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake() })
reduceMQ.addEventListener('change', () => { reduced = reduceMQ.matches && !AUTOPLAY; setHint(); heroDirty = true; wake() })
window.addEventListener('sa:lang', () => { setHint(); form.refresh(); refit() })
if (document.fonts) document.fonts.ready.then(refit)

/* ---------------------------------------------------------------- autoplay tour (8 s loop) */

const tour = {
  t0: -1,
  workY: 0,
  measure() {
    const p = prints[0]
    if (!p) return
    this.workY = Math.max(0, p.getBoundingClientRect().top + scrollY - barH() - 16)
  },
  frame(ts) {
    if (this.t0 < 0) { this.measure(); this.t0 = ts }
    const T = (ts - this.t0) % 8000
    // 0-3 s: the sun crosses the hero. 3-4.3 s: scroll to the work. 4.4-6.3 s: first print lit. 6.5-7.8 s: back up.
    let y = 0, hour = 8.7, yaw = BASE.yaw - 0.05
    if (T < 3000) {
      const e = easeInOut(T / 3000)
      hour = 8.7 + 3.6 * e
      yaw = BASE.yaw - 0.05 + 0.1 * e
    } else if (T < 6500) {
      hour = 12.3
      yaw = BASE.yaw + 0.05
      y = this.workY * easeInOut(clamp((T - 3000) / 1300, 0, 1))
    } else {
      y = this.workY * (1 - easeInOut(clamp((T - 6500) / 1300, 0, 1)))
    }
    const lit = T < 4400 ? 0 : T < 6300 ? easeOut(clamp((T - 4400) / 1000, 0, 1)) : 1 - easeInOut(clamp((T - 6300) / 600, 0, 1))
    st.hour = hour
    st.yaw = yaw
    st.pitch = BASE.pitch
    window.scrollTo(0, Math.round(y))
    works[0].classList.toggle('is-lit', T >= 4400 && T < 6600)
    const p = printState[0]
    if (Math.abs(p.lit - lit) > 0.0005) { p.lit = lit; p.dirty = true }
  },
}

/* ---------------------------------------------------------------- loop */

let raf = 0
let last = 0
function wake() {
  if (!raf && !document.hidden) raf = requestAnimationFrame(tick)
}

function tick(ts) {
  raf = 0
  const dt = last ? Math.min(0.05, (ts - last) / 1000) : 1 / 60
  last = ts
  let more = false

  if (AUTOPLAY) {
    // The tour starts once the 3D is up (or known to be unavailable), so the clip always opens on the same frame.
    if (glDone && (!heroGL || printsGL || printsFailed)) { tour.frame(ts); heroDirty = true }
    more = true
  } else if (!reduced) {
    const p = clamp(scrollY / Math.max(1, hero.offsetHeight), 0, 1)
    const drift = 0.5 - 0.5 * Math.cos((ts / 46000) * Math.PI * 2)
    goal.hour = 7.9 + 1.4 * drift + pointer.x * 0.8 + p * 4.4
    goal.yaw = BASE.yaw + pointer.x * 0.07 + p * 0.2
    goal.pitch = BASE.pitch - pointer.y * 0.035 + p * 0.08
    const k = 1 - Math.exp(-dt * 3)
    st.hour += (goal.hour - st.hour) * k
    st.yaw += (goal.yaw - st.yaw) * k
    st.pitch += (goal.pitch - st.pitch) * k
    if (heroVisible) heroDirty = true
  }

  if (heroGL && heroDirty && heroVisible) {
    heroGL.render(st)
    updateReadout()
    heroDirty = false
    if (!hero.classList.contains('is-live')) hero.classList.add('is-live')
  }
  if (heroGL && !reduced && heroVisible && !AUTOPLAY) more = true

  if (printsGL) {
    printState.forEach((p, i) => {
      if (!AUTOPLAY && !reduced && Math.abs(p.target - p.lit) > 0.002) {
        p.lit += (p.target - p.lit) * (1 - Math.exp(-dt * 4.5))
        p.dirty = true
        more = true
      }
      if (p.dirty) {
        printsGL.items[i].lit = p.lit
        printsGL.draw(i)
        p.dirty = false
        prints[i].classList.add('is-live')
      }
    })
  }

  if (more) raf = requestAnimationFrame(tick)
  else last = 0
}

/* ---------------------------------------------------------------- form (sends nothing) */

const form = (() => {
  const el = $('.form')
  const status = $('.form-status', el)
  const fields = {
    name: { input: $('#f-name'), err: $('#e-name'), msg: { pt: 'Escreva seu nome.', en: 'Please write your name.' }, ok: (v) => v.trim().length > 0 },
    email: { input: $('#f-email'), err: $('#e-email'), msg: { pt: 'Confira o e-mail: ele precisa ser como nome@exemplo.com.', en: 'Check the e-mail: it should look like name@example.com.' }, ok: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) },
    message: { input: $('#f-msg'), err: $('#e-msg'), msg: { pt: 'Conte um pouco sobre o projeto.', en: 'Tell us a little about the project.' }, ok: (v) => v.trim().length > 0 },
  }
  const DONE = { pt: 'Tudo certo. Como este site é um exemplo, nada foi enviado.', en: 'All set. Since this site is an example, nothing was sent.' }
  let done = false

  function show(f, bad) {
    f.input.setAttribute('aria-invalid', bad ? 'true' : 'false')
    f.err.hidden = !bad
    f.err.textContent = bad ? SA.t(f.msg) : ''
  }
  for (const f of Object.values(fields)) {
    f.input.addEventListener('input', () => { if (f.input.getAttribute('aria-invalid') === 'true' && f.ok(f.input.value)) show(f, false) })
  }
  el.addEventListener('submit', (e) => {
    e.preventDefault()
    let first = null
    for (const f of Object.values(fields)) {
      const bad = !f.ok(f.input.value)
      show(f, bad)
      if (bad && !first) first = f.input
    }
    if (first) { done = false; status.textContent = ''; first.focus(); return }
    done = true
    status.textContent = SA.t(DONE)
  })
  return {
    refresh() {
      for (const f of Object.values(fields)) if (!f.err.hidden) f.err.textContent = SA.t(f.msg)
      if (done) status.textContent = SA.t(DONE)
    },
  }
})()

init3D().finally(() => {
  glDone = true
  if (AUTOPLAY) wake()
})
