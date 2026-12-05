// ?autoplay=1: an 8-second scripted loop for the recording (800x450). A new order is typed and saved,
// lands on the board, is dragged to the next stage, and a search filters the board.
// Time comes only from requestAnimationFrame timestamps, so headless virtual time drives it.
// It runs on an in-memory copy of the samples (memory store): the visitor's saved data is never touched.
const LOOP = 8000
const NEW_ID = 1053
const ease = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)
const lerp = (a, b, p) => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p]

export function start(api) {
  const { F, board } = api
  const $ = (s) => document.querySelector(s)
  const en = document.documentElement.getAttribute('data-lang') === 'en'
  const N = en
    ? { c: 'Renata P.', b: '26" city bike · green', s: 'Tube swap and brake adjustment', q: 'brake' }
    : { c: 'Renata P.', b: 'Urbana aro 26 · verde', s: 'Troca de câmara e ajuste de freio', q: 'freio' }

  const fillNew = () => {
    api.openForm()
    F.due.value = api.today()
  }
  if (api.reduced.matches) {
    // Still but complete: the new order is saved and already on the stand.
    fillNew()
    F.customer.value = N.c
    F.bike.value = N.b
    F.service.value = N.s
    F.urgent.checked = true
    api.submitForm()
    api.move(NEW_ID, 'stand')
    api.hideToast()
    return
  }

  const cur = document.createElement('div')
  cur.className = 'demo-cursor'
  cur.setAttribute('popover', 'manual')
  cur.setAttribute('aria-hidden', 'true')
  cur.innerHTML = '<svg viewBox="0 0 20 24"><path d="M2.5 2.2v16.6l4.4-4.1 2.9 6.6 3.1-1.4-2.9-6.4h6.1z" fill="#17191b" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>'
  document.body.append(cur)
  const raise = () => { try { if (cur.matches(':popover-open')) cur.hidePopover(); cur.showPopover() } catch (e) { /* no popover API: the cursor stays under dialogs */ } }
  raise()
  const veil = document.createElement('div')
  veil.className = 'demo-veil'
  document.body.append(veil)

  const at = (el, fx = 0.5, fy = 0.5) => { const r = el.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy] }
  const newCard = () => board.querySelector(`.cw[data-id="${NEW_ID}"] .card`)
  const rest = () => [innerWidth * 0.66, innerHeight * 0.82]

  // Cursor moves: [from ms, to ms, target]
  const paths = [
    [200, 820, () => at($('#newBtn'), 0.42, 0.55)],
    [1020, 1240, () => at(F.customer, 0.32, 0.6)],
    [1760, 1940, () => at(F.bike, 0.3, 0.6)],
    [2560, 2720, () => at(F.service, 0.3, 0.6)],
    [3420, 3600, () => at(F.urgent.closest('label'), 0.3, 0.55)],
    [3680, 3860, () => at($('#saveBtn'), 0.5, 0.55)],
    [4060, 4440, () => at(newCard(), 0.42, 0.42)],
    [5300, 5310, () => null], // stay where the card was dropped
    [5520, 5900, () => at($('#q'), 0.72, 0.78)],
  ]
  // Typing: [from ms, to ms, field, text, is search]
  const typing = [
    [1260, 1720, F.customer, N.c],
    [1960, 2520, F.bike, N.b],
    [2740, 3380, F.service, N.s],
    [6000, 6420, $('#q'), N.q, true],
  ]
  let ghost = null, gFrom = null, gTo = null, gOff = null, stand = null
  const clickFx = () => { cur.classList.remove('is-click'); void cur.offsetWidth; cur.classList.add('is-click') }
  const lift = () => {
    const c = newCard()
    if (!c) return
    const r = c.getBoundingClientRect()
    stand = board.querySelector('.col[data-drop="stand"]')
    const first = stand.querySelector('.cw')
    const tr = first ? first.getBoundingClientRect() : stand.querySelector('.col-h').getBoundingClientRect()
    gFrom = [r.left, r.top]
    gTo = first ? [tr.left, tr.top] : [tr.left, tr.bottom + 2]
    gOff = [pos[0] - r.left, pos[1] - r.top]
    ghost = c.cloneNode(true)
    ghost.classList.add('ghost')
    ghost.removeAttribute('data-k')
    ghost.setAttribute('aria-hidden', 'true')
    ghost.style.width = r.width + 'px'
    ghost.style.transform = `translate(${gFrom[0]}px,${gFrom[1]}px)`
    document.body.append(ghost)
    c.parentElement.classList.add('is-lifted')
  }
  const drop = () => {
    if (!ghost) return
    api.setFlip(NEW_ID, ghost.getBoundingClientRect())
    ghost.remove()
    ghost = null
    stand?.classList.remove('is-over')
    api.move(NEW_ID, 'stand')
  }
  const steps = [
    [0, () => { ghost?.remove(); ghost = null; api.reset(); pos = rest(); done.clear(); cache.length = 0; window.scrollTo(0, 0) }],
    [850, () => { clickFx(); $('#newBtn').classList.add('is-pressed') }],
    [990, () => { $('#newBtn').classList.remove('is-pressed'); fillNew(); raise() }],
    [1250, () => F.customer.focus()],
    [1950, () => F.bike.focus()],
    [2730, () => F.service.focus()],
    [3620, () => { clickFx(); F.urgent.checked = true }],
    [3880, () => { clickFx(); $('#saveBtn').classList.add('is-pressed') }],
    [3990, () => { $('#saveBtn').classList.remove('is-pressed'); api.submitForm(); raise() }],
    [4480, () => { clickFx(); lift() }],
    [4900, () => { stand?.classList.add('is-over'); api.hideToast() }],
    [5300, drop],
    [5920, () => { clickFx(); $('#q').focus() }],
  ]

  let t0 = null, last = -1, idx = 0, pos = rest()
  const done = new Set(), cache = []
  function frame(ts) {
    if (t0 === null) t0 = ts
    const t = (ts - t0) % LOOP
    if (t < last) idx = 0
    last = t
    while (idx < steps.length && steps[idx][0] <= t) steps[idx++][1]()

    typing.forEach(([a, b, el, text, search], i) => {
      if (t < a || done.has(i)) return
      const p = Math.min(1, (t - a) / (b - a)), v = text.slice(0, Math.round(p * text.length))
      if (el.value !== v) {
        el.value = v
        if (search) api.setQuery(v)
      }
      if (p >= 1) done.add(i)
    })

    if (ghost && t >= 4480) {
      const p = ease((t - 4560) / 680)
      const g = lerp(gFrom, gTo, p), tilt = Math.min(1, (t - 4480) / 140) * 1.6 * (1 - Math.max(0, (t - 5150) / 150))
      ghost.style.transform = `translate(${g[0]}px,${g[1]}px) rotate(${tilt}deg)`
      pos = [g[0] + gOff[0], g[1] + gOff[1]]
    } else {
      for (let i = paths.length - 1; i >= 0; i--) {
        const [a, b, target] = paths[i]
        if (t < a) continue
        if (!cache[i]) { const to = target(); cache[i] = { from: pos, to: to || pos } }
        pos = lerp(cache[i].from, cache[i].to, ease((t - a) / (b - a)))
        break
      }
    }
    cur.style.transform = `translate(${pos[0] - 3}px,${pos[1] - 2}px)`
    const v = t > 7600 ? Math.min(1, (t - 7600) / 380) : t < 260 ? 1 - t / 260 : 0
    veil.style.opacity = String(v)
    cur.style.opacity = String(1 - v)
  }
  // &at=<ms> freezes the loop at that moment (for checking single frames).
  const freeze = Number(new URLSearchParams(location.search).get('at'))
  if (freeze > 0) {
    for (let ts = 0; ts <= Math.min(freeze, LOOP - 1); ts += 16) frame(ts)
    return
  }
  const loop = (ts) => { frame(ts); requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
}
