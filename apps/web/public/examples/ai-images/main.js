// Velatura: a made-up AI image studio around four real AI images (Canva's generate-image tool, 4 Dec 2026).
// Nothing is generated on this page. "Replay" redraws the recorded result on a canvas, from noise and blur to sharp.
// ?autoplay=1 plays an 8-second loop for the recording; its time comes only from requestAnimationFrame timestamps.

const SA = window.SAExample
const T = (o) => (SA ? SA.t(o) : o.pt)
const $ = (id) => document.getElementById(id)
const root = document.documentElement
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const studio = document.getElementById('studio')
// one column (phones, portrait tablets): the stage is not beside the history, so a tap on a result opens the viewer
const single = () => getComputedStyle(studio).gridTemplateColumns.trim().split(/\s+/).length < 2
const DEMO = new URLSearchParams(location.search).get('autoplay') === '1'
const REVEAL_MS = 2500
const GENTLE_MS = 1200

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const smooth = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x) }
const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const easeOut = (x) => 1 - Math.pow(1 - x, 3)
const lerp = (a, b, k) => a + (b - a) * k

const SHOTS = [
  {
    id: 'vase', w: 1600, h: 1206, ratio: '4:3', native: '2336 × 1760',
    name: { pt: 'Vaso de terracota', en: 'Terracotta vase' },
    alt: { pt: 'Vaso de terracota com capim-dos-pampas seco sobre uma toalha de linho branca; a luz da janela desenha sombras na parede bege.', en: 'A terracotta vase with dried pampas grass on a white linen tablecloth; window light draws soft shadows on a beige wall.' },
    prompt: 'Editorial still life photograph of a handmade terracotta vase with dried pampas grass on a linen tablecloth, soft morning window light, warm neutral tones, shallow depth of field, no text, no logos, no people',
    tr: 'Fotografia editorial de natureza-morta de um vaso de terracota feito à mão com capim-dos-pampas seco sobre uma toalha de linho, luz suave de janela pela manhã, tons neutros quentes, pouca profundidade de campo, sem texto, sem logotipos, sem pessoas',
  },
  {
    id: 'vase-wide', w: 1600, h: 904, ratio: '16:9', native: '2720 × 1536',
    name: { pt: 'Vaso de terracota, panorâmica', en: 'Terracotta vase, wide' },
    alt: { pt: 'Em formato panorâmico, um vaso de terracota com capim-dos-pampas seco sobre linho amassado; sombras longas cruzam a parede de reboco.', en: 'A wide frame: a terracotta vase with dried pampas grass on rumpled linen; long shadows cross a plaster wall.' },
    prompt: 'Editorial still life photograph of a handmade terracotta vase with dried pampas grass on a linen tablecloth, soft morning window light casting long shadows on a warm plaster wall, warm neutral tones, shallow depth of field, no text, no logos, no people',
    tr: 'Fotografia editorial de natureza-morta de um vaso de terracota feito à mão com capim-dos-pampas seco sobre uma toalha de linho, luz suave de janela pela manhã projetando sombras longas numa parede de reboco quente, tons neutros quentes, pouca profundidade de campo, sem texto, sem logotipos, sem pessoas',
  },
  {
    id: 'cup', w: 1600, h: 1600, ratio: '1:1', native: '2048 × 2048',
    name: { pt: 'Xícara de cerâmica', en: 'Ceramic cup' },
    alt: { pt: 'Xícara de cerâmica preta e fosca, sem alça, com um fio de vapor subindo, sobre ardósia escura iluminada de lado.', en: 'A matte black ceramic cup without a handle, a thin wisp of steam rising, on dark slate lit from the side.' },
    prompt: 'Close-up product photograph of a matte black hand-thrown ceramic cup with a thin wisp of steam, on a dark slate surface, moody side light, deep shadows, subtle copper reflections, 85mm lens, no text, no logos, no people',
    tr: 'Fotografia de produto em close de uma xícara de cerâmica preta fosca, feita à mão no torno, com um fio fino de vapor, sobre uma superfície de ardósia escura, luz lateral dramática, sombras profundas, reflexos sutis de cobre, lente de 85 mm, sem texto, sem logotipos, sem pessoas',
  },
  {
    id: 'valley', w: 1600, h: 904, ratio: '16:9', native: '2720 × 1536',
    name: { pt: 'Vale na hora azul', en: 'Valley at blue hour' },
    alt: { pt: 'Vale de pinheiros com névoa na hora azul: cumes em camadas somem na neblina e, ao longe, a janela de uma cabana brilha quente.', en: 'A misty pine valley at blue hour: layered ridges fade into fog, and far away a cabin window glows warm.' },
    prompt: 'Wide landscape photograph of a misty pine valley at blue hour, layered mountain ridges fading into fog, a single warm-lit cabin window far away, cinematic and calm, no text, no people',
    tr: 'Fotografia de paisagem ampla de um vale de pinheiros com névoa na hora azul, camadas de cumes de montanha sumindo na neblina, uma única janela de cabana acesa, quente, ao longe, cinematográfica e calma, sem texto, sem pessoas',
  },
]

const STR = {
  ready: { pt: 'Pronta', en: 'Ready' },
  idle: { pt: 'Pronto para reproduzir', en: 'Ready to replay' },
  busy: { pt: 'Reproduzindo a geração', en: 'Replaying the generation' },
  loading: { pt: 'Carregando', en: 'Loading' },
  copied: { pt: 'Prompt copiado', en: 'Prompt copied' },
}

const stage = document.querySelector('.stage')
const frame = $('frame')
const img = $('frame-img')
const canvas = $('frame-canvas')
const progress = $('progress')
const statusEl = $('status')
const statusText = $('status-text')
const statusPct = $('status-pct')
const shotBtns = [...document.querySelectorAll('.shot')]
const viewer = $('viewer')
const vMedia = $('v-media')
const vFrame = $('v-frame')
const vImg = $('v-img')

/* ---------- images ---------- */
const cache = new Map()
function full(id) {
  if (!cache.has(id)) {
    const im = new Image()
    im.decoding = 'async'
    im.src = `img/${id}-1600.webp`
    cache.set(id, im.decode().then(() => im, () => { cache.delete(id); throw new Error('image') }))
  }
  return cache.get(id)
}

/* ---------- selection and texts ---------- */
let cur = 0
let state = 'ready'

function select(i) {
  cur = i
  const s = SHOTS[i]
  const src = `img/${s.id}-1600.webp`
  frame.style.setProperty('--ar', (s.w / s.h).toFixed(4))
  frame.style.backgroundImage = `url(img/${s.id}-32.webp)`
  if (!img.src.endsWith(src)) {
    img.classList.add('is-loading')
    img.width = s.w
    img.height = s.h
    img.src = src
    img.decode().catch(() => {}).then(() => { if (img.src.endsWith(src)) img.classList.remove('is-loading') })
  }
  $('download').href = src
  $('download').download = `${s.id}-1600.webp`
  $('prompt-text').textContent = s.prompt
  $('spec-ratio').textContent = s.ratio
  $('spec-native').textContent = s.native
  $('spec-glyph').style.setProperty('--gar', `${s.w} / ${s.h}`)
  shotBtns.forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')))
  texts()
}

function texts() {
  const s = SHOTS[cur]
  $('stage-title').textContent = T(s.name)
  img.alt = T(s.alt)
  $('prompt-tr').textContent = s.tr
  setStatus(state, statusPct.textContent ? parseInt(statusPct.textContent, 10) : null)
  if (viewer.open) fillViewer()
}

function setStatus(st, pct) {
  state = st
  statusEl.classList.toggle('is-busy', st === 'busy' || st === 'loading')
  statusEl.classList.toggle('is-idle', st === 'idle')
  const txt = T(STR[st])
  if (statusText.textContent !== txt) statusText.textContent = txt
  const p = pct == null ? '' : `${pct}%`
  if (statusPct.textContent !== p) statusPct.textContent = p
}

/* ---------- the reveal: noise and blur resolving into the real image ---------- */
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
let noiseTile = null
function noise() {
  if (noiseTile) return noiseTile
  const n = 128
  const c = document.createElement('canvas')
  c.width = c.height = n
  const x = c.getContext('2d')
  const d = x.createImageData(n, n)
  const r = rng(20261204)
  for (let i = 0; i < d.data.length; i += 4) {
    const l = 10 + r() * 132
    d.data[i] = l + (r() - 0.5) * 64
    d.data[i + 1] = l + (r() - 0.5) * 64
    d.data[i + 2] = l + (r() - 0.5) * 64 + 8
    d.data[i + 3] = 255
  }
  x.putImageData(d, 0, 0)
  return (noiseTile = c)
}

// Halves the image down to ~10 px; drawing the levels back up gives a smooth, cheap blur in every browser.
function pyramid(src, cw, ch) {
  const sizes = []
  let w = cw
  let h = ch
  for (;;) {
    sizes.push([w, h])
    if (w <= 12 || h <= 8) break
    w = Math.max(1, Math.round(w / 2))
    h = Math.max(1, Math.round(h / 2))
  }
  let prev = src
  return sizes.map(([lw, lh]) => {
    const c = document.createElement('canvas')
    c.width = lw
    c.height = lh
    const x = c.getContext('2d')
    x.imageSmoothingQuality = 'high'
    x.drawImage(prev, 0, 0, lw, lh)
    prev = c
    return c
  }).reverse()
}

function makeRenderer(cv) {
  const ctx = cv.getContext('2d')
  let levels = []
  let cw = 1
  let ch = 1
  let dpr = 1
  let pat = null
  return {
    setup(src, cssW, cssH) {
      dpr = Math.min(2, window.devicePixelRatio || 1)
      cw = Math.max(1, Math.round(cssW * dpr))
      ch = Math.max(1, Math.round(cssH * dpr))
      cv.width = cw
      cv.height = ch
      levels = pyramid(src, cw, ch)
      pat = ctx.createPattern(noise(), 'repeat')
    },
    draw(p, k, gentle) {
      if (!levels.length) return
      const n = levels.length
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      const q = gentle ? easeOut(p) : easeIO(clamp((p - 0.04) / 0.9))
      const lv = q * (n - 1)
      const i = Math.min(n - 1, Math.floor(lv))
      const f = lv - i
      ctx.drawImage(levels[i], 0, 0, cw, ch)
      if (f > 0.002 && i + 1 < n) {
        ctx.globalAlpha = f
        ctx.drawImage(levels[i + 1], 0, 0, cw, ch)
      }
      if (gentle || !pat) { ctx.globalAlpha = 1; return }
      // coarse coloured noise that covers the start, then a fine grain that fades with the last details
      const cover = 1 - smooth(0, 0.46, p)
      if (cover > 0.001) {
        const s = dpr * (1 + 2.2 * (1 - p))
        pat.setTransform(new DOMMatrix([s, 0, 0, s, -((k * 53) % 128) * s, -((k * 97) % 128) * s]))
        ctx.globalAlpha = cover
        ctx.fillStyle = pat
        ctx.fillRect(0, 0, cw, ch)
      }
      const grain = 0.5 * (1 - smooth(0.32, 1, p))
      if (grain > 0.001) {
        pat.setTransform(new DOMMatrix([dpr, 0, 0, dpr, -((k * 71) % 128) * dpr, -((k * 29) % 128) * dpr]))
        ctx.globalCompositeOperation = 'overlay'
        ctx.globalAlpha = grain
        ctx.fillStyle = pat
        ctx.fillRect(0, 0, cw, ch)
      }
      ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = 1
    },
  }
}
const renderer = makeRenderer(canvas)

let token = 0
let raf = 0
let frameSeen = true

function stopReveal(keepIntro) {
  token++
  cancelAnimationFrame(raf)
  if (!keepIntro) root.classList.remove('intro')
  stage.classList.remove('is-revealing')
  if (state !== 'ready') setStatus('ready')
}

function replay(i = cur) {
  stopReveal(true)
  const my = token
  const s = SHOTS[i]
  const gentle = reduced.matches
  canvas.classList.remove('is-leaving')
  progress.style.transform = 'scaleX(0)'
  setStatus('loading')
  full(s.id).then((src) => {
    if (my !== token) return
    const r = frame.getBoundingClientRect()
    renderer.setup(src, r.width, r.height)
    renderer.draw(0, 0, gentle)
    stage.classList.add('is-revealing')
    setStatus('busy', 0)
    let t0 = null
    const step = (ts) => {
      if (my !== token) return
      if (t0 == null) t0 = ts
      const el = ts - t0
      const p = clamp(el / (gentle ? GENTLE_MS : REVEAL_MS))
      if (frameSeen || p >= 1) renderer.draw(p, Math.floor(el / 42), gentle)
      progress.style.transform = `scaleX(${p})`
      setStatus('busy', Math.round(p * 100))
      if (p < 1) raf = requestAnimationFrame(step)
      else finish(my, i)
    }
    raf = requestAnimationFrame(step)
  }, () => { if (my === token) stopReveal() })
}

function finish(my, i) {
  if (my !== token) return
  root.classList.remove('intro')
  canvas.classList.add('is-leaving')
  stage.classList.remove('is-revealing')
  setStatus('ready')
  const b = shotBtns[i]
  b.classList.remove('is-pulse')
  void b.offsetWidth
  b.classList.add('is-pulse')
}

/* ---------- copy ---------- */
let live = null
function say(text, inside) {
  if (!live) {
    live = document.createElement('p')
    live.className = 'sr-only'
    live.setAttribute('aria-live', 'polite')
  }
  ;(inside || document.body).appendChild(live)
  live.textContent = ''
  requestAnimationFrame(() => { live.textContent = text })
}
async function copyText(text, btn) {
  let ok = false
  try {
    await navigator.clipboard.writeText(text)
    ok = true
  } catch (e) {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    const host = btn.closest('dialog') || document.body
    host.appendChild(ta)
    ta.select()
    try { ok = document.execCommand('copy') } catch (e2) { ok = false }
    ta.remove()
    btn.focus()
  }
  if (!ok) return
  btn.classList.add('is-done')
  clearTimeout(btn._done)
  btn._done = setTimeout(() => btn.classList.remove('is-done'), 1600)
  say(T(STR.copied), btn.closest('dialog'))
}

/* ---------- viewer (lightbox) ---------- */
let vi = 0
let opener = null

function fillViewer() {
  const s = SHOTS[vi]
  const src = `img/${s.id}-1600.webp`
  vFrame.style.setProperty('--ar', (s.w / s.h).toFixed(4))
  vFrame.style.backgroundImage = `url(img/${s.id}-32.webp)`
  if (!vImg.src.endsWith(src)) {
    vImg.classList.add('is-loading')
    vImg.width = s.w
    vImg.height = s.h
    vImg.src = src
    vImg.decode().catch(() => {}).then(() => { if (vImg.src.endsWith(src)) vImg.classList.remove('is-loading') })
  }
  vImg.alt = T(s.alt)
  $('v-count').textContent = `${vi + 1} / ${SHOTS.length}`
  $('v-title').textContent = T(s.name)
  $('v-prompt').textContent = s.prompt
  $('v-tr').textContent = s.tr
  $('v-ratio').textContent = s.ratio
  $('v-native').textContent = s.native
  $('v-download').href = src
  $('v-download').download = `${s.id}-1600.webp`
  const n = SHOTS.length
  full(SHOTS[(vi + 1) % n].id).catch(() => {})
  full(SHOTS[(vi + n - 1) % n].id).catch(() => {})
}

function openViewer(i, from) {
  vi = i
  opener = from || document.activeElement
  fillViewer()
  vFrame.style.transform = ''
  vFrame.style.opacity = ''
  viewer.showModal()
}

function go(d) {
  vi = (vi + d + SHOTS.length) % SHOTS.length
  fillViewer()
}

// Swipe: the image follows the finger, then slides out; a short flick is enough.
function slide(dir) {
  if (reduced.matches) { go(dir); return }
  const w = Math.min(320, vMedia.clientWidth * 0.4)
  vFrame.style.transition = 'transform .16s cubic-bezier(.23,1,.32,1), opacity .16s ease'
  vFrame.style.transform = `translateX(${-dir * w}px)`
  vFrame.style.opacity = '0'
  setTimeout(() => {
    go(dir)
    vFrame.style.transition = 'none'
    vFrame.style.transform = `translateX(${dir * 56}px)`
    void vFrame.offsetWidth
    vFrame.style.transition = 'transform .3s cubic-bezier(.23,1,.32,1), opacity .3s cubic-bezier(.23,1,.32,1)'
    vFrame.style.transform = ''
    vFrame.style.opacity = ''
  }, 160)
}

let drag = null
let dragged = false
vMedia.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('.v-nav') || drag) return
  dragged = false
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false }
})
vMedia.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (!drag.on) {
    if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
    drag.on = true
    dragged = true
    try { vMedia.setPointerCapture(e.pointerId) } catch (err) { /* the pointer is already gone */ }
    vFrame.style.transition = 'none'
  }
  drag.dx = dx
  vFrame.style.transform = `translateX(${dx}px)`
  vFrame.style.opacity = String(1 - Math.min(0.4, Math.abs(dx) / 800))
})
function dragEnd(e) {
  if (!drag || e.pointerId !== drag.id) return
  const d = drag
  drag = null
  if (!d.on) return
  const v = Math.abs(d.dx) / Math.max(1, e.timeStamp - d.t)
  if (e.type !== 'pointercancel' && (Math.abs(d.dx) > 70 || v > 0.4)) slide(d.dx < 0 ? 1 : -1)
  else {
    vFrame.style.transition = 'transform .28s cubic-bezier(.23,1,.32,1), opacity .28s ease'
    vFrame.style.transform = ''
    vFrame.style.opacity = ''
  }
}
vMedia.addEventListener('pointerup', dragEnd)
vMedia.addEventListener('pointercancel', dragEnd)
vMedia.addEventListener('click', (e) => {
  if (dragged) { dragged = false; return }
  if (e.target === vMedia) viewer.close()
})
$('v-prev').addEventListener('click', () => go(-1))
$('v-next').addEventListener('click', () => go(1))
$('v-close').addEventListener('click', () => viewer.close())
$('v-copy').addEventListener('click', (e) => copyText(SHOTS[vi].prompt, e.currentTarget))
viewer.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
  else if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
})
viewer.addEventListener('close', () => {
  if (DEMO) return
  if (vi !== cur) { stopReveal(); select(vi) }
  const back = opener && opener.isConnected ? opener : $('expand')
  if (back && back.focus) back.focus({ preventScroll: true })
})

/* ---------- wiring ---------- */
function wire() {
  shotBtns.forEach((b, i) => {
    b.addEventListener('click', () => {
      if (i !== cur) { stopReveal(); select(i) }
      if (single()) openViewer(i, b)
    })
    const warm = () => full(SHOTS[i].id).catch(() => {})
    b.addEventListener('pointerenter', warm, { passive: true })
    b.addEventListener('focus', warm)
  })
  $('replay').addEventListener('click', () => {
    if (single()) {
      const r = frame.getBoundingClientRect()
      if (r.top < 48 || r.bottom > innerHeight) frame.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'auto' : 'smooth' })
    }
    replay(cur)
  })
  $('expand').addEventListener('click', (e) => openViewer(cur, e.currentTarget))
  $('frame-open').addEventListener('click', () => openViewer(cur, $('expand')))
  $('copy-prompt').addEventListener('click', (e) => copyText(SHOTS[cur].prompt, e.currentTarget))
  shotBtns.forEach((b) => b.addEventListener('animationend', () => b.classList.remove('is-pulse')))

  const io = new IntersectionObserver((es) => {
    frameSeen = es[es.length - 1].isIntersecting
    if (frameSeen && root.classList.contains('intro') && !introStarted) { introStarted = true; replay(cur) }
  }, { threshold: 0.3 })
  let introStarted = false
  io.observe(frame)
}

/* ---------- ?autoplay=1: the 8-second loop for the recording ---------- */
const LOOP = 8000
function demo() {
  const i = 3
  const s = SHOTS[i]
  const P = s.prompt
  select(i)
  shotBtns[i].removeAttribute('aria-current')
  const promptEl = $('prompt-text')
  const btn = $('replay')
  const empty = $('frame-empty')
  const bar = progress.parentElement
  const slot = shotBtns[i]
  const slotThumb = slot.querySelector('.shot-thumb')
  const slotImg = slotThumb.querySelector('img')
  slotImg.loading = 'eager'
  slotImg.style.opacity = '0'
  $('empty-ratio').textContent = `${s.ratio} · ${s.native}`
  promptEl.textContent = ''
  $('v-close').removeAttribute('autofocus')
  vi = i
  fillViewer()

  const ghost = document.createElement('img')
  ghost.className = 'demo-ghost'
  ghost.alt = ''
  ghost.src = `img/${s.id}-720.webp`
  const cursor = document.createElement('div')
  cursor.className = 'demo-cursor'
  cursor.innerHTML = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M2 1.5v18.6l4.7-4.5 3.1 7 3.2-1.4-3.1-6.9H16z" fill="#f4f1ea" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>'
  const ring = document.createElement('div')
  ring.className = 'demo-ring'
  document.body.append(ghost, ring, cursor)

  let g = null
  let src = null
  const measure = () => {
    // reserve the height of the whole prompt, so nothing below moves while it types
    const field = promptEl.parentElement
    const shown = promptEl.textContent
    field.style.minHeight = ''
    promptEl.textContent = P
    field.style.minHeight = `${field.getBoundingClientRect().height}px`
    promptEl.textContent = shown
    const rect = (el) => el.getBoundingClientRect()
    g = { fr: rect(frame), sr: rect(slotThumb), br: rect(btn), pr: rect(promptEl.parentElement) }
    ghost.style.width = `${g.sr.width}px`
    ghost.style.height = `${g.sr.height}px`
    if (src) { renderer.setup(src, g.fr.width, g.fr.height); lastP = -1 }
  }
  let lastN = -1
  let lastP = -1
  const set = (el, prop, v) => { if (el.style[prop] !== v) el.style[prop] = v }

  const render = (t) => {
    // 1. the prompt types in (0.15 s to 1.65 s)
    const n = Math.round(clamp((t - 150) / 1500) * P.length)
    if (n !== lastN) { promptEl.textContent = P.slice(0, n); lastN = n }
    promptEl.classList.toggle('is-typing', t < 2050)
    promptEl.classList.toggle('caret-off', t >= 1650 && Math.floor((t - 1650) / 260) % 2 === 1)
    set(promptEl, 'opacity', String(1 - smooth(7550, 7800, t)))
    // 2. replay is pressed (2.0 s)
    btn.classList.toggle('is-pressed', t >= 2000 && t < 2140)
    // 3. the image resolves (2.05 s to 4.55 s)
    const p = clamp((t - 2050) / REVEAL_MS)
    if (t >= 2050 && p !== lastP) { renderer.draw(p, Math.floor((t - 2050) / 42), false); lastP = p }
    set(canvas, 'opacity', String(t < 2050 ? 0 : 1 - smooth(7550, 7800, t)))
    set(empty, 'opacity', String(t < 2050 ? 1 : smooth(7650, 7950, t)))
    set(bar, 'opacity', String(t < 2050 ? 0 : 1 - smooth(4550, 4900, t)))
    set(progress, 'transform', `scaleX(${p})`)
    if (t < 2050 || t >= 7700) setStatus('idle')
    else if (t < 4550) setStatus('busy', Math.round(p * 100))
    else setStatus('ready')
    // 4. it lands in the history strip (4.55 s to 5.15 s)
    if (t >= 4550 && t < 5150) {
      const e = easeIO(clamp((t - 4550) / 600))
      const sc = lerp(g.fr.width, g.sr.width, e) / g.sr.width
      const x = lerp(g.fr.left, g.sr.left, e)
      const y = lerp(g.fr.top, g.sr.top, e) - Math.sin(Math.PI * e) * 18
      set(ghost, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${sc.toFixed(4)})`)
      set(ghost, 'opacity', '1')
    } else set(ghost, 'opacity', '0')
    set(slotImg, 'opacity', String(t >= 5150 ? 1 - smooth(7550, 7800, t) : 0))
    if (t >= 5150 && t < 7700) slot.setAttribute('aria-current', 'true')
    else slot.removeAttribute('aria-current')
    // 5. the pointer: to the button, then to the new result
    let cx = 0
    let cy = 0
    let co = 0
    if (t < 3500) {
      const e = easeIO(clamp((t - 1550) / 420))
      cx = lerp(g.pr.right - 46, g.br.left + g.br.width * 0.6, e)
      cy = lerp(g.pr.bottom - 22, g.br.top + g.br.height * 0.55, e)
      co = smooth(1450, 1600, t) * (1 - smooth(2250, 2450, t))
    } else {
      const e = easeIO(clamp((t - 5000) / 400))
      cx = lerp(g.fr.left + g.fr.width * 0.72, g.sr.left + g.sr.width * 0.55, e)
      cy = lerp(g.fr.top + g.fr.height * 0.7, g.sr.top + g.sr.height * 0.55, e)
      co = smooth(4950, 5080, t) * (1 - smooth(5600, 5750, t))
    }
    const press = (t >= 2000 && t < 2110) || (t >= 5450 && t < 5560) ? 0.88 : 1
    set(cursor, 'transform', `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) scale(${press})`)
    set(cursor, 'opacity', co.toFixed(3))
    const click = t < 3500 ? 2000 : 5450
    const k = clamp((t - click) / 380)
    set(ring, 'opacity', String(t >= click && k < 1 ? (0.75 * (1 - k)).toFixed(3) : 0))
    set(ring, 'transform', `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px) scale(${(0.35 + 0.85 * easeOut(k)).toFixed(3)})`)
    // 6. the viewer shows it larger (5.5 s to 7.5 s)
    const vo = smooth(5500, 5750, t) * (1 - smooth(7300, 7500, t))
    if (vo > 0) {
      if (!viewer.open) {
        viewer.show()
        if (viewer.contains(document.activeElement)) document.activeElement.blur()
      }
      set(viewer, 'opacity', vo.toFixed(3))
      set(viewer, 'transform', `scale(${(0.985 + 0.015 * vo).toFixed(4)})`)
    } else if (viewer.open) viewer.close()
  }

  const start = () => {
    measure()
    addEventListener('resize', measure)
    if (reduced.matches) {
      renderer.draw(1, 0, true)
      promptEl.textContent = P
      promptEl.classList.remove('is-typing', 'caret-off')
      set(canvas, 'opacity', '1')
      set(empty, 'opacity', '0')
      slotImg.style.opacity = '1'
      slot.setAttribute('aria-current', 'true')
      setStatus('ready')
      return
    }
    let t0 = null
    const loop = (ts) => {
      if (t0 == null) t0 = ts
      render((ts - t0) % LOOP)
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  }
  const ready = (el) => (el.decode ? el.decode().catch(() => {}) : Promise.resolve())
  measure()
  render(0)
  Promise.all([full(s.id), ready(ghost), ready(slotImg), ready(vImg)]).then(([im]) => {
    src = im
    start()
  }, start)
}

/* ---------- boot ---------- */
if (DEMO) demo()
else {
  select(0)
  wire()
}
addEventListener('sa:lang', texts)
