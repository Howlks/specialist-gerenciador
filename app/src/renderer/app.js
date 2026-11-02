'use strict'
// Janela do Specialist Agent. Fala com o app pela ponte window.sa (ou pelo modo demonstração).
;(function () {
  const api = window.sa || (window.SA_DEMO ? window.SA_DEMO() : null)
  const I = window.I18N
  const $ = (s, el = document) => el.querySelector(s)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const DAY = 864e5

  const st = {
    view: 'installed', lang: 'pt', os: 'win', version: '', settings: {}, feed: {}, registry: { items: {} }, paths: {},
    entries: [], statuses: {}, checking: false, lastCheck: null, claudeCli: true, scannedAt: null,
    jobs: [], usage: null, hw: null, progress: {}, usageDays: 30, bridgePort: null,
    f: { status: 'all', type: 'all', q: '' }, d: { cat: 'all', kind: 'all', q: '', fits: false }, p: { tema: 'all' },
    drawer: null, modal: null, openJobs: new Set(), closedJobs: new Set(), preHelp: new Set(), details: {}, demo: !window.sa, web: [],
  }
  let CAT = null
  let BY = {}

  // ---------- textos ----------
  function t(k, ...a) {
    const d = I[st.lang] || I.pt
    const v = d[k] ?? I.pt[k] ?? k
    return typeof v === 'function' ? v(...a) : v
  }
  const EN = () => st.lang === 'en'
  const tx = (m, f) => (m ? (EN() && m.en && m.en[f]) || m[f] || '' : '')
  const ptx = (p, f) => (EN() && p.en && p.en[f]) || p[f] || ''
  function lab(group, id) {
    const en = EN() && CAT?.en?.[group]?.[id]
    const pt = CAT?.[group]?.[id]
    const v = en || pt
    return (v && (v.nome || v)) || id
  }
  const level = (l) => (EN() && CAT?.en?.niveis?.[l]) || l
  const locale = () => (EN() ? 'en' : 'pt-BR')
  const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', EN() ? '.' : ',') + ' MB' : Math.max(1, Math.round((n || 0) / 1024)) + ' KB')
  const fmtNum = (n) => new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0)
  function rel(iso) {
    const d = Date.parse(iso || '')
    if (!d) return ''
    const diff = (d - Date.now()) / 1000
    const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' })
    const abs = Math.abs(diff)
    if (abs < 60) return rtf.format(Math.round(diff), 'second')
    if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
    if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
    if (abs < 86400 * 45) return rtf.format(Math.round(diff / 86400), 'day')
    if (abs < 86400 * 400) return rtf.format(Math.round(diff / (86400 * 30)), 'month')
    return rtf.format(Math.round(diff / (86400 * 365)), 'year')
  }
  // Dia (2026-11-01) em palavras: hoje, ontem, há 3 dias.
  function relDay(day) {
    if (!day) return ''
    const now = new Date()
    const hoje = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
    const [y, mo, d] = String(day).slice(0, 10).split('-').map(Number)
    const diff = Math.round((hoje - Date.UTC(y, mo - 1, d)) / DAY)
    if (Number.isNaN(diff)) return ''
    if (Math.abs(diff) < 45) return new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' }).format(-diff, 'day')
    return rel(day + 'T12:00:00')
  }

  // ---------- ícones ----------
  const P = {
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 16v-3M12.5 16V8M17 16v-6"/>',
    queue: '<path d="M12 3v11m0 0-4-4m4 4 4-4"/><path d="M4 16v4h16v-4"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3.1 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1A2 2 0 1 1 7 4.2l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    hand: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>',
    plug: '<path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    gh: '<path d="M9 19c-4 1.5-4-2-6-2m12 4v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  }
  const linkA = (url, inner, cls = 'btn sm') => `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener" data-act="url" data-url="${esc(url)}">${inner}</a>`
  const ico = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`

  // ---------- catálogo ----------
  function setCatalog(c) {
    CAT = c
    BY = Object.fromEntries((c?.itens || []).map((m) => [m.id, m]))
  }
  const KIND_COLOR = { plugin: '#2a5ec0', mod: '#c7570f', skill: '#2b7a4b', mcp: '#7344bd', app: '#86670e', cli: '#0e8281', lib: '#6d747c' }
  const kc = (k) => KIND_COLOR[k] || '#878d94'
  const kindLabel = (k) => (k === 'folder' ? t('k.folder') : lab('tipos', k))
  const stars = (m) => (m?.gh?.estrelas ? `<span class="stars">${ico('star')}${fmtNum(m.gh.estrelas)}</span>` : '')

  // Mesma regra do site e do CLI: o que roda bem no PC desta pessoa.
  function verdict(m, pc) {
    const r = m.req || {}
    if (r.from && BY[r.from]) return verdict(BY[r.from], pc)
    if (pc && pc.os && m.os && !m.os[pc.os]) return { k: 'no', t: t('v.noOs') }
    if (!m.env.includes('app')) return { k: 'addon', t: t('v.addon') }
    if (!r.v && !r.r) return { k: 'ok', t: t('v.any') }
    if (!pc || !pc.brand || (pc.vram == null && pc.brand !== 'apple')) return { k: 'none', t: t('v.unknown') }
    const b = pc.brand
    const ram = pc.ram == null ? null : +pc.ram
    const v = b === 'apple' ? Math.floor((ram || 0) * 0.65) : +pc.vram
    const okBrand = r.gpu === 'any' || (r.gpu === 'nvidia' && b === 'nvidia') || (r.gpu === 'nv+apple' && (b === 'nvidia' || b === 'apple'))
    const cpu = r.cpuFast ? { k: 'ok', t: t('v.cpuFast') } : { k: 'slow', t: t('v.cpuSlow') }
    if (!okBrand) return r.cpu ? cpu : { k: 'no', t: r.gpu === 'nvidia' ? t('v.needNvidia') : t('v.needGpu') }
    if (v < (r.v || 1)) return r.cpu ? cpu : { k: 'no', t: t('v.minVram', r.v) }
    if (v < r.r) return { k: 'slow', t: t('v.limit', r.r) }
    if (ram !== null && ram < r.ram) return { k: 'slow', t: t('v.ram', r.ram) }
    return { k: 'ok', t: t('v.ok') }
  }
  const pc = () => st.hw?.pc || null
  const vdHTML = (m) => {
    const v = verdict(m, pc())
    return v.k === 'addon' ? '' : `<span class="vd ${v.k}" title="${esc(v.t)}"><i></i>${esc(t('vk.' + v.k))}</span>`
  }

  // ---------- segurança (selo do catálogo) ----------
  const segNivel = (m) => (m && m.seg ? (m.seg.revisado && m.seg.revisado.nivel) || m.seg.nivel : null)
  const SEG_CLS = { ok: 'ok', atencao: 'stale', risco: 'dead' }
  function segBadge(m) {
    const n = segNivel(m)
    if (!n) return ''
    return `<span class="pill ${SEG_CLS[n]}" title="${esc(t('seg.tip.' + n))}">${ico('shield')}${t('seg.' + n)}</span>`
  }
  function segSection(m) {
    if (!m || !m.seg) return ''
    const sg = m.seg
    const n = segNivel(m)
    const mark = (ok) => (ok === true ? `<span style="color:var(--ok)">${ico('check')}</span>` : ok === false ? `<span style="color:var(--no)">${ico('x')}</span>` : `<span class="faint">—</span>`)
    const checks = sg.checks.map((c) => `<div class="seg-c">${mark(c.ok)}<span>${esc(t('segc.' + c.id))}</span></div>`).join('')
    const sinais = sg.achados.filter((a) => a.nivel !== 'info')
    const info = sg.achados.filter((a) => a.nivel === 'info')
    const linha = (a) => `<div class="seg-a ${a.nivel}">${ico(a.nivel === 'info' ? 'info' : 'alert')}<span>${esc(t('sega.' + a.id))}${a.arquivo ? ` <code class="mono">${esc(a.arquivo)}</code>` : ''}</span></div>`
    const nota = sg.revisado && (sg.revisado.nota || sg.revisado.notaEn) ? `<div class="seg-nota"><b>${t('seg.revisado')}</b> ${esc((EN() && sg.revisado.notaEn) || sg.revisado.nota)}</div>` : ''
    return `<div><h4>${t('seg.title')}</h4><div class="seg-box ${SEG_CLS[n]}"><div class="seg-top">${segBadge(m)}<span class="muted" style="font-size:12.5px">${esc(t('seg.when', sg.verificadoEm ? relDay(sg.verificadoEm) : '—'))}</span></div><div class="seg-grid">${checks}</div>${sinais.map(linha).join('')}${info.length ? `<div class="seg-info"><span class="faint" style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em">${t('seg.goodToKnow')}</span>${info.map(linha).join('')}</div>` : ''}${nota}<div>${linkA((CAT?.site || 'https://specialistagent.com.br') + (EN() ? '/security' : '/seguranca'), t('seg.how'), 'btn sm ghost')}</div></div></div>`
  }

  // ---------- estado derivado ----------
  const statusOf = (e) => st.statuses[e.key]?.status || null
  const RANK = { descontinuado: 4, atualizar: 3, parado: 2, atualizado: 1, desconhecido: 0 }
  const installed = () => new Set(st.entries.map((e) => e.itemId).filter(Boolean))
  const entriesOf = (id) => st.entries.filter((e) => e.itemId === id)
  const toasted = new Set()
  const pending = new Set()
  const busyKeys = () => {
    const s = new Set(pending)
    for (const j of st.jobs) if (['queued', 'running', 'waiting'].includes(j.state)) j.targets.forEach((k) => s.add(k))
    return s
  }
  const counts = () => {
    const n = { all: st.entries.length, up: 0, off: 0, dead: 0, stale: 0 }
    for (const e of st.entries) {
      const s = statusOf(e)
      if (s === 'atualizar') n.up++
      if (s === 'descontinuado') n.dead++
      if (s === 'parado') n.stale++
      if (e.enabled === false) n.off++
    }
    return n
  }
  // Nome no idioma escolhido. Quando um item do catálogo traz vários plugins, mostra qual é.
  function nameOf(e) {
    const m = e.itemId ? BY[e.itemId] : null
    if (!m) return e.name
    const twins = e.source === 'plugin' && st.entries.filter((x) => x.itemId === e.itemId && x.source === 'plugin').length > 1
    return twins ? `${tx(m, 'name')} · ${e.id.split('@')[0]}` : tx(m, 'name')
  }
  const typeOf = (e) => (['plugin', 'mod', 'skill', 'mcp'].includes(e.kind) ? e.kind : 'app')
  const activeJobs = () => st.jobs.filter((j) => ['queued', 'running', 'waiting'].includes(j.state)).length

  // Uso de uma coisa instalada (mesma regra do app).
  function usageOf(e, tt) {
    tt = tt || st.usage?.[st.usageDays]
    if (!tt) return null
    const keys = new Set()
    if (e.source === 'plugin') {
      const inv = e.inventory || {}
      if (e.kind === 'mod' || !((inv.skills || []).length || (inv.commands || []).length || (inv.agents || []).length || (inv.mcp || []).length)) return null
      const name = e.id.split('@')[0]
      for (const k of Object.keys(tt.last)) if (k.startsWith(`skill:${name}:`) || k.startsWith(`cmd:${name}:`) || k.startsWith(`agent:${name}:`) || k === 'plugin:' + name) keys.add(k)
      for (const s of e.inventory?.skills || []) keys.add('skill:' + s)
      for (const c of e.inventory?.commands || []) keys.add('cmd:' + c)
      for (const a of e.inventory?.agents || []) keys.add('agent:' + a)
    } else if (e.source === 'skill') {
      keys.add('skill:' + e.id)
      keys.add('cmd:' + e.id)
    } else if (e.source === 'mcp') keys.add('mcp:' + e.id)
    else return null
    let uses = 0
    let last = null
    for (const k of keys) {
      uses += tt.count[k] || 0
      if (tt.last[k] && (!last || tt.last[k] > last)) last = tt.last[k]
    }
    return { uses, last }
  }

  // ---------- etiquetas ----------
  function pill(e) {
    const s = statusOf(e)
    if (!s) return st.checking ? `<span class="pill run"><span class="spin"></span>${t('s.checking')}</span>` : `<span class="pill">${t('s.unchecked')}</span>`
    const cls = { atualizado: 'ok', atualizar: 'up', descontinuado: 'dead', parado: 'stale', desconhecido: '' }[s]
    const extra = s === 'atualizar' && st.statuses[e.key]?.latest ? ` <span class="mono">→ ${esc(st.statuses[e.key].latest)}</span>` : ''
    return `<span class="pill ${cls}" title="${esc(t('sd.' + s))}"><i></i>${t('s.' + s)}${extra}</span>`
  }
  function sourceLine(e) {
    if (e.source === 'plugin') return e.id
    if (e.source === 'skill') return (e.enabled === false ? t('src.disabledSkill') : '~/.claude/skills/') + e.id
    if (e.source === 'mcp') return `${t('src.mcp')} · ${e.description || e.transport || ''}`
    if (e.source === 'folder') return 'SpecialistAgent/' + e.id
    if (e.source === 'program') return e.npm ? 'npm · ' + e.npm : e.path || t('src.program')
    if (e.source === 'manual') return t('src.manual')
    return ''
  }

  // ---------- barra lateral ----------
  const NAV = [
    ['installed', 'box'], ['web', 'globe'], ['discover', 'compass'], ['packs', 'layers'], ['usage', 'chart'], ['activity', 'queue'], ['pc', 'cpu'], ['settings', 'gear'],
  ]
  function activeSponsor() {
    const now = Date.now()
    return (st.feed.patrocinios || []).find((s) => s && s.url && (!s.ate || Date.parse(s.ate + 'T23:59:59') >= now)) || null
  }
  function sideHTML() {
    const n = counts()
    const busy = activeJobs()
    const nav = NAV.map(([v, i]) => {
      let badge = ''
      if (v === 'installed' && n.up) badge = `<span class="badge hot" title="${esc(t('s.atualizar'))}">${n.up}</span>`
      else if (v === 'installed') badge = `<span class="badge">${n.all}</span>`
      if (v === 'activity' && busy) badge = `<span class="badge hot"><span class="spin" style="width:10px;height:10px"></span>&nbsp;${busy}</span>`
      return `<button data-act="nav" data-v="${v}" ${st.view === v ? 'aria-current="page"' : ''}>${ico(i)}<span>${t('nav.' + v)}</span>${badge}</button>`
    }).join('')
    const sp = activeSponsor()
    let ad = ''
    if (sp) ad = `<div class="spon"><small>${t('ad.sponsored')}</small>${linkA(sp.url, esc(sp.nome), 'spon-a')}<p>${esc((EN() && sp.textoEn) || sp.texto || '')}</p></div>`
    else if (st.feed.anuncieEmail) ad = `<div class="spon"><small>${t('ad.slot')}</small><b>${t('ad.advertise')}</b><p>${t('ad.advertiseSub')}</p><p><button class="side-link" data-act="copy" data-text="${esc(st.feed.anuncieEmail)}">${ico('copy')}${esc(st.feed.anuncieEmail)}</button></p></div>`
    const links = []
    if (st.feed.apoio?.githubSponsors) links.push(linkA('https://github.com/sponsors/' + st.feed.apoio.githubSponsors, ico('heart') + t('side.support'), 'side-link'))
    if (st.feed.pro?.proUrl) links.push(linkA(st.feed.pro.proUrl, ico('spark') + 'Pro', 'side-link'))
    if (st.feed.cursos) links.push(linkA((CAT?.site || 'https://specialistagent.com.br') + '/#cursos', ico('play') + t('side.courses'), 'side-link'))
    links.push(linkA(CAT?.site || 'https://specialistagent.com.br', ico('globe') + t('side.site'), 'side-link'))
    return `<nav class="nav" aria-label="${t('nav.label')}">${nav}</nav><div class="side-foot">${ad}<div class="side-links">${links.join('')}</div></div>`
  }
  // O cubo do logo em partes, para animar: as faces caem e as faixas encaixam (como no logo do site).
  const LOGO = '<svg viewBox="5 10.9 54 54" aria-hidden="true"><g class="lg lg-t"><polygon points="32,13 54,25.7 32,38.4 10,25.7" fill="#FFB25E" stroke="#FFB25E" stroke-width="2.4" stroke-linejoin="round"/></g><g class="lg lg-l"><polygon points="10,25.7 32,38.4 32,62.8 10,50.1" fill="#F07B1F" stroke="#F07B1F" stroke-width="2.4" stroke-linejoin="round"/></g><g class="lg lg-r"><polygon points="32,38.4 54,25.7 54,50.1 32,62.8" fill="#C7570F" stroke="#C7570F" stroke-width="2.4" stroke-linejoin="round"/></g><g class="lg lg-b lg-b1"><polygon points="10,31.9 32,44.6 32,48.8 10,36.1" fill="#FFF4E8"/><polygon points="32,44.6 54,31.9 54,36.1 32,48.8" fill="#F1D4BB"/></g><g class="lg lg-b lg-b2"><polygon points="10,39.3 32,52 32,56.2 10,43.5" fill="#FFF4E8"/><polygon points="32,52 54,39.3 54,43.5 32,56.2" fill="#F1D4BB"/></g></svg>'
  // O logo da barra lateral fica fora do redesenho, para a animação de entrada rodar uma vez só.
  function paintSide() {
    const side = $('#side')
    if (!side.querySelector('.side-rest')) side.innerHTML = `<div class="brand intro">${LOGO}<b>Specialist<span>Agent</span></b></div><div class="side-rest"></div>`
    side.querySelector('.side-rest').innerHTML = sideHTML()
  }
  // Cubo flutuando enquanto o app procura o que está instalado. A fase vem do relógio, então redesenhar não faz a animação pular.
  const scanCube = () => `<div class="scan-cube" style="--ph:-${((performance.now() % 3000) / 1000).toFixed(3)}s" aria-hidden="true">${LOGO}</div>`

  // ---------- Instalados ----------
  function installedTop() {
    const n = counts()
    const p = st.progress.check
    const check = st.checking
      ? `<button class="btn" disabled><span class="spin"></span>${p && p.total ? t('check.progress', p.done, p.total) : t('s.checking')}</button>`
      : `<button class="btn" data-act="check" title="${esc(st.lastCheck ? t('check.last', rel(st.lastCheck)) : '')}">${ico('refresh')}${t('check.btn')}</button>`
    const upd = n.up ? `<button class="btn pri" data-act="update-all">${ico('up')}${t('update.all', n.up)}</button>` : ''
    return `<h1>${t('nav.installed')}</h1><span class="sub">${t('inst.sub', n.all, n.up, n.off)}</span><div class="act">${check}${upd}</div>`
  }
  function installedBody() {
    const n = counts()
    const out = []
    if (st.claudeCli === false) out.push(`<div class="banner warn">${ico('alert')}<p>${t('noClaude')}</p>${BY['claude-code'] ? `<button class="btn sm pri" data-act="install" data-ids="claude-code">${t('noClaude.btn')}</button>` : ''}</div>`)
    const risky = st.entries.filter((e) => e.itemId && segNivel(BY[e.itemId]) === 'risco')
    if (risky.length) out.push(`<div class="banner bad" role="alert">${ico('shield')}<p>${esc(t('seg.installedRisk', risky.map(nameOf)))}</p><button class="btn sm" data-act="entry" data-key="${esc(risky[0].key)}">${t('seg.see')}</button></div>`)
    if (!st.entries.length && !st.scannedAt) {
      out.push(`<div class="empty">${scanCube()}<h3>${t('inst.scanning')}</h3><p>${t('inst.scanningSub')}</p></div>`)
      return out.join('')
    }
    if (!st.entries.length) {
      out.push(`<div class="empty"><h3>${t('inst.empty')}</h3><p>${t('inst.emptySub')}</p><button class="btn pri" data-act="nav" data-v="packs">${ico('layers')}${t('inst.emptyBtn')}</button></div>`)
      out.push(suggestionsHTML())
      return out.join('')
    }
    const types = ['all', 'plugin', 'mod', 'skill', 'mcp', 'app']
    const tc = (ty) => (ty === 'all' ? st.entries.length : st.entries.filter((e) => typeOf(e) === ty).length)
    const sChip = (v, label, num) => `<button class="chip" data-act="f-status" data-v="${v}" aria-pressed="${st.f.status === v}">${label}<span class="n">${num}</span></button>`
    out.push(`<div class="toolbar"><label class="search">${ico('search')}<span class="sr">${t('search')}</span><input id="q-installed" type="search" placeholder="${esc(t('search.installed'))}" value="${esc(st.f.q)}" data-input="f-q"></label><div class="chips">${sChip('all', t('f.all'), n.all)}${n.up ? sChip('up', t('f.up'), n.up) : ''}${n.off ? sChip('off', t('f.off'), n.off) : ''}${n.dead ? sChip('dead', t('f.dead'), n.dead) : ''}${n.stale ? sChip('stale', t('f.stale'), n.stale) : ''}</div></div>`)
    out.push(`<div class="chips">${types.filter((ty) => tc(ty)).map((ty) => `<button class="chip" data-act="f-type" data-v="${ty}" aria-pressed="${st.f.type === ty}">${ty === 'all' ? t('f.allTypes') : t('ty.' + ty)}<span class="n">${tc(ty)}</span></button>`).join('')}</div>`)
    const q = st.f.q.trim().toLowerCase()
    const list = st.entries
      .filter((e) => st.f.type === 'all' || typeOf(e) === st.f.type)
      .filter((e) => {
        const s = statusOf(e)
        return st.f.status === 'all' || (st.f.status === 'up' && s === 'atualizar') || (st.f.status === 'off' && e.enabled === false) || (st.f.status === 'dead' && s === 'descontinuado') || (st.f.status === 'stale' && s === 'parado')
      })
      .filter((e) => !q || (nameOf(e) + ' ' + e.name + ' ' + e.id + ' ' + (e.description || '')).toLowerCase().includes(q))
      .sort((a, b) => (RANK[statusOf(b)] || 0) - (RANK[statusOf(a)] || 0) || nameOf(a).localeCompare(nameOf(b), locale()))
    const busy = busyKeys()
    const head = `<div class="row head"><div></div><div>${t('col.name')}</div><div>${t('col.type')}</div><div class="c-ver">${t('col.version')}</div><div>${t('col.status')}</div><div>${t('col.uses')}</div><div></div></div>`
    const rows = list.map((e) => rowHTML(e, busy)).join('')
    out.push(`<div class="table" role="table">${head}${rows || `<div class="row" style="cursor:default"><div></div><div class="muted">${t('f.none')}</div></div>`}</div>`)
    const idle = idleEntries()
    if (idle.length >= 3 && st.usage) out.push(`<div class="banner info">${ico('info')}<p>${t('tip.idle', idle.length)}</p><button class="btn sm" data-act="nav" data-v="usage">${t('tip.idleBtn')}</button></div>`)
    out.push(suggestionsHTML())
    return out.join('')
  }
  function rowHTML(e, busy) {
    const isBusy = busy.has(e.key)
    const sw = e.can.toggle
      ? `<button class="switch" role="switch" aria-checked="${e.enabled !== false}" aria-label="${esc(t('toggle', nameOf(e)))}" data-act="toggle" data-key="${esc(e.key)}" ${isBusy ? 'aria-busy="true" disabled' : ''}></button>`
      : ''
    const u = usageOf(e)
    const uses = u ? (u.uses ? `<b>${u.uses}</b>` : '0') : '—'
    const ver = e.version && e.version !== 'latest' ? 'v' + e.version.replace(/^v/, '') : e.version === 'latest' ? 'latest' : e.commit ? e.commit.slice(0, 7) : '—'
    const s = statusOf(e)
    const acts = [
      s === 'atualizar' && e.can.update ? `<button class="icon-btn" data-act="update" data-key="${esc(e.key)}" title="${esc(t('a.update'))}" aria-label="${esc(t('a.update'))}" ${isBusy ? 'disabled' : ''}>${ico('up')}</button>` : '',
      e.path ? `<button class="icon-btn" data-act="reveal" data-path="${esc(e.path)}" title="${esc(t('a.folder'))}" aria-label="${esc(t('a.folder'))}">${ico('folder')}</button>` : '',
      `<button class="icon-btn" data-act="entry" data-key="${esc(e.key)}" title="${esc(t('a.details'))}" aria-label="${esc(t('a.details'))}">${ico('dots')}</button>`,
    ].join('')
    return `<div class="row ${e.enabled === false ? 'is-off' : ''}" data-act="entry" data-key="${esc(e.key)}" role="row"><div>${sw}</div><div class="nm"><b>${esc(nameOf(e))}${e.itemId && segNivel(BY[e.itemId]) === 'risco' ? ` <span class="tag risk" title="${esc(t('seg.tip.risco'))}">${t('seg.risco')}</span>` : ''}${e.enabled === false ? ` <span class="tag off">${t('off')}</span>` : ''}${isBusy ? ' <span class="spin" style="width:11px;height:11px;color:var(--info)"></span>' : ''}</b><small>${esc(sourceLine(e))}</small></div><div class="kind" style="--c:${kc(e.kind)}"><i></i>${esc(kindLabel(e.kind))}</div><div class="meta mono c-ver">${esc(ver)}</div><div>${pill(e)}</div><div class="uses">${uses}</div><div class="acts">${acts}</div></div>`
  }

  // ---------- sugestões ----------
  function fits(m) {
    const v = verdict(m, pc())
    return v.k !== 'no'
  }
  function suggestions() {
    const have = installed()
    const out = []
    const packs = (CAT?.pacotes || [])
      .map((p) => ({ p, miss: p.mods.filter((id) => !have.has(id) && BY[id]) }))
      .filter((x) => x.miss.length && x.miss.length < x.p.mods.length)
      .sort((a, b) => a.miss.length - b.miss.length)
      .slice(0, 2)
    packs.forEach((x) => out.push({ why: t('sug.pack'), m: BY[x.miss[0]], ids: x.miss, pack: x.p }))
    const cats = {}
    for (const id of have) for (const c of BY[id]?.cats || []) cats[c] = (cats[c] || 0) + 1
    const taken = new Set(out.map((o) => o.m.id))
    const related = (CAT?.itens || [])
      .filter((m) => !have.has(m.id) && !taken.has(m.id) && !m.gh?.arquivado && fits(m) && m.cats.some((c) => cats[c]))
      .sort((a, b) => b.cats.reduce((s, c) => s + (cats[c] || 0), 0) - a.cats.reduce((s, c) => s + (cats[c] || 0), 0) || (b.gh?.estrelas || 0) - (a.gh?.estrelas || 0))
      .slice(0, 4 - out.length)
    related.forEach((m) => out.push({ why: t('sug.related'), m, ids: [m.id] }))
    if (out.length < 3) {
      ;['superpowers', 'frontend-design', 'anthropic-skills', 'claude-hud', 'ui-ux-pro-max', 'context7']
        .filter((id) => BY[id] && !have.has(id) && !out.some((o) => o.m.id === id))
        .slice(0, 4 - out.length)
        .forEach((id) => out.push({ why: t('sug.popular'), m: BY[id], ids: [id] }))
    }
    return out
  }
  function suggestionsHTML() {
    const list = suggestions()
    if (!list.length) return ''
    return `<div class="section-h"><h2>${t('sug.title')}</h2><p>${t('sug.sub')}</p></div><div class="sug">${list
      .map((s) => `<article class="item" data-act="item" data-id="${esc(s.m.id)}"><span class="why">${esc(s.why)}</span><h3>${esc(s.pack ? ptx(s.pack, 'name') : tx(s.m, 'name'))}</h3><p>${esc(s.pack ? ptx(s.pack, 'pitch') || ptx(s.pack, 'goal') : tx(s.m, 'sub') + '. ' + tx(s.m, 'what'))}</p><div class="foot">${s.pack ? `<span class="muted" style="font-size:12px">${t('sug.missing', s.ids.length)}</span>` : stars(s.m)}<button class="btn sm pri" data-act="install" data-ids="${esc(s.ids.join(','))}">${s.pack ? t('a.complete') : t('a.install')}</button></div></article>`)
      .join('')}</div>`
  }

  // ---------- Descobrir ----------
  function discoverTop() {
    return `<h1>${t('nav.discover')}</h1><span class="sub">${t('disc.sub', CAT?.itens?.length || 0)}</span>`
  }
  function discoverBody() {
    const have = installed()
    const q = st.d.q.trim().toLowerCase()
    const base = (CAT?.itens || []).filter((m) => (st.d.kind === 'all' || m.kind === st.d.kind) && (!st.d.fits || fits(m)) && (!q || [m.name, tx(m, 'name'), tx(m, 'sub'), tx(m, 'what'), m.repo].join(' ').toLowerCase().includes(q)))
    const list = base.filter((m) => st.d.cat === 'all' || m.cats.includes(st.d.cat)).sort((a, b) => (b.gh?.estrelas || 0) - (a.gh?.estrelas || 0))
    const catCount = (c) => base.filter((m) => m.cats.includes(c)).length
    const cats = Object.keys(CAT?.categorias || {}).filter((c) => catCount(c))
    const kinds = Object.keys(CAT?.tipos || {})
    return `<div class="toolbar"><label class="search grow">${ico('search')}<span class="sr">${t('search')}</span><input id="q-discover" type="search" placeholder="${esc(t('search.discover'))}" value="${esc(st.d.q)}" data-input="d-q"></label><select class="sel" data-input="d-kind" aria-label="${esc(t('col.type'))}"><option value="all">${t('f.allTypes')}</option>${kinds.map((k) => `<option value="${k}" ${st.d.kind === k ? 'selected' : ''}>${esc(lab('tipos', k))}</option>`).join('')}</select><button class="chip" data-act="d-fits" aria-pressed="${st.d.fits}">${ico('cpu')}${t('disc.fits')}</button></div>
    <div class="chips"><button class="chip" data-act="d-cat" data-v="all" aria-pressed="${st.d.cat === 'all'}">${t('f.all')}<span class="n">${base.length}</span></button>${cats.map((c) => `<button class="chip" data-act="d-cat" data-v="${c}" aria-pressed="${st.d.cat === c}">${esc(lab('categorias', c))}<span class="n">${catCount(c)}</span></button>`).join('')}</div>
    <div class="grid">${list.map((m) => itemCard(m, have)).join('') || `<div class="empty"><h3>${t('f.none')}</h3></div>`}</div>`
  }
  function itemCard(m, have) {
    const isNew = (m.gh?.estrelas || 0) < (CAT?.limiteEstrelas || 500)
    const btn = have.has(m.id) ? `<span class="got">${ico('check')}${t('got')}</span>` : `<button class="btn sm" data-act="install" data-ids="${esc(m.id)}">${t('a.install')}</button>`
    return `<article class="item" data-act="item" data-id="${esc(m.id)}"><h3>${esc(tx(m, 'name'))}${m.official ? `<span class="tag official">${t('official')}</span>` : ''}${isNew ? `<span class="tag">${t('new')}</span>` : ''}</h3><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="kind" style="--c:${kc(m.kind)}"><i></i>${esc(lab('tipos', m.kind))}</span>${stars(m)}${segBadge(m)}</div><p><b style="color:var(--ink);font-weight:600">${esc(tx(m, 'sub'))}.</b> ${esc(tx(m, 'what'))}</p><div class="foot">${vdHTML(m)}${btn}</div></article>`
  }

  // ---------- Packs ----------
  function packsTop() {
    return `<h1>${t('nav.packs')}</h1><span class="sub">${t('packs.sub', CAT?.pacotes?.length || 0)}</span>`
  }
  function packsBody() {
    const have = installed()
    const temas = Object.keys(CAT?.temas || {})
    const all = CAT?.pacotes || []
    const tc = (x) => all.filter((p) => p.tema === x).length
    const list = all.filter((p) => st.p.tema === 'all' || p.tema === st.p.tema)
    const chips = `<div class="chips"><button class="chip" data-act="p-tema" data-v="all" aria-pressed="${st.p.tema === 'all'}">${t('f.all')}<span class="n">${all.length}</span></button>${temas.filter(tc).map((x) => `<button class="chip" data-act="p-tema" data-v="${x}" aria-pressed="${st.p.tema === x}">${esc(lab('temas', x))}<span class="n">${tc(x)}</span></button>`).join('')}</div>`
    const cards = list.map((p) => {
      const mods = p.mods.filter((id) => BY[id])
      const got = mods.filter((id) => have.has(id))
      const miss = mods.filter((id) => !have.has(id))
      const pct = Math.round((got.length / Math.max(1, mods.length)) * 100)
      const btn = miss.length ? `<button class="btn sm pri" data-act="install" data-ids="${esc(miss.join(','))}">${got.length ? t('a.completeN', miss.length) : t('a.installPack')}</button>` : `<span class="got">${ico('check')}${t('pack.done')}</span>`
      return `<article class="pack"><div style="display:flex;gap:8px;align-items:center"><span class="tag">${esc(lab('temas', p.tema))}</span></div><h3>${esc(ptx(p, 'name'))}</h3>${p.pitch ? `<p class="pitch">${esc(ptx(p, 'pitch'))}</p>` : ''}<p class="goal">${esc(ptx(p, 'goal'))}</p>${mods.some((id) => segNivel(BY[id]) === 'risco') ? `<p class="vd no" style="margin:0"><i></i>${t('seg.packRisk')}</p>` : ''}<div class="minis">${mods.map((id) => `<span class="${have.has(id) ? 'have' : ''}" data-act="item" data-id="${esc(id)}">${have.has(id) ? ico('check') : ''}${esc(tx(BY[id], 'name'))}</span>`).join('')}</div><div class="bar" aria-hidden="true"><i style="width:${pct}%"></i></div><div class="foot"><span class="muted" style="font-size:12.5px">${t('pack.progress', got.length, mods.length)}</span>${btn}</div></article>`
    })
    if (st.feed.pro?.proUrl) cards.push(`<article class="pack pro"><span class="tag">Pro</span><h3>${esc(st.feed.pro.nome || 'Specialist Agent Pro')}</h3><p class="pitch">${t('pro.pitch')}</p><p class="goal">${t('pro.goal')}</p><div class="foot">${st.feed.pro.proPreco ? `<span class="muted">${esc(st.feed.pro.proPreco)}</span>` : ''}${linkA(st.feed.pro.proUrl, t('pro.btn'), 'btn sm pri')}</div></article>`)
    return chips + `<div class="packs">${cards.join('')}</div>`
  }

  // ---------- Uso ----------
  function usageTop() {
    const seg = [7, 30, 90].map((d) => `<button data-act="u-days" data-v="${d}" aria-pressed="${st.usageDays === d}">${t('u.days', d)}</button>`).join('')
    const p = st.progress.usage
    const btn = p && p.done < p.total ? `<button class="btn" disabled><span class="spin"></span>${t('u.reading', p.done, p.total)}</button>` : `<button class="btn" data-act="u-refresh">${ico('refresh')}${t('u.refresh')}</button>`
    return `<h1>${t('nav.usage')}</h1><span class="sub">${t('u.sub')}</span><div class="act"><div class="seg" role="group" aria-label="${esc(t('u.period'))}">${seg}</div>${btn}</div>`
  }
  // Só entra na lista de "sem uso" o que pesa no contexto: skills, agentes e conectores.
  function idleEligible(e) {
    if (!e.can.toggle || e.enabled === false || !['plugin', 'skill', 'mcp'].includes(e.source)) return false
    if (e.source !== 'plugin') return true
    const inv = e.inventory || {}
    return e.kind !== 'mod' && !!((inv.skills || []).length || (inv.agents || []).length || (inv.mcp || []).length)
  }
  function idleEntries() {
    if (!st.usage) return []
    return st.entries.filter(idleEligible).filter((e) => (usageOf(e, st.usage[30])?.uses || 0) === 0)
  }
  function usageBody() {
    const tt = st.usage?.[st.usageDays]
    if (!tt) return `<div class="empty"><h3>${t('u.loading')}</h3><p>${t('u.loadingSub')}</p></div>`
    if (!tt.files) return `<div class="empty"><h3>${t('u.none')}</h3><p>${t('u.noneSub')}</p></div>`
    const rows = st.entries.filter((e) => ['plugin', 'skill', 'mcp'].includes(e.source)).map((e) => ({ e, u: usageOf(e, tt) || { uses: 0, last: null } }))
    const used = rows.filter((r) => r.u.uses).sort((a, b) => b.u.uses - a.u.uses)
    const idle = rows.filter((r) => !r.u.uses && idleEligible(r.e))
    const sum = (pre) => Object.entries(tt.count).filter(([k]) => k.startsWith(pre)).reduce((s, [, n]) => s + n, 0)
    const max = Math.max(1, ...used.map((r) => r.u.uses))
    const days = []
    for (let i = st.usageDays - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * DAY)
      days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    }
    const peak = Math.max(1, ...days.map((d) => tt.perDay?.[d] || 0))
    const agents = Object.entries(tt.count).filter(([k]) => k.startsWith('agent:')).sort((a, b) => b[1] - a[1]).slice(0, 8)
    const amax = Math.max(1, ...agents.map((a) => a[1]))
    const tokens = idle.reduce((s, r) => s + (st.details[r.e.key]?.tokens || r.e.tokens || 0), 0)
    return `<div class="tiles"><div class="tile"><small>${t('u.skills')}</small><b>${fmtNum(sum('skill:') + sum('cmd:'))}</b></div><div class="tile"><small>${t('u.mcp')}</small><b>${fmtNum(sum('mcp:') + sum('plugin:'))}</b></div><div class="tile"><small>${t('u.agents')}</small><b>${fmtNum(sum('agent:'))}</b></div><div class="tile"><small>${t('u.idle')}</small><b>${idle.length}</b></div></div>
    <div class="card"><div class="spark" aria-label="${esc(t('u.perDay'))}">${days.map((d) => `<i style="height:${Math.round(((tt.perDay?.[d] || 0) / peak) * 100)}%" title="${d}: ${tt.perDay?.[d] || 0}"></i>`).join('')}</div></div>
    <div class="section-h"><h2>${t('u.top')}</h2><p>${t('u.topSub')}</p></div>
    ${used.length ? `<div class="bars">${used.slice(0, 12).map((r) => `<div class="brow"><div class="lbl"><b>${esc(nameOf(r.e))}</b><small>${esc(kindLabel(r.e.kind))}</small></div><div class="track"><i style="width:${Math.max(3, Math.round((r.u.uses / max) * 100))}%"></i></div><div class="n">${r.u.uses}</div><div class="when">${esc(relDay(r.u.last))}</div></div>`).join('')}</div>` : `<div class="empty"><p>${t('u.noUse')}</p></div>`}
    <div class="section-h"><h2>${t('u.idleTitle')}</h2><p>${t('u.idleSub')}</p>${idle.length > 1 ? `<button class="btn sm act" data-act="disable-idle">${t('u.disableAll', idle.length)}</button>` : ''}</div>
    ${idle.length ? `<div class="table">${idle.map((r) => `<div class="row" data-act="entry" data-key="${esc(r.e.key)}" style="grid-template-columns:46px minmax(0,1fr) 110px 160px 120px"><div><button class="switch" role="switch" aria-checked="true" data-act="toggle" data-key="${esc(r.e.key)}" aria-label="${esc(t('toggle', nameOf(r.e)))}"></button></div><div class="nm"><b>${esc(nameOf(r.e))}</b><small>${esc(sourceLine(r.e))}</small></div><div class="kind" style="--c:${kc(r.e.kind)}"><i></i>${esc(kindLabel(r.e.kind))}</div><div class="meta">${r.u.last ? t('u.lastUsed', relDay(r.u.last)) : t('u.never')}</div><div class="meta">${r.e.tokens || st.details[r.e.key]?.tokens ? '~' + fmtNum(st.details[r.e.key]?.tokens || r.e.tokens) + ' tokens' : ''}</div></div>`).join('')}</div>${tokens ? `<p class="note">${ico('info')}<span>${t('u.tokens', fmtNum(tokens))}</span></p>` : ''}` : `<div class="empty"><p>${t('u.allUsed')}</p></div>`}
    ${agents.length ? `<div class="section-h"><h2>${t('u.agentsTitle')}</h2><p>${t('u.agentsSub')}</p></div><div class="bars">${agents.map(([k, n]) => `<div class="brow"><div class="lbl"><b>${esc(k.slice(6))}</b><small>${t('u.agent')}</small></div><div class="track"><i style="width:${Math.max(3, Math.round((n / amax) * 100))}%"></i></div><div class="n">${n}</div><div class="when">${esc(relDay(tt.last[k]))}</div></div>`).join('')}</div>` : ''}
    <p class="note">${ico('shield')}<span>${t('u.privacy')}</span></p>`
  }

  // ---------- Fila ----------
  function activityTop() {
    const done = st.jobs.some((j) => !['queued', 'running', 'waiting'].includes(j.state))
    return `<h1>${t('nav.activity')}</h1><span class="sub">${t('act.sub', activeJobs())}</span><div class="act">${done ? `<button class="btn ghost" data-act="clear-jobs">${t('act.clear')}</button>` : ''}</div>`
  }
  const STEP_ICON = { ok: 'check', error: 'x', running: null, manual: 'hand', queued: 'clock', skipped: 'clock', canceled: 'x' }
  function stepText(s) {
    if (s.k === 'exec') return [s.file, ...(s.args || [])].join(' ')
    if (s.k === 'shell' || s.k === 'copy') return s.cmd
    if (s.k === 'open') return s.url
    if (s.k === 'mkdir') return t('step.mkdir', s.path)
    if (s.k === 'note') return s.text
    return s.label || ''
  }
  function jobState(j) {
    const map = { queued: ['', t('j.queued')], running: ['run', t('j.running')], waiting: ['up', t('j.waiting')], done: ['ok', t('j.done')], manual: ['stale', t('j.manual')], error: ['dead', t('j.error')], canceled: ['off', t('j.canceled')] }
    const [c, l] = map[j.state] || ['', j.state]
    return `<span class="pill ${c}">${j.state === 'running' ? '<span class="spin"></span>' : '<i></i>'}${l}</span>`
  }
  function activityBody() {
    if (!st.jobs.length) return `<div class="empty"><h3>${t('act.empty')}</h3><p>${t('act.emptySub')}</p></div>`
    return st.jobs.map((j) => {
      const real = j.steps.filter((s) => s.k !== 'header')
      const doneN = real.filter((s) => ['ok', 'error', 'manual', 'skipped', 'canceled'].includes(s.state)).length
      const pct = real.length ? Math.round((doneN / real.length) * 100) : 0
      const open = st.openJobs.has(j.id) || j.state === 'waiting' || (!st.closedJobs.has(j.id) && (['running', 'queued'].includes(j.state) || j === st.jobs[0]))
      const cancel = ['queued', 'running', 'waiting'].includes(j.state) ? `<button class="btn sm" data-act="cancel" data-id="${j.id}">${t('a.cancel')}</button>` : ''
      const manuals = j.steps.filter((s) => (s.k === 'copy' || s.k === 'open' || s.k === 'note') && s.state === 'manual')
      const manualHTML = manuals.length
        ? `<div class="manual"><b>${t('j.yourTurn')}</b>${manuals.map((s) => (s.k === 'copy' ? `<div>${t('j.terminal')}</div><div class="cmd"><code>${esc(s.cmd)}</code><button class="btn sm" data-act="copy" data-text="${esc(s.cmd)}">${ico('copy')}${t('a.copy')}</button></div>` : s.k === 'open' ? `<div class="cmd"><code>${esc(s.url)}</code>${linkA(s.url, ico('ext') + t('a.openPage'))}</div>` : `<div>${esc(s.text)}</div>`)).join('')}${j.kind === 'install' ? Object.entries(j.results || {}).filter(([, r]) => r === 'manual').map(([id]) => (BY[id] ? `<div><button class="btn sm" data-act="mark" data-id="${esc(id)}">${ico('check')}${t('j.markDone', esc(tx(BY[id], 'name')))}</button></div>` : '')).join('') : ''}</div>`
        : ''
      const approval = j.approval ? `<div class="approval"><b>${esc(j.approval.text || t('j.approval'))}</b><div class="cmd" style="display:flex"><code class="mono" style="flex:1;background:var(--code);padding:6px 8px;border-radius:7px;word-break:break-all">${esc(j.approval.command || '')}</code></div><div class="acts-row"><button class="btn sm pri" data-act="approve" data-id="${j.id}" data-sha="${esc(j.approval.sha256)}">${t('j.accept')}</button><button class="btn sm" data-act="reject" data-id="${j.id}">${t('j.reject')}</button></div></div>` : ''
      const steps = j.steps.map((s) => (s.k === 'header' ? `<li class="hdr">${esc(s.label)}</li>` : `<li class="${s.state}"><span class="st">${s.state === 'running' ? '<span class="spin" style="width:11px;height:11px"></span>' : ico(STEP_ICON[s.state] || 'clock')}</span><span>${s.label ? esc(s.label) + ' ' : ''}${s.k === 'exec' || s.k === 'shell' ? `<code>${esc(stepText(s))}</code>` : s.label ? '' : esc(stepText(s))}</span></li>`)).join('')
      return `<div class="job"><div class="job-h" data-act="job" data-id="${j.id}">${jobState(j)}<b>${esc(j.title)}</b><span class="when">${esc(rel(j.startedAt || j.createdAt))}</span><span class="act">${cancel}<span class="icon-btn" aria-hidden="true">${ico(open ? 'x' : 'dots')}</span></span></div><div class="prog"><i style="width:${['done', 'manual', 'error', 'canceled'].includes(j.state) ? 100 : pct}%"></i></div>${approval}${manualHTML ? `<div class="job-b">${manualHTML}</div>` : ''}${open ? `<div class="job-b"><ul class="steps">${steps}</ul>${j.log.length ? `<pre class="log" data-log="${j.id}">${esc(j.log.join('\n'))}</pre><div><button class="btn sm ghost" data-act="copy" data-text="${esc(j.log.join('\n'))}">${ico('copy')}${t('a.copyLog')}</button></div>` : ''}</div>` : ''}</div>`
    }).join('')
  }

  // ---------- Meu PC ----------
  // Ferramenta do computador com o "?": abre a explicação de para que ela serve e quantos itens do catálogo usam.
  const preInfo = (id) => (EN() && CAT?.en?.prerequisitosInfo?.[id]) || CAT?.prerequisitosInfo?.[id] || ''
  function preCell(id, ok) {
    const name = lab('prerequisitos', id)
    const info = preInfo(id)
    const open = st.preHelp.has(id)
    const users = (CAT?.itens || []).filter((m) => (m.need || []).includes(id)).length
    const state = ok === true ? 'y' : ok === false ? 'n' : 'u'
    const stateTx = t('pre.' + state)
    const q = info ? `<button class="qm" data-act="pre-help" data-v="${esc(id)}" aria-expanded="${open}" aria-controls="pre-${esc(id)}" title="${esc(t('pre.what', name))}" aria-label="${esc(t('pre.what', name))}">?</button>` : ''
    const body = info && open ? `<p id="pre-${esc(id)}">${esc(info)}${users ? ` <span class="faint">${t('pre.users', users)}</span>` : ''}</p>` : ''
    return `<div class="pre-i${open ? ' open' : ''}"><div class="pre-h"><span class="${state}" title="${esc(stateTx)}">${ico(ok === true ? 'check' : ok === false ? 'x' : 'info')}<span class="sr">${esc(stateTx)}</span></span><b>${esc(name)}</b>${q}</div>${body}</div>`
  }
  function pcTop() {
    return `<h1>${t('nav.pc')}</h1><span class="sub">${t('pc.sub')}</span><div class="act"><button class="btn" data-act="hw-refresh">${ico('refresh')}${t('pc.refresh')}</button></div>`
  }
  function pcBody() {
    if (!st.hw) return `<div class="empty"><h3><span class="spin"></span> ${t('pc.reading')}</h3></div>`
    const h = st.hw.pc || {}
    const OS = { win: 'Windows', mac: 'macOS', linux: 'Linux' }
    const gpu = !h.brand ? t('pc.gpuUnknown') : h.brand === 'none' ? t('pc.noGpu') : h.name || h.brand
    const vram = h.brand === 'apple' ? t('pc.shared', Math.floor((h.ram || 0) * 0.65)) : h.vram != null ? `${h.vram} GB` : '—'
    const apps = (CAT?.itens || []).filter((m) => m.env.includes('app') && (m.req?.v || m.req?.r))
    const by = { ok: 0, slow: 0, no: 0, none: 0 }
    apps.forEach((m) => (by[verdict(m, h).k] = (by[verdict(m, h).k] || 0) + 1))
    const pre = Object.entries(st.hw.prereqs || {}).map(([id, ok]) => preCell(id, ok)).join('')
    const aff = st.feed.afiliados || {}
    const cloud = aff.nuvem?.url ? `<div class="aff"><small>${esc((EN() && aff.avisoEn) || aff.aviso || t('ad.affiliate'))}</small><b>${t('pc.cloud', esc(aff.nuvem.nome || 'GPU'))}</b><span class="muted">${t('pc.cloudSub')}</span><div>${linkA(aff.nuvem.url, ico('ext') + t('pc.cloudBtn', esc(aff.nuvem.nome || '')))}</div></div>` : ''
    return `<div class="hw"><div class="tile"><small>${t('pc.os')}</small><b>${esc(OS[h.os] || h.os || '—')}</b><span>${esc(st.version ? 'Specialist Agent ' + st.version : '')}</span></div><div class="tile"><small>${t('pc.ram')}</small><b>${h.ram != null ? h.ram + ' GB' : '—'}</b></div><div class="tile"><small>${t('pc.gpu')}</small><b style="font-size:14px">${esc(gpu)}</b><span>${esc(h.source ? t('pc.source', h.source) : '')}</span></div><div class="tile"><small>${t('pc.vram')}</small><b>${esc(vram)}</b>${h.approx ? `<span>${t('pc.approx')}</span>` : ''}</div></div>
    <div class="section-h"><h2>${t('pc.runs')}</h2><p>${t('pc.runsSub', apps.length)}</p></div>
    <div class="tiles"><div class="tile"><small class="vd ok"><i></i>${t('vk.ok')}</small><b>${by.ok}</b></div><div class="tile"><small class="vd slow"><i></i>${t('vk.slow')}</small><b>${by.slow}</b></div><div class="tile"><small class="vd no"><i></i>${t('vk.no')}</small><b>${by.no}</b></div><div class="tile"><small class="vd none"><i></i>${t('vk.none')}</small><b>${by.none}</b></div></div>
    <div><button class="btn" data-act="see-fits">${ico('compass')}${t('pc.seeFits')}</button></div>
    ${by.no && cloud ? cloud : ''}
    <div class="section-h"><h2>${t('pc.prereqs')}</h2><p>${t('pc.prereqsSub')}</p></div><div class="pre">${pre}</div>
    <div class="set"><div class="set-row"><div class="t"><b>${t('set.base')}</b><small>${t('set.baseSub')}</small></div><span class="path">${esc(st.paths.base || '')}</span><button class="btn sm" data-act="reveal" data-path="${esc(st.paths.base || '')}">${ico('folder')}${t('a.open')}</button></div></div>`
  }

  // ---------- Ajustes ----------
  function settingsTop() {
    return `<h1>${t('nav.settings')}</h1>`
  }
  function settingsBody() {
    const s = st.settings
    const sw = (k, label, sub) => `<div class="set-row"><div class="t"><b>${label}</b><small>${sub}</small></div><button class="switch" role="switch" aria-checked="${!!s[k]}" data-act="set-bool" data-k="${k}" aria-label="${esc(label)}"></button></div>`
    const auto = st.autoLang === 'en' ? 'English' : 'Português'
    return `<div class="set">
      <div class="set-row"><div class="t"><b>${t('set.lang')}</b><small>${t('set.langSub')}</small></div><select class="sel" data-input="set-lang" aria-label="${esc(t('set.lang'))}"><option value="auto" ${s.lang === 'auto' ? 'selected' : ''}>${t('set.auto')} (${auto})</option><option value="pt" ${s.lang === 'pt' ? 'selected' : ''}>Português</option><option value="en" ${s.lang === 'en' ? 'selected' : ''}>English</option></select></div>
      <div class="set-row"><div class="t"><b>${t('set.theme')}</b><small>${t('set.themeSub')}</small></div><div class="seg" role="group">${['auto', 'light', 'dark'].map((v) => `<button data-act="set-theme" data-v="${v}" aria-pressed="${s.theme === v}">${t('theme.' + v)}</button>`).join('')}</div></div>
      <div class="set-row"><div class="t"><b>${t('set.base')}</b><small>${t('set.baseSub')}</small></div><span class="path">${esc(st.paths.base || '')}</span><button class="btn sm" data-act="pick-base">${t('a.change')}</button></div>
      ${sw('autoCheck', t('set.auto.check'), st.lastCheck ? t('check.last', rel(st.lastCheck)) : t('set.auto.checkSub'))}
      ${sw('bridge', t('set.bridge'), st.settings.bridge && st.bridgePort ? t('set.bridgeOn', st.bridgePort) : t('set.bridgeSub'))}
      ${sw('notify', t('set.notify'), t('set.notifySub'))}
    </div>
    <div class="section-h"><h2>${t('set.about')}</h2></div>
    <div class="set"><div class="set-row"><div class="t"><b>Specialist Agent ${esc(st.version)}</b><small>${t('set.aboutSub')}</small></div>${linkA(CAT?.site || 'https://specialistagent.com.br', ico('globe') + t('side.site'))}</div>
    <div class="set-row"><div class="t"><b>${t('set.data')}</b><small>${t('set.dataSub')}</small></div><button class="btn sm" data-act="reveal" data-path="${esc((st.paths.home || '') + (st.os === 'win' ? '\\' : '/') + '.specialist-agent')}">${ico('folder')}${t('a.open')}</button></div></div>
    <p class="legal">${t('legal')}</p>`
  }

  // ---------- Na web ----------
  // O Claude.ai não deixa outro app instalar nada na conta. O app gera o .zip de cada skill,
  // a pessoa envia uma vez e a skill vale no Claude.ai e no Claude Code na web.
  const webSkills = (e) => (e.source === 'skill' ? 1 : e.source === 'plugin' ? (e.inventory?.skills || []).length : 0)
  function webTop() {
    return `<h1>${t('nav.web')}</h1><span class="sub">${t('web.sub')}</span><div class="act">${linkA('https://claude.ai', ico('ext') + t('web.openClaude'), 'btn')}</div>`
  }
  function webBody() {
    const sent = new Set(st.web.map((w) => w.key))
    const avail = st.entries.filter((e) => webSkills(e) && !sent.has(e.key)).sort((a, b) => nameOf(a).localeCompare(nameOf(b), locale()))
    const steps = [1, 2, 3].map((n) => `<li>${t('web.step' + n)}</li>`).join('')
    const out = [`<div class="card web-how"><b>${t('web.howH')}</b><p class="muted">${t('web.intro')}</p><ol>${steps}</ol><p class="note">${ico('info')}<span>${t('web.mcpNote')}</span></p></div>`]
    out.push(`<div class="section-h"><h2>${t('web.sentH')}</h2><p>${t('web.sentSub')}</p></div>`)
    if (st.web.length) {
      out.push(`<div class="table">${st.web.map((w) => {
        const e = st.entries.find((x) => x.key === w.key)
        const files = (w.files || []).map((f) => f.name).join(', ')
        return `<div class="row web-row"><div class="nm"><b>${esc(e ? nameOf(e) : w.name)}</b><small>${esc(files)} · ${t('web.when', relDay(w.at))}</small></div><div class="acts">${e ? `<button class="btn sm" data-act="web-export" data-key="${esc(w.key)}" title="${esc(t('web.regenTip'))}">${ico('refresh')}${t('web.regen')}</button>` : ''}${w.files?.[0] ? `<button class="btn sm" data-act="show-file" data-path="${esc(w.files[0].file)}">${ico('folder')}${t('web.show')}</button>` : ''}<button class="btn sm ghost" data-act="web-forget" data-key="${esc(w.key)}">${t('web.forget')}</button></div></div>`
      }).join('')}</div><p class="note">${ico('info')}<span>${t('web.removeNote')}</span></p>`)
    } else out.push(`<div class="empty"><p>${t('web.none')}</p></div>`)
    out.push(`<div class="section-h"><h2>${t('web.availH')}</h2><p>${t('web.availSub')}</p></div>`)
    out.push(avail.length
      ? `<div class="table">${avail.map((e) => `<div class="row web-row"><div class="nm"><b>${esc(nameOf(e))}</b><small>${esc(kindLabel(e.kind))} · ${t('web.nSkills', webSkills(e))}</small></div><div class="acts"><button class="btn sm pri" data-act="web-export" data-key="${esc(e.key)}">${ico('up')}${t('web.gen')}</button></div></div>`).join('')}</div>`
      : `<div class="empty"><p>${t(st.web.length ? 'web.allSent' : 'web.noneAvail')}</p></div>`)
    return out.join('')
  }

  const VIEWS = {
    installed: [installedTop, installedBody],
    web: [webTop, webBody],
    discover: [discoverTop, discoverBody],
    packs: [packsTop, packsBody],
    usage: [usageTop, usageBody],
    activity: [activityTop, activityBody],
    pc: [pcTop, pcBody],
    settings: [settingsTop, settingsBody],
  }

  // ---------- gaveta de detalhes ----------
  function drawerHTML() {
    const d = st.drawer
    if (!d) return ''
    const e = d.key ? st.entries.find((x) => x.key === d.key) : null
    const m = BY[d.id || e?.itemId] || null
    if (!e && !m) return ''
    const have = installed()
    const name = e ? nameOf(e) : tx(m, 'name')
    const kind = e ? e.kind : m.kind
    const tags = [`<span class="kind" style="--c:${kc(kind)}"><i></i>${esc(kindLabel(kind))}</span>`, m?.official ? `<span class="tag official">${t('official')}</span>` : '', e?.enabled === false ? `<span class="tag off">${t('off')}</span>` : '', stars(m)].join('')
    const parts = []
    if (e) {
      const s = statusOf(e)
      const info = st.statuses[e.key] || {}
      const cls = { atualizar: 'up', descontinuado: 'dead', parado: 'stale', atualizado: 'ok' }[s] || ''
      parts.push(`<div class="status-box ${cls}"><div>${pill(e)}</div><span class="muted" style="font-size:12.5px">${esc(s ? t('sd.' + s) : t('sd.unchecked'))}${info.checkedAt ? ' · ' + t('check.last', rel(info.checkedAt)) : ''}</span></div>`)
      const acts = []
      if (e.can.toggle) acts.push(`<button class="btn" data-act="toggle" data-key="${esc(e.key)}">${e.enabled === false ? t('a.enable') : t('a.disable')}</button>`)
      if (e.can.update) acts.push(`<button class="btn ${s === 'atualizar' ? 'pri' : ''}" data-act="update" data-key="${esc(e.key)}">${ico('up')}${t('a.update')}</button>`)
      if (e.path) acts.push(`<button class="btn" data-act="reveal" data-path="${esc(e.path)}">${ico('folder')}${t('a.folder')}</button>`)
      if (e.can.remove) acts.push(`<button class="btn danger" data-act="remove" data-key="${esc(e.key)}">${ico('trash')}${t('a.remove')}</button>`)
      parts.push(`<div class="acts-row">${acts.join('')}</div>`)
      const u = usageOf(e, st.usage?.[30])
      const facts = [
        [t('d.version'), e.version ? e.version : e.commit ? e.commit.slice(0, 7) : '—'],
        [t('d.uses30'), u ? String(u.uses) : '—'],
        [t('d.lastUse'), u?.last ? relDay(u.last) : u ? t('u.never') : '—'],
      ]
      const tok = st.details[e.key]?.tokens ?? e.tokens
      if (tok != null) facts.push([t('d.tokens'), '~' + fmtNum(tok)])
      if (e.installedAt) facts.push([t('d.installed'), rel(e.installedAt)])
      if (e.updatedAt) facts.push([t('d.updated'), rel(e.updatedAt)])
      parts.push(`<div class="facts">${facts.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('')}</div>`)
      const where = e.path || sourceLine(e)
      parts.push(`<div><h4>${t('d.where')}</h4><span class="path">${esc(where)}</span></div>`)
      if (e.inventory && (e.inventory.skills.length || e.inventory.commands.length || e.inventory.agents.length)) {
        const inv = [['skills', e.inventory.skills], ['cmds', e.inventory.commands], ['agents', e.inventory.agents]].filter(([, l]) => l.length)
        parts.push(`<div><h4>${t('d.inside')}</h4>${inv.map(([k, l]) => `<p style="font-size:13px"><b>${t('d.' + k)}:</b> <span class="muted">${esc(l.slice(0, 18).join(', '))}${l.length > 18 ? '…' : ''}</span></p>`).join('')}</div>`)
      }
      if (!m && e.description) parts.push(`<div><h4>${t('d.about')}</h4><p class="muted">${esc(e.description)}</p></div>`)
      if (webSkills(e)) {
        const sent = st.web.find((w) => w.key === e.key)
        parts.push(`<div class="web-box"><h4>${t('web.drawerH')}</h4><p class="muted" style="font-size:13px">${t('web.drawerTxt')}</p>${sent ? `<p class="note">${ico('check')}<span>${t('web.sentAt', relDay(sent.at))}</span></p>` : ''}<div class="acts-row"><button class="btn ${sent ? '' : 'pri'}" data-act="web-export" data-key="${esc(e.key)}">${ico(sent ? 'refresh' : 'up')}${t(sent ? 'web.regen' : 'web.gen')}</button></div></div>`)
      }
    }
    if (m) {
      parts.push(`<div><h4>${t('d.about')}</h4><p><b>${esc(tx(m, 'sub'))}.</b> ${esc(tx(m, 'what'))}</p></div>`)
      const g = m.gh || {}
      parts.push(`<div class="facts"><div><small>${t('d.stars')}</small><b>${fmtNum(g.estrelas)}</b></div><div><small>${t('d.contrib')}</small><b>${fmtNum(g.contribuidores)}</b></div><div><small>${t('d.license')}</small><b>${esc(g.licenca || '—')}</b></div><div><small>${t('d.push')}</small><b>${esc(g.push ? rel(g.push) : '—')}</b></div><div><small>${t('d.level')}</small><b>${esc(level(m.lvl))}</b></div><div><small>${t('d.where2')}</small><b style="font-size:12px">${esc(m.env.map((x) => CAT.ambientes[x] ? (EN() && CAT.en?.ambientes?.[x]?.curto) || CAT.ambientes[x].curto : x).join(', '))}</b></div></div>`)
      parts.push(segSection(m))
      const v = verdict(m, pc())
      if (v.k !== 'addon') parts.push(`<div><h4>${t('d.pc')}</h4><span class="vd ${v.k}"><i></i>${esc(v.t)}</span></div>`)
      const aff = st.feed.afiliados || {}
      if (v.k === 'no' && aff.nuvem?.url) parts.push(`<div class="aff"><small>${esc((EN() && aff.avisoEn) || aff.aviso || t('ad.affiliate'))}</small><b>${t('pc.cloud', esc(aff.nuvem.nome || 'GPU'))}</b><div>${linkA(aff.nuvem.url, ico('ext') + t('pc.cloudBtn', esc(aff.nuvem.nome || '')))}</div></div>`)
      if (tx(m, 'run')) parts.push(`<div><h4>${t('d.howto')}</h4><p class="mono" style="background:var(--code);padding:8px 10px;border-radius:8px;white-space:pre-wrap">${esc(String(tx(m, 'run')).replace(/\{TORCH\}/g, st.hw?.pc?.brand === 'nvidia' && st.os !== 'mac' ? 'cuda' : 'cpu'))}</p></div>`)
      if (tx(m, 'note')) parts.push(`<div class="banner warn">${ico('alert')}<p>${esc(tx(m, 'note'))}</p></div>`)
      const packs = (CAT.pacotes || []).filter((p) => p.mods.includes(m.id))
      if (packs.length) parts.push(`<div><h4>${t('d.packs')}</h4><div class="minis">${packs.map((p) => `<span data-act="nav" data-v="packs">${esc(ptx(p, 'name'))}</span>`).join('')}</div></div>`)
      const acts = [linkA('https://github.com/' + m.repo, ico('gh') + 'GitHub', 'btn')]
      if (!have.has(m.id)) acts.unshift(`<button class="btn pri" data-act="install" data-ids="${esc(m.id)}">${t('a.install')}</button>`, `<button class="btn" data-act="mark" data-id="${esc(m.id)}">${ico('check')}${t('a.mark')}</button>`)
      else if (!e && entriesOf(m.id).length) acts.unshift(`<button class="btn" data-act="entry" data-key="${esc(entriesOf(m.id)[0].key)}">${t('a.manage')}</button>`)
      parts.push(`<div class="acts-row">${acts.join('')}</div>`)
    }
    return `<div class="scrim" data-act="close"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(name)}" tabindex="-1"><div class="drawer-h"><div><h2>${esc(name)}</h2><div class="tags">${tags}</div></div><button class="icon-btn" data-act="close" aria-label="${esc(t('a.close'))}">${ico('x')}</button></div><div class="drawer-b">${parts.join('')}</div></aside>`
  }

  // ---------- janelas de confirmação ----------
  function planWarnings(plan) {
    const w = []
    const items = plan.items.filter((i) => i.status !== 'skip').map((i) => BY[i.id]).filter(Boolean)
    const no = items.filter((m) => verdict(m, pc()).k === 'no')
    const slow = items.filter((m) => verdict(m, pc()).k === 'slow')
    if (no.length) w.push(t('w.no', no.map((m) => tx(m, 'name')).join(', ')))
    if (slow.length) w.push(t('w.slow', slow.map((m) => tx(m, 'name')).join(', ')))
    const models = items.filter((m) => m.models)
    if (models.length) w.push(t('w.models', models.map((m) => tx(m, 'name')).join(', ')))
    const fresh = items.filter((m) => (m.gh?.estrelas || 0) < (CAT.limiteEstrelas || 500))
    if (fresh.length) w.push(t('w.new', fresh.map((m) => tx(m, 'name')).join(', ')))
    return w
  }
  function modalHTML() {
    const md = st.modal
    if (!md) return ''
    if (md.type === 'plan') {
      if (md.loading) return `<div class="modal"><div class="modal-box"><div class="modal-h"><h2><span class="spin"></span> ${t('plan.loading')}</h2></div></div></div>`
      const p = md.plan
      const active = p.items.filter((i) => i.status !== 'skip')
      const items = p.items.map((i) => {
        const m = BY[i.id]
        const icon = i.status === 'skip' ? `<span style="color:var(--no)">${ico('x')}</span>` : i.status === 'manual' ? `<span style="color:var(--slow)">${ico('hand')}</span>` : `<span style="color:var(--ok)">${ico('check')}</span>`
        const extra = i.status === 'skip' ? `<small>${esc(i.reason || t('plan.skip'))}</small>` : i.status === 'manual' ? `<small>${t('plan.manual')}</small>` : i.why ? `<small>${t('plan.why', esc(tx(BY[i.why], 'name')))}</small>` : ''
        return `<div>${icon}<b>${esc(tx(m, 'name') || i.name)}</b>${extra}</div>`
      }).join('')
      const pre = p.prereqs.length ? `<div><h4 style="margin:0 0 6px;font-size:12px;color:var(--faint);text-transform:uppercase;letter-spacing:.05em">${t('plan.prereqs')}</h4><div class="chips">${p.prereqs.map((x) => `<span class="chip" style="cursor:default" title="${esc(preInfo(x.id))}">${x.found === true ? ico('check') : x.found === false ? ico('x') : ico('info')}${esc(lab('prerequisitos', x.id))}${x.found === false ? ' · ' + t('plan.willInstall') : ''}</span>`).join('')}</div></div>` : ''
      const warns = planWarnings(p)
      const cmds = p.steps.filter((s) => s.k !== 'mkdir').map((s) => (s.k === 'header' ? '\n# ' + s.label : (s.k === 'note' ? 'i ' : s.k === 'open' ? '→ ' : s.k === 'copy' ? '(terminal) $ ' : '$ ') + stepText(s))).join('\n').trim()
      return `<div class="modal" data-act="modal-bg"><div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="plan-h"><div class="modal-h"><h2 id="plan-h">${t('plan.title', active.length)}</h2><p>${md.from === 'site' ? t('plan.fromSite') : md.from === 'link' ? t('plan.fromLink') : t('plan.sub', esc(p.base))}</p></div><div class="modal-b"><div class="plan-items">${items}</div>${pre}${warns.length ? `<div class="warns">${warns.map((w) => `<div>${ico('alert')}<span>${esc(w)}</span></div>`).join('')}</div>` : ''}<details class="cmds"><summary>${t('plan.cmds', p.steps.filter((s) => ['exec', 'shell', 'copy'].includes(s.k)).length)}</summary><pre>${esc(cmds)}</pre></details></div><div class="modal-f"><span class="legal">${t('plan.legal')}</span><button class="btn" data-act="modal-close">${t('a.cancel')}</button><button class="btn pri" data-act="plan-go" ${active.length ? '' : 'disabled'}>${t('a.installN', active.length)}</button></div></div></div>`
    }
    if (md.type === 'web') {
      const files = md.files || []
      return `<div class="modal" data-act="modal-bg"><div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="web-h" style="width:min(520px,100%)"><div class="modal-h"><h2 id="web-h">${t('web.dlgH')}</h2><p>${t('web.dlgSub', files.length)}</p></div><div class="modal-b"><div class="plan-items">${files.map((f) => `<div><span style="color:var(--ok)">${ico('check')}</span><b>${esc(f.name)}.zip</b><small>${esc(fmtSize(f.size))}</small></div>`).join('')}</div><ol class="web-steps">${[2, 3].map((n) => `<li>${t('web.step' + n)}</li>`).join('')}</ol></div><div class="modal-f">${files[0] ? `<button class="btn" data-act="show-file" data-path="${esc(files[0].file)}">${ico('folder')}${t('web.show')}</button>` : ''}${linkA('https://claude.ai', ico('ext') + t('web.openClaude'), 'btn')}<button class="btn pri" data-act="modal-close">${t('a.done')}</button></div></div></div>`
    }
    if (md.type === 'remove') {
      const e = st.entries.find((x) => x.key === md.key)
      if (!e) return ''
      return `<div class="modal" data-act="modal-bg"><div class="modal-box" role="dialog" aria-modal="true" style="width:min(480px,100%)"><div class="modal-h"><h2>${t('rm.title', esc(nameOf(e)))}</h2><p>${t('rm.' + e.source)}</p></div><div class="modal-f"><button class="btn" data-act="modal-close">${t('a.cancel')}</button><button class="btn pri" data-act="remove-go" data-key="${esc(e.key)}" style="background:var(--no);border-color:var(--no)">${t('a.remove')}</button></div></div></div>`
    }
    return ''
  }

  // ---------- desenho ----------
  let raf = 0
  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(() => ((raf = 0), render()))
  }
  let lastView = null
  function render() {
    if (!CAT) return
    document.documentElement.lang = EN() ? 'en' : 'pt-BR'
    const active = document.activeElement
    const focusId = active && active.id ? active.id : null
    const sel = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null
    paintSide()
    const [top, body] = VIEWS[st.view]
    $('#top').innerHTML = top()
    const v = $('#view')
    const keep = lastView === st.view ? v.scrollTop : 0
    const logs = {}
    v.querySelectorAll('pre.log').forEach((p) => (logs[p.dataset.log] = p.scrollHeight - p.scrollTop - p.clientHeight < 30 ? 'end' : p.scrollTop))
    v.innerHTML = body()
    v.scrollTop = keep
    v.querySelectorAll('pre.log').forEach((p) => (p.scrollTop = logs[p.dataset.log] === undefined || logs[p.dataset.log] === 'end' ? p.scrollHeight : logs[p.dataset.log]))
    lastView = st.view
    $('#drawer-root').innerHTML = drawerHTML()
    $('#modal-root').innerHTML = modalHTML()
    if (focusId) {
      const el = document.getElementById(focusId)
      if (el) {
        el.focus()
        if (sel && 'setSelectionRange' in el) try { el.setSelectionRange(sel[0], sel[1]) } catch {}
      }
    }
  }

  function toast(msg) {
    const el = document.createElement('div')
    el.className = 'toast'
    el.textContent = msg
    $('#toasts').appendChild(el)
    setTimeout(() => el.remove(), 4200)
  }

  // No automático quem decide é o sistema (prefers-color-scheme); claro ou escuro escolhidos marcam data-theme.
  let ownTheme = false
  function applyTheme() {
    const s = st.settings.theme || 'auto'
    const root = document.documentElement
    if (s === 'light' || s === 'dark') {
      root.dataset.theme = s
      ownTheme = true
    } else if (ownTheme) {
      delete root.dataset.theme
      ownTheme = false
    }
  }

  // ---------- ações ----------
  async function openPlan(ids, from) {
    ids = [...new Set(ids)].filter((id) => BY[id])
    if (!ids.length) return
    st.modal = { type: 'plan', ids, from, loading: true }
    render()
    try {
      const plan = await api.plan(ids)
      st.modal = { type: 'plan', ids, from, plan }
    } catch (err) {
      st.modal = null
      toast(t('err.plan'))
    }
    render()
  }

  async function act(el, ev) {
    const a = el.dataset.act
    const key = el.dataset.key
    switch (a) {
      case 'nav':
        st.view = el.dataset.v
        st.drawer = null
        if (st.view === 'usage' && !st.usage) api.usage(false).then((u) => ((st.usage = u), schedule()))
        if (st.view === 'pc' && !st.hw) api.hw(false).then((h) => ((st.hw = h), schedule()))
        break
      case 'entry':
        st.drawer = { key }
        loadDetails(key)
        break
      case 'item':
        st.drawer = { id: el.dataset.id }
        break
      case 'close':
        st.drawer = null
        break
      case 'f-status':
        st.f.status = el.dataset.v
        break
      case 'f-type':
        st.f.type = el.dataset.v
        break
      case 'd-cat':
        st.d.cat = el.dataset.v
        break
      case 'd-fits':
        st.d.fits = !st.d.fits
        break
      case 'p-tema':
        st.p.tema = el.dataset.v
        break
      case 'pre-help':
        if (st.preHelp.has(el.dataset.v)) st.preHelp.delete(el.dataset.v)
        else st.preHelp.add(el.dataset.v)
        break
      case 'u-days':
        st.usageDays = Number(el.dataset.v)
        break
      case 'u-refresh':
        st.progress.usage = { done: 0, total: 1 }
        api.usage(true).then((u) => ((st.usage = u), (st.progress.usage = null), schedule()))
        break
      case 'check':
        st.checking = true
        api.check().then(applyState, () => toast(t('err.check')))
        break
      case 'update':
        await api.update([key])
        toast(t('toast.queued'))
        break
      case 'update-all':
        await api.update(st.entries.filter((e) => statusOf(e) === 'atualizar' && e.can.update).map((e) => e.key))
        st.view = 'activity'
        break
      case 'toggle': {
        const e = st.entries.find((x) => x.key === key)
        if (!e || busyKeys().has(key)) return
        pending.add(key)
        render()
        await api.toggle(key, e.enabled === false)
        break
      }
      case 'disable-idle':
        for (const e of idleEntries()) await api.toggle(e.key, false)
        toast(t('toast.disabling'))
        break
      case 'remove':
        st.modal = { type: 'remove', key }
        break
      case 'remove-go':
        st.modal = null
        st.drawer = null
        await api.remove(key)
        toast(t('toast.queued'))
        break
      case 'install':
        await openPlan(el.dataset.ids.split(','), 'app')
        return
      case 'plan-go': {
        const ids = st.modal.ids
        st.modal = null
        st.drawer = null
        await api.install(ids)
        st.view = 'activity'
        break
      }
      case 'modal-close':
        if (st.modal?.from === 'site' || st.modal?.from === 'link') api.dismissRequest()
        st.modal = null
        break
      case 'modal-bg':
        if (ev.target === el) {
          st.modal = null
          break
        }
        return
      case 'mark':
        st.registry = await api.mark(el.dataset.id, true)
        toast(t('toast.marked'))
        break
      case 'job': {
        const id = el.dataset.id
        const isOpen = st.openJobs.has(id) || (!st.closedJobs.has(id) && (['running', 'queued', 'waiting'].includes(st.jobs.find((x) => x.id === id)?.state) || st.jobs[0]?.id === id))
        if (isOpen) {
          st.openJobs.delete(id)
          st.closedJobs.add(id)
        } else {
          st.closedJobs.delete(id)
          st.openJobs.add(id)
        }
        break
      }
      case 'cancel':
        await api.cancel(el.dataset.id)
        break
      case 'approve':
        await api.answer(el.dataset.id, el.dataset.sha)
        break
      case 'reject':
        await api.answer(el.dataset.id, null)
        break
      case 'clear-jobs':
        st.jobs = await api.clearJobs()
        break
      case 'copy':
        await api.copy(el.dataset.text)
        toast(t('toast.copied'))
        return
      case 'url':
        if (st.demo && el.tagName === 'A') return
        ev.preventDefault()
        api.open({ url: el.dataset.url })
        return
      case 'reveal':
        api.open({ path: el.dataset.path })
        return
      case 'show-file':
        api.open({ reveal: el.dataset.path })
        return
      case 'web-export': {
        const r = await api.webExport(key)
        if (r?.ok) {
          st.web = await api.webList()
          st.drawer = null
          st.modal = { type: 'web', files: r.files, folder: r.folder }
        } else toast(t(r?.code === 'grande' ? 'web.big' : 'web.noSkill', r?.name || ''))
        break
      }
      case 'web-forget':
        st.web = await api.webForget(key)
        toast(t('web.forgotten'))
        break
      case 'hw-refresh':
        st.hw = null
        render()
        st.hw = await api.hw(true)
        break
      case 'see-fits':
        st.view = 'discover'
        st.d.fits = true
        break
      case 'set-bool':
        await saveSettings({ [el.dataset.k]: !st.settings[el.dataset.k] })
        break
      case 'set-theme':
        await saveSettings({ theme: el.dataset.v })
        break
      case 'pick-base': {
        const p = await api.pickFolder()
        if (p) await saveSettings({ base: p })
        break
      }
      default:
        return
    }
    schedule()
  }

  async function saveSettings(patch) {
    const r = await api.settings(patch)
    st.settings = r.settings
    st.lang = r.lang
    st.bridgePort = r.bridgePort
    st.paths = r.paths || st.paths
    applyTheme()
  }

  async function loadDetails(key) {
    if (st.details[key] !== undefined) return
    st.details[key] = null
    try {
      st.details[key] = (await api.details(key)) || null
      schedule()
    } catch {}
  }

  function applyState(s) {
    if (!s) return
    st.entries = s.entries || []
    st.statuses = s.statuses || {}
    st.checking = !!s.checking
    st.lastCheck = s.lastCheck || st.lastCheck
    st.claudeCli = s.claudeCli
    st.scannedAt = s.scannedAt
    if (!st.checking) st.progress.check = null
    schedule()
  }

  // ---------- eventos ----------
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]')
    if (!el || el.disabled) return
    if (el.tagName === 'A' && !(st.demo && el.dataset.act === 'url')) ev.preventDefault()
    ev.stopPropagation()
    act(el, ev)
  })
  document.addEventListener('input', (ev) => {
    const el = ev.target
    const k = el.dataset && el.dataset.input
    if (!k) return
    if (k === 'f-q') st.f.q = el.value
    else if (k === 'd-q') st.d.q = el.value
    else if (k === 'd-kind') st.d.kind = el.value
    else if (k === 'set-lang') return saveSettings({ lang: el.value }).then(schedule)
    schedule()
  })
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      if (st.modal) st.modal = null
      else if (st.drawer) st.drawer = null
      else return
      schedule()
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'f') {
      const s = $('#view input[type=search]')
      if (s) {
        ev.preventDefault()
        s.focus()
      }
    }
  })

  // ---------- início ----------
  async function boot() {
    if (!api) {
      document.body.textContent = 'Specialist Agent: ponte indisponível.'
      return
    }
    const b = await api.boot()
    setCatalog(b.catalog)
    Object.assign(st, { version: b.version, os: b.os, lang: b.lang, autoLang: b.autoLang, settings: b.settings, feed: b.feed || {}, registry: b.registry, hw: b.hw, usage: b.usage, jobs: b.jobs || [], bridgePort: b.bridgePort, paths: b.paths || {} })
    document.documentElement.dataset.os = b.demo ? 'web' : b.os
    applyTheme()
    applyState(b.state)
    if (api.webList) api.webList().then((w) => ((st.web = w || []), schedule())).catch(() => {})
    api.on('state', applyState)
    api.on('job', (j) => {
      const i = st.jobs.findIndex((x) => x.id === j.id)
      if (i >= 0) st.jobs[i] = j
      else st.jobs.unshift(j)
      if (j.state === 'waiting') st.openJobs.add(j.id)
      if (['done', 'error'].includes(j.state) && !toasted.has(j.id) && i >= 0) {
        toasted.add(j.id)
        toast(t(j.state === 'done' ? 'toast.done' : 'toast.error', j.title))
      }
      j.targets.forEach((k) => pending.delete(k))
      schedule()
    })
    api.on('progress', (p) => {
      st.progress[p.kind] = p
      schedule()
    })
    api.on('hw', (h) => ((st.hw = h), schedule()))
    api.on('usage', (u) => ((st.usage = u), (st.progress.usage = null), schedule()))
    api.on('catalog', (c) => (setCatalog(c), schedule()))
    api.on('feed', (f) => ((st.feed = f || {}), schedule()))
    api.on('request', (r) => openPlan(r.ids, r.from))
    render()
    if (b.request && b.request.ids?.length) openPlan(b.request.ids, b.request.from)
  }
  boot()
})()
