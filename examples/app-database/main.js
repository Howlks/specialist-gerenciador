// Cubo & Raio work orders: create, edit, delete, search and move orders between stages.
// The data lives in IndexedDB inside this browser (db.js). ?autoplay=1 plays a scripted demo on an in-memory copy (demo.js).
import { openStore, memoryStore } from './db.js'
import { BOARD, ALL, TYPES, STR, sample } from './data.js'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const SA = () => window.SAExample || { lang: 'pt', t: (o) => o.pt }
const T = (o) => SA().t(o)
const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '') : s)
const tr = (k, v) => fill(T(STR[k]), v)
const pl = (k, n, v) => fill(T(STR[n === 1 ? k : k + 'N'] || STR[k]), { n, ...v })
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const DEMO = new URLSearchParams(location.search).get('autoplay') === '1'
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const phone = matchMedia('(max-width: 759px)')

// Dates are local YYYY-MM-DD strings; the demo runs on a fixed day so every loop looks the same.
const pad = (n) => String(n).padStart(2, '0')
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dateOf = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
const days = (a, b) => Math.round((dateOf(a) - dateOf(b)) / 864e5)
const addDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return isoOf(d) }
const clock = () => (DEMO ? new Date(2026, 11, 4, 10, 30) : new Date())
const today = () => isoOf(clock())
const stamp = () => { const d = clock(); return `${isoOf(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const loc = () => (SA().lang === 'en' ? 'en-US' : 'pt-BR')
const part = (s, o) => new Intl.DateTimeFormat(loc(), o).format(dateOf(s)).replace(/\.$/, '')
const fmtDay = (s) => { const d = dateOf(s).getDate(), m = part(s, { month: 'short' }); return SA().lang === 'en' ? `${m} ${d}` : `${d} ${m}` }
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

const svg = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const I = {
  clock: svg('<circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 5.2v3l1.9 1.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>'),
  arrow: svg('<path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'),
  check: svg('<path d="m3.5 8.4 2.9 2.9 6.1-6.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
  plus: svg('<path d="M8 3.5v9M3.5 8h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  x: svg('<path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
  edit: svg('<path d="M10.6 2.9 13.1 5.4 6 12.5l-3.2.7.7-3.2z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'),
  trash: svg('<path d="M3 4.5h10M6.2 4.5V3h3.6v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/>'),
  sort: svg('<path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'),
}

const app = $('#app'), board = $('#board'), list = $('#list'), ptabs = $('#ptabs'), drawer = $('#drawer')
const dlg = $('#formDlg'), form = $('#orderForm'), partRows = $('#partRows'), toastEl = $('#toast')
const F = { customer: $('#fCustomer'), type: $('#fType'), bike: $('#fBike'), service: $('#fService'), due: $('#fDue'), status: $('#fStatus'), urgent: $('#fUrgent'), tasks: $('#fTasks'), notes: $('#fNotes') }

const state = { orders: [], seq: 1053, pristine: true, view: 'board', q: '', words: [], re: null, filter: 'open', sort: ['due', 1], sel: null, col: 'queue', fresh: 0 }
let store = memoryStore()
let undoSnap = null
const orderOf = (id) => state.orders.find((o) => o.id === id)
const nextOf = (s) => ALL[ALL.indexOf(s) + 1]
const prevOf = (s) => ALL[ALL.indexOf(s) - 1]

/* ---------- persistence ---------- */
const fail = () => toast(tr('tSaveErr'))
function dirty() {
  if (!state.pristine) return
  state.pristine = false
  store.setMeta('pristine', false).catch(fail)
}
function save(o) { dirty(); store.put(o).catch(fail) }

/* ---------- search: accents and case are ignored, every word must match ---------- */
const fold = (c) => { const f = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); return f.length === c.length ? f : c }
const norm = (s) => Array.from(String(s ?? ''), fold).join('')
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function setQuery(q) {
  state.q = q
  state.words = norm(q.trim()).split(/\s+/).filter(Boolean)
  state.re = state.words.length ? new RegExp(state.words.map(reEsc).join('|'), 'g') : null
  render()
}
function matches(o) {
  if (!state.words.length) return true
  const h = norm([o.id, o.customer, o.bike, o.service, o.notes, T(STR[o.type]), ...o.tasks.map((x) => x.text), ...o.parts.map((p) => p.name)].join(' '))
  return state.words.every((w) => h.includes(w))
}
function hl(text) {
  text = String(text ?? '')
  const re = state.re
  if (!re) return esc(text)
  const n = norm(text)
  let out = '', i = 0, m
  re.lastIndex = 0
  while ((m = re.exec(n)) && m[0]) {
    out += esc(text.slice(i, m.index)) + '<mark>' + esc(text.slice(m.index, m.index + m[0].length)) + '</mark>'
    i = m.index + m[0].length
  }
  return out + esc(text.slice(i))
}

/* ---------- derived facts ---------- */
const byBoard = (a, b) => b.urgent - a.urgent || a.due.localeCompare(b.due) || b.id - a.id
function byList(a, b) {
  const [k, dir] = state.sort
  const v = (o) => (k === 'status' ? ALL.indexOf(o.status) : k === 'id' || k === 'due' ? o[k] : norm(o[k]))
  const x = v(a), y = v(b)
  return (x < y ? -1 : x > y ? 1 : a.id - b.id) * dir
}
function dueInfo(o) {
  if (o.status === 'ready' || o.status === 'done') return { c: '', s: tr('dueOn', { d: fmtDay(o.due) }) }
  const d = days(o.due, today())
  if (d < 0) return { c: 'late', s: tr('dLate', { n: -d }) }
  if (d === 0) return { c: 'today', s: tr('dToday') }
  if (d === 1) return { c: '', s: tr('dTomorrow') }
  return { c: '', s: d < 7 ? `${cap(part(o.due, { weekday: 'short' }))} ${dateOf(o.due).getDate()}` : fmtDay(o.due) }
}
function counts() {
  const t = today(), c = { open: 0, late: 0, today: 0, tomorrow: 0, ready: 0, by: {} }
  ALL.forEach((s) => (c.by[s] = 0))
  for (const o of state.orders) {
    c.by[o.status]++
    if (o.status === 'done') continue
    c.open++
    if (o.status === 'ready') { c.ready++; continue }
    const d = days(o.due, t)
    if (d < 0) c.late++
    else if (d === 0) c.today++
    else if (d === 1) c.tomorrow++
  }
  return c
}
const listRows = () => state.orders.filter((o) => (state.filter === 'all' || (state.filter === 'open' ? o.status !== 'done' : o.status === state.filter)) && matches(o))

/* ---------- rendering ---------- */
const flipFrom = new Map()
function render() {
  const before = reduced.matches ? null : new Map($$('.cw', board).map((li) => [li.dataset.id, li.getBoundingClientRect()]))
  const k = document.activeElement?.dataset?.k
  const empty = !state.orders.length
  $('#emptyAll').hidden = !empty
  board.hidden = ptabs.hidden = empty || state.view !== 'board'
  list.hidden = empty || state.view !== 'list'
  renderChrome()
  renderOverview()
  if (!board.hidden) renderBoard()
  if (!list.hidden) renderList()
  renderDetail()
  if (k) focusK(k)
  if (before) flip(before)
}
function focusK(k) {
  const el = k && $(`[data-k="${k}"]`)
  if (el && el !== document.activeElement) el.focus({ preventScroll: !!drag })
  return !!el
}
function flip(before) {
  $$('.cw', board).forEach((li) => {
    const a = flipFrom.get(li.dataset.id) || before.get(li.dataset.id)
    if (!a || !a.width) return
    const b = li.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top
    if (!b.width || (Math.abs(dx) < 1 && Math.abs(dy) < 1)) return
    li.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' })
  })
  flipFrom.clear()
}

function renderChrome() {
  $$('.seg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === state.view))
  $('#topSub').textContent = cap(new Intl.DateTimeFormat(loc(), { weekday: 'long', day: 'numeric', month: 'long' }).format(dateOf(today())))
  const c = counts()
  $('#chips').innerHTML = [
    `<span class="chip-s">${pl('open', c.open)}</span>`,
    c.late ? `<span class="chip-s is-late">${pl('late', c.late)}</span>` : '',
    c.today ? `<span class="chip-s is-today">${pl('dueToday', c.today)}</span>` : '',
    c.ready ? `<span class="chip-s">${pl('readyC', c.ready)}</span>` : '',
  ].join('')
  $('#sortNote').textContent = state.view === 'board' ? tr('sortNote') : ''
  const rl = $('#resultLine')
  if (state.words.length) {
    const n = state.view === 'board' ? state.orders.filter((o) => o.status !== 'done' && matches(o)).length : listRows().length
    rl.innerHTML = `<span>${esc(pl('results', n, { q: state.q.trim() }))}</span><button type="button" class="link" data-clear data-k="clr">${esc(tr('clear'))}</button>`
  } else rl.textContent = ''
  $('#storeText').textContent = tr(store.kind === 'idb' ? 'storeIdb' : store.kind === 'demo' ? 'storeDemo' : 'storeMem')
}

function renderOverview() {
  const c = counts(), t = today(), max = Math.max(1, ...ALL.map((s) => c.by[s]))
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(t, i), n = state.orders.filter((o) => o.due === d && o.status !== 'done' && o.status !== 'ready').length
    return `<li class="day${i ? '' : ' is-today'}${n ? '' : ' is-zero'}"><span class="wd" aria-hidden="true">${esc(part(d, { weekday: 'short' }).slice(0, 3))}</span><span class="dn" aria-hidden="true">${dateOf(d).getDate()}</span><span class="dc" aria-hidden="true">${n || '·'}</span><span class="sr-only">${esc(pl('weekItem', n, { d: fmtDay(d) }))}</span></li>`
  }).join('')
  $('#ovBody').innerHTML = `<p class="ov-big"><span class="ov-num">${c.open}</span><span class="ov-lbl">${tr('ovOpen')}</span></p>
<div class="ov-group"><h3 class="eyebrow">${tr('ovStages')}</h3><ul class="ov-stages">${ALL.map((s) => `<li class="s-${s}"><span class="dot"></span><span class="ov-name">${esc(T(STR[s]))}</span><span class="ov-bar" aria-hidden="true"><i style="width:${Math.round((c.by[s] / max) * 100)}%"></i></span><span class="ov-n">${c.by[s]}</span></li>`).join('')}</ul></div>
<div class="ov-group"><h3 class="eyebrow">${tr('ovDue')}</h3><ul class="ov-due"><li class="${c.late ? 'is-late' : ''}"><span>${tr('ovLate')}</span><b>${c.late}</b></li><li class="${c.today ? 'is-today' : ''}"><span>${tr('ovToday')}</span><b>${c.today}</b></li><li><span>${tr('ovTomorrow')}</span><b>${c.tomorrow}</b></li><li><span>${tr('ovReady')}</span><b>${c.ready}</b></li></ul></div>
<div class="ov-group"><h3 class="eyebrow">${tr('ovWeek')}</h3><ol class="week">${week}</ol></div>`
}

function cardHTML(o, fresh) {
  const di = dueInfo(o), n = o.tasks.length, done = o.tasks.filter((x) => x.done).length, nx = nextOf(o.status)
  const pips = n && n <= 8 ? `<span class="pips" aria-hidden="true">${'<i class="on"></i>'.repeat(done)}${'<i></i>'.repeat(n - done)}</span>` : ''
  return `<li class="cw${fresh === o.id ? ' is-fresh' : ''}" data-id="${o.id}">
<button type="button" class="card${o.urgent ? ' is-urgent' : ''}${state.sel === o.id ? ' is-sel' : ''}" data-id="${o.id}" data-k="c${o.id}" aria-describedby="cardHint">
<span class="card-top"><span class="tag">${o.id}</span>${o.urgent ? `<span class="flag">${esc(tr('urgent'))}</span>` : ''}</span>
<span class="card-title">${hl(o.service)}</span>
<span class="card-sub">${hl(o.customer)} · ${hl(o.bike)}</span>
<span class="card-foot"><span class="due ${di.c}">${I.clock}${esc(di.s)}</span>${n ? `<span class="prog">${pips}<span>${done}/${n}</span><span class="sr-only"> ${esc(tr('tasksDone'))}</span></span>` : ''}</span>
</button>${nx ? `<button type="button" class="card-act" data-next="${o.id}" data-k="n${o.id}" aria-label="${esc(tr('moveTo', { id: o.id, s: T(STR[nx]) }))}" title="${esc(T(STR[nx]))}">${nx === 'done' ? I.check : I.arrow}</button>` : ''}
</li>`
}

function renderBoard() {
  const fresh = state.fresh
  state.fresh = 0
  const vis = state.orders.filter((o) => o.status !== 'done' && matches(o)).sort(byBoard)
  const by = Object.fromEntries(BOARD.map((s) => [s, vis.filter((o) => o.status === s)]))
  ptabs.innerHTML = BOARD.map((s) => `<button type="button" class="ptab s-${s}" data-col="${s}" data-drop="${s}" data-k="p${s}" aria-pressed="${state.col === s}"><span class="ptab-l"><span class="dot"></span>${esc(T(STR[s + '_s']))}</span><span class="ptab-n">${by[s].length}</span></button>`).join('')
  board.innerHTML = BOARD.map((s) => `<section class="col s-${s}${state.col === s ? '' : ' is-off'}" data-drop="${s}" aria-labelledby="h-${s}">
<header class="col-h"><span class="dot"></span><h2 id="h-${s}">${esc(T(STR[s]))}</h2><span class="col-n">${by[s].length}</span><button type="button" class="icon-btn col-add" data-add="${s}" data-k="a${s}" aria-label="${esc(tr('addIn', { s: T(STR[s]) }))}" title="${esc(tr('addIn', { s: T(STR[s]) }))}">${I.plus}</button></header>
${by[s].length ? `<ol class="col-list">${by[s].map((o) => cardHTML(o, fresh)).join('')}</ol>` : `<p class="col-empty">${esc(tr(state.words.length ? 'noMatchCol' : 'emptyCol'))}</p>`}
</section>`).join('')
}

function renderList() {
  const c = counts(), all = state.orders.length
  const num = (f) => (f === 'all' ? all : f === 'open' ? c.open : c.by[f])
  const rows = listRows().sort(byList)
  const [sk, sd] = state.sort
  const cols = [['id', 'cId', 1], ['service', 'cService', 1], ['customer', 'cCustomer', 1], ['type', 'cBike', 0], ['status', 'cStatus', 1], ['due', 'cDue', 1], ['tasks', 'cTasks', 0]]
  const th = ([key, label, sortable]) => `<th scope="col" class="c-${key}"${sortable ? ` aria-sort="${sk === key ? (sd > 0 ? 'ascending' : 'descending') : 'none'}"` : ''}>${sortable ? `<button type="button" class="th-btn${sk === key ? ' is-on' : ''}" data-sort="${key}" data-k="s${key}">${esc(tr(label))}${I.sort}</button>` : esc(tr(label))}</th>`
  const row = (o) => {
    const di = dueInfo(o), done = o.tasks.filter((x) => x.done).length
    return `<tr data-id="${o.id}" class="${state.sel === o.id ? 'is-sel' : ''}">
<td class="c-id"><span class="tag">${o.id}</span></td>
<td class="c-service"><button type="button" class="row-open" data-open="${o.id}" data-k="r${o.id}">${hl(o.service)}</button><span class="row-sub">${hl(o.customer)} · ${hl(o.bike)}</span><span class="row-meta"><span class="tag">${o.id}</span><span class="due ${di.c}">${esc(di.s)}</span></span></td>
<td class="c-customer">${hl(o.customer)}</td>
<td class="c-type">${esc(T(STR[o.type]))}</td>
<td class="c-status"><span class="pill s-${o.status}"><span class="dot"></span>${esc(T(STR[o.status]))}</span></td>
<td class="c-due"><span class="due ${di.c}">${esc(di.s)}</span></td>
<td class="c-tasks">${o.tasks.length ? `${done}/${o.tasks.length}` : '–'}</td></tr>`
  }
  list.innerHTML = `<div class="filters" role="group" aria-label="${esc(tr('filterBy'))}">${['open', 'all', ...ALL].map((f) => `<button type="button" class="chip" data-filter="${f}" data-k="f${f}" aria-pressed="${state.filter === f}">${esc(f === 'open' ? tr('fOpen') : f === 'all' ? tr('fAll') : T(STR[f]))}<span class="chip-n">${num(f)}</span></button>`).join('')}</div>
<div class="tbl-wrap"><table class="tbl"><caption class="sr-only">${esc(tr('listCap'))}</caption><thead><tr>${cols.map(th).join('')}</tr></thead><tbody>${rows.map(row).join('')}</tbody></table>${rows.length ? '' : `<p class="list-empty">${esc(tr(state.words.length ? 'noMatchCol' : 'listEmpty'))}</p>`}</div>`
}

function renderDetail() {
  const o = state.sel != null && orderOf(state.sel)
  if (!o) {
    state.sel = null
    if (!drawer.hidden) { drawer.hidden = true; document.documentElement.classList.remove('has-drawer') }
    return
  }
  const opening = drawer.hidden
  const di = dueInfo(o), idx = ALL.indexOf(o.status), nx = nextOf(o.status), done = o.tasks.filter((x) => x.done).length
  const sec = (title, body, extra = '') => `<section class="dr-sec"><h3 class="eyebrow">${esc(title)}${extra}</h3>${body}</section>`
  drawer.innerHTML = `<div class="dr-scroll">
<div class="dr-head"><span class="tag tag-lg">${o.id}</span><span class="pill s-${o.status}"><span class="dot"></span>${esc(T(STR[o.status]))}</span>${o.urgent ? `<span class="flag">${esc(tr('urgent'))}</span>` : ''}<button type="button" class="icon-btn dr-close" data-dact="close" data-k="dclose" aria-label="${esc(tr('close'))}" title="${esc(tr('close'))} (Esc)">${I.x}</button></div>
<h2 class="dr-title" id="drTitle" tabindex="-1">${esc(o.service)}</h2>
<p class="dr-sub">${esc(o.customer)} · ${esc(o.bike)}</p>
<div class="perf" aria-hidden="true"></div>
${sec(tr('stage'), `<div class="stepper" role="group" aria-label="${esc(tr('stage'))}">${ALL.map((s, i) => `<button type="button" class="step s-${s}${i < idx ? ' is-past' : ''}" data-step="${s}" data-k="st${s}" aria-pressed="${i === idx}"><span class="step-bar"></span><span class="step-l">${esc(T(STR[s + '_s']))}</span></button>`).join('')}</div>`)}
<dl class="dr-meta"><div><dt>${esc(tr('checkin'))}</dt><dd>${esc(fmtDay(o.received))}</dd></div><div><dt>${esc(tr('due'))}</dt><dd>${esc(fmtDay(o.due))}${di.c ? ` <span class="due ${di.c}">· ${esc(di.s)}</span>` : ''}</dd></div><div><dt>${esc(tr('type'))}</dt><dd>${esc(T(STR[o.type]))}</dd></div></dl>
${sec(tr('tasks'), o.tasks.length ? `<ul class="tasks">${o.tasks.map((x, i) => `<li><label class="check"><input type="checkbox" data-task="${i}" data-k="t${i}"${x.done ? ' checked' : ''}><span>${esc(x.text)}</span></label></li>`).join('')}</ul>` : `<p class="muted">${esc(tr('noTasks'))}</p>`, o.tasks.length ? ` <span class="eb-n">${done}/${o.tasks.length}</span>` : '')}
${sec(tr('partsL'), o.parts.length ? `<ul class="partl">${o.parts.map((p) => `<li><span>${esc(p.name)}</span><span class="qty">× ${p.qty}</span></li>`).join('')}</ul>` : `<p class="muted">${esc(tr('noParts'))}</p>`)}
${sec(tr('notes'), `<p class="${o.notes ? 'notes' : 'muted'}">${esc(o.notes || tr('noNotes'))}</p>`)}
${sec(tr('history'), `<ol class="hist">${o.history.map((h, i) => `<li><time datetime="${esc(h.at)}">${esc(fmtDay(h.at))}, ${esc(h.at.slice(11, 16))}</time><span>${esc(h.e ? tr('hEdit') : i === 0 ? tr('hIn') : tr('hMove', { s: T(STR[h.s]) }))}</span></li>`).reverse().join('')}</ol>`)}
</div>
<div class="dr-foot"><button type="button" class="btn" data-dact="edit" data-k="dedit">${I.edit}<span>${esc(tr('edit'))}</span><kbd aria-hidden="true">E</kbd></button><button type="button" class="btn btn-quiet-danger" data-dact="del" data-k="ddel">${I.trash}<span>${esc(tr('del'))}</span></button>${nx ? `<button type="button" class="btn btn-primary dr-next" data-dact="next" data-k="dnext"><span>${esc(tr('go_' + nx))}</span>${nx === 'done' ? I.check : I.arrow}</button>` : ''}</div>`
  if (opening) {
    drawer.hidden = false
    document.documentElement.classList.add('has-drawer')
    if (!DEMO) $('#drTitle').focus()
  }
}

/* ---------- actions ---------- */
let liveTimer = 0
function announce(msg) {
  const el = $('#live')
  el.textContent = ''
  clearTimeout(liveTimer)
  liveTimer = setTimeout(() => (el.textContent = msg), 60)
}
function neighborK(id) {
  const li = board.querySelector(`.cw[data-id="${id}"]`) || list.querySelector(`tr[data-id="${id}"]`)
  const sib = li && (li.nextElementSibling || li.previousElementSibling)
  return sib ? (sib.matches('tr') ? `r${sib.dataset.id}` : `c${sib.dataset.id}`) : null
}
function move(id, s, opt = {}) {
  const o = orderOf(id)
  if (!o || !s || o.status === s) return
  const nb = s === 'done' ? neighborK(id) : null
  if (s === 'done') undoSnap = { o: structuredClone(o) }
  o.status = s
  o.history.push({ at: stamp(), s })
  save(o)
  state.fresh = id
  if (opt.follow && phone.matches && BOARD.includes(s)) state.col = s
  render()
  if (s === 'done') { toast(tr('tDelivered', { id }), true); if (opt.follow && nb) focusK(nb) }
  else announce(tr('moved', { id, s: T(STR[s]) }))
}
function remove(id) {
  const o = orderOf(id)
  if (!o) return
  const nb = neighborK(id)
  undoSnap = { o: structuredClone(o) }
  state.orders = state.orders.filter((x) => x.id !== id)
  dirty()
  store.del(id).catch(fail)
  if (state.sel === id) state.sel = null
  render()
  toast(tr('tDeleted', { id }), true)
  if (!focusK(nb)) $('#newBtn').focus()
}
function undo() {
  if (!undoSnap) return
  const { o } = undoSnap
  undoSnap = null
  const i = state.orders.findIndex((x) => x.id === o.id)
  if (i > -1) state.orders[i] = o
  else state.orders.push(o)
  save(o)
  hideToast()
  announce(tr('tUndone'))
  state.fresh = o.id
  if (phone.matches && BOARD.includes(o.status)) state.col = o.status
  render()
  focusK(`c${o.id}`) || focusK(`r${o.id}`)
}
let toastTimer = 0
function toast(msg, canUndo = false) {
  $('#toastMsg').textContent = msg
  $('#toastUndo').hidden = !canUndo
  if (!canUndo) undoSnap = null
  toastEl.hidden = false
  toastEl.classList.remove('is-in')
  void toastEl.offsetWidth
  toastEl.classList.add('is-in')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(hideToast, canUndo ? 7000 : 3200)
}
function hideToast() {
  clearTimeout(toastTimer)
  toastEl.hidden = true
  undoSnap = null
}
function setView(v) {
  if (state.view === v) return
  state.view = v
  render()
}
function openDetail(id) {
  state.sel = id
  render()
}
function closeDetail() {
  const id = state.sel
  state.sel = null
  render()
  focusK(`c${id}`) || focusK(`r${id}`)
}

/* ---------- form ---------- */
let editing = null, partSeq = 0
function fillSelects() {
  const keep = [F.type.value, F.status.value]
  F.type.innerHTML = TYPES.map((t) => `<option value="${t}">${esc(T(STR[t]))}</option>`).join('')
  F.status.innerHTML = ALL.map((s) => `<option value="${s}">${esc(T(STR[s]))}</option>`).join('')
  if (keep[0]) F.type.value = keep[0]
  if (keep[1]) F.status.value = keep[1]
}
function addPartRow(p = { name: '', qty: 1 }) {
  const n = ++partSeq
  const row = document.createElement('div')
  row.className = 'part-row'
  row.innerHTML = `<input class="p-name" name="partName${n}" maxlength="50" autocomplete="off" value="${esc(p.name)}" placeholder="${esc(tr('partName'))}" aria-describedby="ep${n}"><input class="p-qty" name="partQty${n}" type="number" inputmode="numeric" min="1" max="99" step="1" value="${esc(p.qty)}" aria-describedby="ep${n}"><button type="button" class="icon-btn" data-rm>${I.x}</button><p class="err" id="ep${n}"></p>`
  partRows.append(row)
  labelParts()
  return row
}
function labelParts() {
  ;[...partRows.children].forEach((r, i) => {
    r.querySelector('.p-name').setAttribute('aria-label', tr('partNameN', { i: i + 1 }))
    r.querySelector('.p-qty').setAttribute('aria-label', tr('qtyN', { i: i + 1 }))
    r.querySelector('[data-rm]').setAttribute('aria-label', tr('rmPart', { i: i + 1 }))
  })
}
function clearErrors() {
  $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'))
  $$('.err', form).forEach((el) => (el.textContent = ''))
  $('#formErr').textContent = ''
}
function openForm(id = null, status = 'queue') {
  const o = id != null ? orderOf(id) : null
  editing = o ? o.id : null
  fillSelects()
  $('#formTitle').textContent = o ? tr('editTitle', { id: o.id }) : tr('newTitle')
  F.customer.value = o?.customer ?? ''
  F.type.value = o?.type ?? 'city'
  F.bike.value = o?.bike ?? ''
  F.service.value = o?.service ?? ''
  F.due.value = o?.due ?? addDays(today(), 2)
  F.due.min = o?.received ?? today()
  F.status.value = o?.status ?? status
  F.urgent.checked = !!o?.urgent
  F.tasks.value = o ? o.tasks.map((x) => x.text).join('\n') : ''
  F.notes.value = o?.notes ?? ''
  partRows.innerHTML = ''
  ;(o?.parts.length ? o.parts : [{ name: '', qty: 1 }]).forEach((p) => addPartRow(p))
  clearErrors()
  if (!dlg.open) dlg.showModal()
  $('.dlg-body', dlg).scrollTop = 0
  F.customer.focus()
}
function readForm() {
  return {
    customer: F.customer.value.trim(), type: F.type.value, bike: F.bike.value.trim(), service: F.service.value.trim(),
    due: F.due.value, status: F.status.value, urgent: F.urgent.checked, notes: F.notes.value.trim().slice(0, 400),
    tasks: F.tasks.value.split('\n').map((s) => s.trim()).filter(Boolean),
    parts: [...partRows.children].map((r) => ({ r, name: r.querySelector('.p-name').value.trim(), raw: r.querySelector('.p-qty').value.trim() })),
  }
}
function validate(v) {
  clearErrors()
  const bad = []
  const flag = (el, msgEl, msg) => { el.setAttribute('aria-invalid', 'true'); if (!msgEl.textContent) msgEl.textContent = msg; bad.push(el) }
  if (!v.customer) flag(F.customer, $('#eCustomer'), tr('eCustomer'))
  if (!v.bike) flag(F.bike, $('#eBike'), tr('eBike'))
  if (!v.service) flag(F.service, $('#eService'), tr('eService'))
  const rec = editing != null ? orderOf(editing).received : today()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.due)) flag(F.due, $('#eDue'), tr('eDue'))
  else if (v.due < rec) flag(F.due, $('#eDue'), tr('eDueBefore', { d: fmtDay(rec) }))
  if (v.tasks.length > 12 || v.tasks.some((x) => x.length > 80)) flag(F.tasks, $('#eTasks'), tr('eTasks'))
  for (const p of v.parts) {
    if (!p.name && (p.raw === '' || p.raw === '1')) continue
    const q = Number(p.raw), err = p.r.querySelector('.err')
    if (!p.name) flag(p.r.querySelector('.p-name'), err, tr('ePart'))
    if (!Number.isInteger(q) || q < 1 || q > 99) flag(p.r.querySelector('.p-qty'), err, tr('eQty'))
  }
  if (bad.length > 1) $('#formErr').textContent = tr('eForm')
  if (bad.length) bad[0].focus()
  return !bad.length
}
function submitForm() {
  const v = readForm()
  if (!validate(v)) return false
  const parts = v.parts.filter((p) => p.name).map((p) => ({ name: p.name, qty: Number(p.raw) }))
  const at = stamp()
  let o
  if (editing != null) {
    o = orderOf(editing)
    const had = new Map(o.tasks.map((x) => [x.text, x.done]))
    Object.assign(o, { customer: v.customer, type: v.type, bike: v.bike, service: v.service, due: v.due, urgent: v.urgent, notes: v.notes, parts, tasks: v.tasks.map((text) => ({ text, done: !!had.get(text) })) })
    o.history.push({ at, e: 1 })
    if (o.status !== v.status) { o.status = v.status; o.history.push({ at, s: v.status }) }
    toast(tr('tSaved'))
  } else {
    o = { id: state.seq++, status: v.status, customer: v.customer, type: v.type, urgent: v.urgent, bike: v.bike, service: v.service, due: v.due, received: today(), tasks: v.tasks.map((text) => ({ text, done: false })), parts, notes: v.notes, history: [{ at, s: 'queue' }] }
    if (v.status !== 'queue') o.history.push({ at, s: v.status })
    state.orders.push(o)
    store.setMeta('seq', state.seq).catch(fail)
    toast(tr('tCreated', { id: o.id }))
  }
  save(o)
  state.fresh = o.id
  if (phone.matches && BOARD.includes(o.status)) state.col = o.status
  dlg.close()
  render()
  if (!DEMO) focusK(`c${o.id}`) || focusK(`r${o.id}`)
  return true
}

/* ---------- drag and drop (mouse, pen and touch; touch needs a short press first) ---------- */
let drag = null, swallowClick = false
function lift() {
  const r = drag.card.getBoundingClientRect()
  drag.on = true
  drag.ox = Math.min(Math.max(drag.x - r.left, 0), r.width)
  drag.oy = Math.min(Math.max(drag.y - r.top, 0), r.height)
  const g = drag.card.cloneNode(true)
  g.classList.add('ghost')
  g.removeAttribute('data-k')
  g.setAttribute('aria-hidden', 'true')
  g.tabIndex = -1
  g.style.width = r.width + 'px'
  document.body.append(g)
  drag.ghost = g
  drag.card.parentElement.classList.add('is-lifted')
  document.documentElement.classList.add('is-dragging')
  follow()
  const tick = () => {
    if (!drag?.on) return
    const edge = 64
    if (drag.y > innerHeight - edge) scrollBy(0, 10)
    else if (drag.y < 48 + edge && scrollY > 0) scrollBy(0, -10)
    follow()
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
function follow() {
  drag.ghost.style.transform = `translate(${drag.x - drag.ox}px,${drag.y - drag.oy}px) rotate(1.6deg)`
  const t = document.elementFromPoint(drag.x, drag.y)?.closest('[data-drop]') || null
  if (t !== drag.over) {
    drag.over?.classList.remove('is-over')
    t?.classList.add('is-over')
    drag.over = t
  }
}
function endDrag() {
  if (!drag) return
  clearTimeout(drag.timer)
  drag.ghost?.remove()
  drag.over?.classList.remove('is-over')
  drag.card.parentElement?.classList.remove('is-lifted')
  document.documentElement.classList.remove('is-dragging')
  drag = null
}
function drop() {
  const d = drag
  if (!d.on) return endDrag()
  swallowClick = true
  setTimeout(() => (swallowClick = false), 0)
  const s = d.over?.dataset.drop, o = orderOf(d.id)
  flipFrom.set(String(d.id), d.ghost.getBoundingClientRect())
  endDrag()
  if (s && o && s !== o.status) move(d.id, s)
  else render()
}
board.addEventListener('pointerdown', (e) => {
  const card = e.target.closest('.card')
  if (!card || e.button !== 0 || DEMO || drag) return
  drag = { id: +card.dataset.id, card, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, pid: e.pointerId, touch: e.pointerType !== 'mouse', on: false }
  if (drag.touch) drag.timer = setTimeout(() => drag && !drag.on && lift(), 300)
})
addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pid) return
  drag.x = e.clientX
  drag.y = e.clientY
  if (!drag.on) {
    const dist = Math.hypot(drag.x - drag.x0, drag.y - drag.y0)
    if (drag.touch) { if (dist > 10) endDrag() } else if (dist > 5) lift()
    return
  }
  e.preventDefault()
  follow()
}, { passive: false })
addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.pid) drop() })
addEventListener('pointercancel', () => endDrag())
addEventListener('touchmove', (e) => { if (drag?.on) e.preventDefault() }, { passive: false })
board.addEventListener('contextmenu', (e) => { if (drag) e.preventDefault() })

/* ---------- events ---------- */
board.addEventListener('click', (e) => {
  if (swallowClick) return
  const add = e.target.closest('[data-add]')
  if (add) return openForm(null, add.dataset.add)
  const nx = e.target.closest('[data-next]')
  if (nx) { const o = orderOf(+nx.dataset.next); return o && move(o.id, nextOf(o.status)) }
  const card = e.target.closest('.card')
  if (card) openDetail(+card.dataset.id)
})
board.addEventListener('keydown', (e) => {
  const card = e.target.closest('.card')
  if (!card || e.altKey || e.ctrlKey || e.metaKey) return
  const id = +card.dataset.id, o = orderOf(id), k = e.key
  if (e.shiftKey && (k === 'ArrowRight' || k === 'ArrowLeft')) {
    e.preventDefault()
    const s = k === 'ArrowRight' ? nextOf(o.status) : prevOf(o.status)
    if (s) move(id, s, { follow: true })
  } else if (k === 'ArrowDown' || k === 'ArrowUp') {
    e.preventDefault()
    const li = card.parentElement, sib = k === 'ArrowDown' ? li.nextElementSibling : li.previousElementSibling
    sib?.querySelector('.card').focus()
  } else if ((k === 'ArrowRight' || k === 'ArrowLeft') && !e.shiftKey) {
    e.preventDefault()
    const idx = [...card.parentElement.parentElement.children].indexOf(card.parentElement), step = k === 'ArrowRight' ? 1 : -1
    for (let i = BOARD.indexOf(o.status) + step; i >= 0 && i < BOARD.length; i += step) {
      if (phone.matches) { state.col = BOARD[i]; render() }
      const cards = $$(`.col[data-drop="${BOARD[i]}"] .card`, board)
      if (cards.length) { cards[Math.min(idx, cards.length - 1)].focus(); break }
    }
  } else if (k === 'Delete' || k === 'Backspace') {
    e.preventDefault()
    remove(id)
  } else if (k === 'e' || k === 'E') {
    e.preventDefault()
    openForm(id)
  }
})
ptabs.addEventListener('click', (e) => {
  const b = e.target.closest('[data-col]')
  if (!b) return
  state.col = b.dataset.col
  render()
})
list.addEventListener('click', (e) => {
  const f = e.target.closest('[data-filter]'), s = e.target.closest('[data-sort]'), r = e.target.closest('tr[data-id]')
  if (f) { state.filter = f.dataset.filter; render() }
  else if (s) { const k = s.dataset.sort; state.sort = [k, state.sort[0] === k ? -state.sort[1] : 1]; render() }
  else if (r) openDetail(+r.dataset.id)
})
list.addEventListener('keydown', (e) => {
  const r = e.target.closest('.row-open')
  if (r && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); remove(+r.dataset.open) }
  else if (r && (e.key === 'e' || e.key === 'E') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); openForm(+r.dataset.open) }
})
$('#work').addEventListener('click', (e) => {
  if (e.target.closest('[data-clear]')) { $('#q').value = ''; setQuery(''); $('#q').focus() }
  const em = e.target.closest('[data-empty]')
  if (em) em.dataset.empty === 'new' ? openForm() : $('#resetDlg').showModal()
})
$$('.seg button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)))
$('#q').addEventListener('input', (e) => setQuery(e.target.value))
$('#newBtn').addEventListener('click', () => openForm())
$('#keysBtn').addEventListener('click', () => $('#keysDlg').showModal())
$('#resetBtn').addEventListener('click', () => $('#resetDlg').showModal())
$('#resetGo').addEventListener('click', async () => {
  $('#resetDlg').close()
  await reseed()
  toast(tr('tReset'))
})
$('#toastUndo').addEventListener('click', undo)
drawer.addEventListener('click', (e) => {
  const b = e.target.closest('[data-dact],[data-step]'), o = orderOf(state.sel)
  if (!b || !o) return
  const a = b.dataset.dact
  if (b.dataset.step) move(o.id, b.dataset.step)
  else if (a === 'close') closeDetail()
  else if (a === 'edit') openForm(o.id)
  else if (a === 'del') remove(o.id)
  else if (a === 'next') move(o.id, nextOf(o.status))
})
drawer.addEventListener('change', (e) => {
  const i = e.target.dataset.task, o = orderOf(state.sel)
  if (i == null || !o) return
  o.tasks[+i].done = e.target.checked
  save(o)
  render()
})
form.addEventListener('submit', (e) => { e.preventDefault(); submitForm() })
form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submitForm() } })
form.addEventListener('input', (e) => {
  const el = e.target
  if (!el.hasAttribute('aria-invalid')) return
  el.removeAttribute('aria-invalid')
  const msg = $(`#${el.getAttribute('aria-describedby')}`)
  if (msg && !$$('[aria-invalid]', msg.parentElement).length) msg.textContent = ''
})
$('#addPart').addEventListener('click', () => addPartRow().querySelector('.p-name').focus())
partRows.addEventListener('click', (e) => {
  const b = e.target.closest('[data-rm]')
  if (!b) return
  const row = b.closest('.part-row')
  const near = (row.nextElementSibling || row.previousElementSibling)?.querySelector('.p-name')
  ;(near || $('#addPart')).focus()
  row.remove()
  labelParts()
})
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-close]')
  if (c) return c.closest('dialog').close()
  if (e.target.matches('#keysDlg, #resetDlg')) e.target.close()
})
document.addEventListener('keydown', (e) => {
  if (DEMO || e.defaultPrevented || document.querySelector('dialog[open]')) return
  const el = e.target, k = e.key
  const typing = el.matches?.('input:not([type=checkbox]), textarea, select')
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z' && !typing && undoSnap) { e.preventDefault(); return undo() }
  if (k === 'Escape') {
    if (el.id === 'q' && el.value) { el.value = ''; setQuery('') }
    else if (el.id === 'q') el.blur()
    else if (state.sel != null) closeDetail()
    else if (state.q) { $('#q').value = ''; setQuery('') }
    return
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || el.closest?.('#sa-bar')) return
  if (k === 'n' || k === 'N') { e.preventDefault(); openForm() }
  else if (k === '/') { e.preventDefault(); $('#q').focus(); $('#q').select() }
  else if (k === 'b' || k === 'B') setView('board')
  else if (k === 'l' || k === 'L') setView('list')
  else if (k === '?') $('#keysDlg').showModal()
  else if (state.sel != null && (k === 'e' || k === 'E')) { e.preventDefault(); openForm(state.sel) }
  else if (state.sel != null && k === 'Delete') remove(state.sel)
})
addEventListener('sa:lang', () => {
  fillSelects()
  labelParts()
  if (state.pristine && !DEMO) reseed()
  else render()
})

async function reseed() {
  const s = sample(SA().lang, today())
  state.orders = s.orders
  state.seq = s.seq
  state.pristine = true
  state.sel = null
  undoSnap = null
  await store.replace(s.orders, s.seq, SA().lang).catch(fail)
  render()
}

/* ---------- start ---------- */
async function init() {
  fillSelects()
  let d = null
  if (DEMO) store = memoryStore('demo')
  else {
    try {
      store = await openStore()
      d = await store.load()
    } catch {
      store = memoryStore()
    }
  }
  if (d && d.seeded && !(d.pristine && d.lang !== SA().lang)) Object.assign(state, { orders: d.orders, seq: d.seq || 1053, pristine: d.pristine })
  else await reseed()
  app.classList.add('is-ready')
  document.documentElement.classList.add('app-ready')
  render()
  if (DEMO) {
    const { start } = await import('./demo.js')
    start({
      state, render, setQuery, openForm, submitForm, move, F, dlg, board, reduced, today, hideToast,
      reset() {
        const s = sample(SA().lang, today())
        Object.assign(state, { orders: s.orders, seq: s.seq, sel: null, view: 'board', col: 'queue' })
        if (dlg.open) dlg.close()
        hideToast()
        $('#q').value = ''
        setQuery('')
      },
      setFlip: (id, rect) => flipFrom.set(String(id), rect),
    })
  }
}
init()
