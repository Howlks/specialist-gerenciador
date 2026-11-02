'use strict'
// Modo demonstração: a mesma janela, com dados de exemplo, para a prévia no navegador.
// No app de verdade quem responde é o window.sa (preload); este arquivo não é usado.
window.SA_DEMO = function () {
  const cat = window.SA_CATALOG
  if (!cat) return null
  const BY = Object.fromEntries(cat.itens.map((m) => [m.id, m]))
  const BR = ['America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia', 'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe', 'America/Noronha']
  let tz = ''
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {}
  const autoLang = (navigator.languages || [navigator.language]).some((l) => /^pt\b/i.test(l)) || BR.includes(tz) ? 'pt' : 'en'
  const os = /Mac/.test(navigator.platform || navigator.userAgent) ? 'mac' : /Win/.test(navigator.platform || navigator.userAgent) ? 'win' : 'linux'
  const settings = { lang: 'auto', theme: 'auto', base: '', autoCheck: true, bridge: true, notify: true, lastCheck: new Date(Date.now() - 2 * 3600e3).toISOString() }
  const home = os === 'win' ? 'C:\\Users\\voce' : os === 'mac' ? '/Users/voce' : '/home/voce'
  const sep = os === 'win' ? '\\' : '/'
  const paths = { base: home + sep + 'SpecialistAgent', claudeDir: home + sep + '.claude', home }
  const L = {}
  const emit = (ev, data) => (L[ev] || []).forEach((f) => f(data))
  const ago = (d) => new Date(Date.now() - d * 864e5).toISOString()

  const P = (id, item, o) => ({ key: 'plugin:' + id, source: 'plugin', id, itemId: item, kind: BY[item]?.kind || 'plugin', name: BY[item]?.name || id, enabled: true, scope: 'user', marketplace: id.split('@')[1], path: paths.claudeDir + sep + 'plugins' + sep + 'cache' + sep + id.split('@')[1], can: { toggle: true, update: true, remove: true, open: true }, inventory: { skills: [], commands: [], agents: [], mcp: [] }, ...o })
  const entries = [
    P('superpowers@claude-plugins-official', 'superpowers', { version: '6.3.1', installedAt: ago(41), updatedAt: ago(41), inventory: { skills: ['brainstorming', 'test-driven-development', 'systematic-debugging', 'writing-plans', 'executing-plans'], commands: ['brainstorm', 'write-plan'], agents: ['code-reviewer'], mcp: [] } }),
    P('ui-ux-pro-max@ui-ux-pro-max-skill', 'ui-ux-pro-max', { version: '2.5.0', installedAt: ago(20), inventory: { skills: ['ui-ux-pro-max'], commands: [], agents: [], mcp: [] } }),
    P('frontend-design@claude-plugins-official', 'frontend-design', { version: '1.1.1', installedAt: ago(60), inventory: { skills: ['frontend-design'], commands: [], agents: [], mcp: [] } }),
    P('document-skills@anthropic-agent-skills', 'anthropic-skills', { name: (BY['anthropic-skills']?.name || 'Anthropic') + ' · document-skills', version: '1.0.0', installedAt: ago(75), inventory: { skills: ['pdf', 'docx', 'xlsx', 'pptx'], commands: [], agents: [], mcp: [] } }),
    P('example-skills@anthropic-agent-skills', 'anthropic-skills', { name: (BY['anthropic-skills']?.name || 'Anthropic') + ' · example-skills', version: '1.0.0', installedAt: ago(75), inventory: { skills: ['algorithmic-art', 'canvas-design', 'slack-gif-creator', 'theme-factory', 'web-artifacts-builder'], commands: [], agents: [], mcp: [] } }),
    P('claude-hud@claude-hud', 'claude-hud', { version: '0.13.0', installedAt: ago(33) }),
    P('savvy-progress@claude-kit', 'savvy-progress', { version: '1.2.0', enabled: false, installedAt: ago(12) }),
    P('skins@hellosverre-mods', 'claude-skins', { version: '0.4.1', installedAt: ago(9) }),
    { key: 'skill:emil-design-eng', source: 'skill', id: 'emil-design-eng', itemId: 'emil', kind: 'skill', name: BY.emil?.name || 'emil-design-eng', enabled: true, path: paths.claudeDir + sep + 'skills' + sep + 'emil-design-eng', tokens: 64, can: { toggle: true, update: false, remove: true, open: true } },
    { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: BY.roblox?.name || 'roblox-game', enabled: true, commit: '9f2c1ab', remote: 'https://github.com/brockmartin/roblox-game-skill', path: paths.claudeDir + sep + 'skills' + sep + 'roblox-game', tokens: 58, can: { toggle: true, update: true, remove: true, open: true } },
    { key: 'skill:commit-helper', source: 'skill', id: 'commit-helper', itemId: null, kind: 'skill', name: 'commit-helper', description: 'Writes commit messages in the team style.', enabled: true, path: paths.claudeDir + sep + 'skills' + sep + 'commit-helper', tokens: 41, can: { toggle: true, update: false, remove: true, open: true } },
    { key: 'mcp:playwright', source: 'mcp', id: 'playwright', itemId: 'playwright-mcp', kind: 'mcp', name: BY['playwright-mcp']?.name || 'Playwright', enabled: true, version: 'latest', transport: 'stdio', description: 'npx @playwright/mcp@latest', alwaysLatest: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'mcp:supabase', source: 'mcp', id: 'supabase', itemId: 'supabase-mcp', kind: 'mcp', name: BY['supabase-mcp']?.name || 'Supabase', enabled: true, transport: 'http', description: 'https://mcp.supabase.com/mcp', alwaysLatest: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'folder:open-webui', source: 'folder', id: 'open-webui', itemId: 'open-webui', kind: 'app', name: BY['open-webui']?.name || 'Open WebUI', enabled: null, path: paths.base + sep + 'open-webui', venv: true, can: { toggle: false, update: true, remove: true, open: true } },
    { key: 'program:ollama', source: 'program', id: 'ollama', itemId: 'ollama', kind: 'app', name: BY.ollama?.name || 'Ollama', enabled: null, path: os === 'win' ? 'C:\\Users\\voce\\AppData\\Local\\Programs\\Ollama\\ollama.exe' : '/usr/local/bin/ollama', can: { toggle: false, update: true, remove: false, open: true } },
    { key: 'program:yt-dlp', source: 'program', id: 'yt-dlp', itemId: 'yt-dlp', kind: 'cli', name: BY['yt-dlp']?.name || 'yt-dlp', enabled: null, version: '2026.10.22', can: { toggle: false, update: true, remove: false, open: false } },
  ].filter((e) => !e.itemId || BY[e.itemId])
  const checkedAt = settings.lastCheck
  const statuses = {
    'plugin:superpowers@claude-plugins-official': { status: 'atualizar', latest: '6.4.2', checkedAt },
    'plugin:claude-hud@claude-hud': { status: 'atualizar', latest: '0.14.2', checkedAt },
    'skill:roblox-game': { status: 'parado', checkedAt },
    'skill:commit-helper': { status: 'desconhecido', checkedAt },
    'folder:open-webui': { status: 'atualizar', latest: '0.7.4', checkedAt },
    'program:ollama': { status: 'desconhecido', checkedAt },
  }
  for (const e of entries) if (!statuses[e.key]) statuses[e.key] = { status: 'atualizado', checkedAt }

  // Uso de exemplo: 90 dias gerados com números fixos para a prévia não mudar a cada abertura.
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const RATE = { 'skill:superpowers:brainstorming': 0.5, 'skill:superpowers:systematic-debugging': 0.38, 'skill:superpowers:test-driven-development': 0.3, 'skill:superpowers:writing-plans': 0.27, 'skill:ui-ux-pro-max': 0.55, 'skill:frontend-design:frontend-design': 0.7, 'skill:pdf': 0.2, 'skill:docx': 0.1, 'skill:emil-design-eng': 0.14, 'skill:commit-helper': 0.42, 'mcp:playwright': 0.9, 'agent:Explore': 0.85, 'agent:general-purpose': 0.45, 'agent:Plan': 0.18, 'agent:superpowers:code-reviewer': 0.2 }
  const day = (n) => {
    const d = new Date(Date.now() - n * 864e5)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  const events = {}
  for (let n = 0; n < 90; n++) {
    const wk = new Date(Date.now() - n * 864e5).getDay()
    const busy = wk === 0 || wk === 6 ? 0.35 : 1
    for (const [k, r] of Object.entries(RATE)) {
      const c = Math.floor(rnd() * 3 * r * busy + (rnd() < r * busy ? 1 : 0))
      if (c) (events[day(n)] = events[day(n)] || {})[k] = c
    }
  }
  const totals = (days) => {
    const from = day(days - 1)
    const count = {}
    const last = {}
    const perDay = {}
    for (const [d, keys] of Object.entries(events)) {
      for (const [k, n] of Object.entries(keys)) {
        if (!last[k] || d > last[k]) last[k] = d
        if (d < from) continue
        count[k] = (count[k] || 0) + n
        perDay[d] = (perDay[d] || 0) + n
      }
    }
    return { days, from, count, last, perDay, files: 38, updatedAt: new Date().toISOString() }
  }
  const usage = { 7: totals(7), 30: totals(30), 90: totals(90) }
  const hw = os === 'mac'
    ? { pc: { os, brand: 'apple', vram: null, ram: 16, name: 'Apple M2', source: 'system_profiler' }, prereqs: { git: true, uv: true, node: true, ffmpeg: false, espeak: false, docker: false, claude: true } }
    : { pc: { os, brand: 'nvidia', vram: 8, ram: 32, name: 'NVIDIA GeForce RTX 4060', source: 'nvidia-smi' }, prereqs: { git: true, uv: true, node: true, ffmpeg: false, espeak: false, docker: false, claude: true } }
  const feed = {
    versao: 1,
    patrocinios: [{ nome: autoLang === 'en' ? 'Your brand here' : 'Sua marca aqui', url: 'https://specialistagent.com.br', texto: 'Exemplo de anúncio. Este espaço é vendido por mês.', textoEn: 'Sample ad. This space is sold monthly.' }],
    afiliados: { aviso: 'Link de afiliado: o Specialist Agent pode ganhar uma comissão, sem custo extra para você.', avisoEn: 'Affiliate link: Specialist Agent may earn a commission at no extra cost to you.', nuvem: { nome: 'RunPod', url: 'https://www.runpod.io' } },
    pro: { nome: 'Specialist Agent Pro', proUrl: 'https://specialistagent.com.br', proPreco: '' },
    apoio: {},
  }
  const registry = { versao: 1, items: {} }
  let jobs = []
  let n = 0
  let web = []
  const state = () => ({ entries, statuses, scannedAt: new Date().toISOString(), claudeCli: true, checking: false, lastCheck: settings.lastCheck })

  // Passos de exemplo a partir do catálogo, para o plano parecer o de verdade.
  function stepsFor(m) {
    const i = m.i
    const s = []
    if (i.t === 'cmd') i.c.forEach((c) => s.push({ k: 'shell', cmd: c }))
    else if (i.t === 'one') s.push({ k: 'shell', cmd: os === 'win' ? i.win : i.mac })
    else if (i.t === 'pip') s.push({ k: 'exec', file: 'uv', args: ['venv', '--python', '3.11'] }, { k: 'shell', cmd: 'uv pip install --torch-backend=auto ' + i.pkgs })
    else if (i.t === 'repo') s.push({ k: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url, i.dir] }, ...(i.all || []).map((c) => ({ k: 'shell', cmd: c })))
    else if (i.t === 'skilldir') s.push({ k: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url, '~/.claude/skills/' + i.dir] })
    else if (i.t === 'open') s.push({ k: 'open', url: os === 'win' ? i.win || i.mac : i.mac || i.win }, { k: 'note', text: (autoLang === 'en' && m.en?.msg) || i.msg || '' })
    else s.push({ k: 'note', text: (autoLang === 'en' && m.en?.msg) || i.msg || '' })
    return s
  }
  function plan(ids) {
    const items = ids.filter((id) => BY[id]).map((id) => ({ id, name: BY[id].name, status: ['open', 'info'].includes(BY[id].i.t) ? 'manual' : BY[id].os && BY[id].os[os] === 0 ? 'skip' : 'install', reason: null, why: null }))
    const need = new Set()
    items.forEach((i) => (BY[i.id].need || []).forEach((x) => need.add(x)))
    const steps = [{ k: 'mkdir', path: paths.base }]
    items.filter((i) => i.status !== 'skip').forEach((i) => steps.push({ k: 'header', itemId: i.id, label: BY[i.id].name }, ...stepsFor(BY[i.id]).map((s) => ({ ...s, itemId: i.id }))))
    return { items, prereqs: [...need].map((id) => ({ id, label: cat.prerequisitos[id] || id, found: hw.prereqs[id] ?? null })), steps, base: paths.base, torch: 'cuda' }
  }

  // Tarefa simulada: os passos andam sozinhos e o log aparece aos poucos.
  function job(kind, title, steps, targets, after) {
    const j = { id: 'd' + ++n, kind, title, targets, state: 'queued', createdAt: new Date().toISOString(), startedAt: null, endedAt: null, steps: steps.map((s) => ({ ...s, state: 'queued' })), log: [], results: {} }
    jobs.unshift(j)
    emit('job', j)
    let i = 0
    const tick = () => {
      if (j.state === 'canceled') return
      j.state = 'running'
      j.startedAt = j.startedAt || new Date().toISOString()
      const s = j.steps[i]
      if (!s) {
        j.state = j.steps.some((x) => x.state === 'manual') ? 'manual' : 'done'
        j.endedAt = new Date().toISOString()
        if (after) after(j)
        emit('job', j)
        emit('state', state())
        return
      }
      if (s.k === 'header') {
        s.state = 'ok'
        j.results[s.itemId || s.key] = 'ok'
      } else if (s.k === 'note' || s.k === 'open' || s.k === 'copy') {
        s.state = 'manual'
        if (s.itemId) j.results[s.itemId] = 'manual'
      } else {
        s.state = 'ok'
        const cmd = s.k === 'shell' ? s.cmd : s.k === 'exec' ? [s.file, ...s.args].join(' ') : s.label || ''
        if (cmd) j.log.push('$ ' + cmd)
        j.log.push(autoLang === 'en' ? '  ✓ done' : '  ✓ pronto')
      }
      i++
      emit('job', { ...j, steps: j.steps.map((x) => ({ ...x })), log: [...j.log] })
      setTimeout(tick, 650)
    }
    setTimeout(tick, 400)
    return j
  }
  const find = (key) => entries.find((e) => e.key === key)

  return {
    boot: async () => ({ version: '1.0.0', os, demo: true, lang: settings.lang === 'auto' ? autoLang : settings.lang, autoLang, settings, catalog: cat, feed, registry, state: state(), hw, usage, jobs, bridgePort: 47821, paths, request: null }),
    scan: async () => state(),
    check: async () => {
      const keys = entries.map((e) => e.key)
      for (let k = 1; k <= keys.length; k += 3) {
        emit('progress', { kind: 'check', done: Math.min(k, keys.length), total: keys.length })
        await new Promise((r) => setTimeout(r, 120))
      }
      settings.lastCheck = new Date().toISOString()
      return state()
    },
    plan: async (ids) => plan(ids),
    install: async (ids) => {
      const p = plan(ids)
      return job('install', autoLang === 'en' ? `Install ${p.items.length} item${p.items.length === 1 ? '' : 's'}` : `Instalar ${p.items.length} ${p.items.length === 1 ? 'item' : 'itens'}`, p.steps, ids, (j) => {
        for (const i of p.items) {
          if (i.status === 'skip' || entries.some((e) => e.itemId === i.id)) continue
          const m = BY[i.id]
          const e = { key: 'demo:' + i.id, source: m.kind === 'mcp' ? 'mcp' : m.kind === 'skill' ? 'skill' : ['plugin', 'mod'].includes(m.kind) ? 'plugin' : 'program', id: i.id, itemId: i.id, kind: m.kind, name: m.name, enabled: ['plugin', 'mod', 'skill', 'mcp'].includes(m.kind) ? true : null, installedAt: new Date().toISOString(), inventory: { skills: [], commands: [], agents: [], mcp: [] }, can: { toggle: ['plugin', 'mod', 'skill', 'mcp'].includes(m.kind), update: true, remove: true, open: false } }
          entries.push(e)
          statuses[e.key] = { status: 'atualizado', checkedAt: new Date().toISOString() }
        }
      })
    },
    update: async (keys) => {
      const list = keys.map(find).filter(Boolean)
      const steps = list.flatMap((e) => [{ k: 'header', key: e.key, label: e.name }, { k: 'exec', file: e.source === 'plugin' ? 'claude' : 'git', args: e.source === 'plugin' ? ['plugin', 'update', e.id] : ['pull', '--ff-only'] }])
      return job('update', list.length === 1 ? (autoLang === 'en' ? 'Update ' : 'Atualizar ') + list[0].name : (autoLang === 'en' ? `Update ${list.length} items` : `Atualizar ${list.length} itens`), steps, keys, () => {
        for (const e of list) {
          if (statuses[e.key]?.latest) e.version = statuses[e.key].latest
          statuses[e.key] = { status: 'atualizado', checkedAt: new Date().toISOString() }
        }
      })
    },
    toggle: async (key, on) => {
      const e = find(key)
      if (!e) return null
      return job(on ? 'enable' : 'disable', (on ? (autoLang === 'en' ? 'Enable ' : 'Ativar ') : autoLang === 'en' ? 'Disable ' : 'Desativar ') + e.name, [{ k: 'header', key, label: e.name }, { k: 'exec', file: 'claude', args: ['plugin', on ? 'enable' : 'disable', e.id] }], [key], () => (e.enabled = !!on))
    },
    remove: async (key) => {
      const e = find(key)
      if (!e) return null
      return job('remove', (autoLang === 'en' ? 'Remove ' : 'Remover ') + e.name, [{ k: 'header', key, label: e.name }, { k: 'exec', file: 'claude', args: ['plugin', 'uninstall', e.id] }], [key], () => {
        const i = entries.indexOf(e)
        if (i >= 0) entries.splice(i, 1)
      })
    },
    cancel: async (id) => {
      const j = jobs.find((x) => x.id === id)
      if (j) {
        j.state = 'canceled'
        emit('job', j)
      }
      return true
    },
    answer: async () => true,
    clearJobs: async () => (jobs = jobs.filter((j) => ['queued', 'running', 'waiting'].includes(j.state))),
    usage: async () => usage,
    hw: async () => hw,
    details: async (key) => {
      const e = find(key)
      return e && e.source === 'plugin' ? { tokens: 180 + (e.inventory?.skills?.length || 0) * 95 } : e?.tokens ? { tokens: e.tokens } : null
    },
    settings: async (patch) => {
      Object.assign(settings, patch)
      return { settings, lang: settings.lang === 'auto' ? autoLang : settings.lang, bridgePort: settings.bridge ? 47821 : null, paths }
    },
    mark: async (id, on) => {
      if (on) registry.items[id] = { at: new Date().toISOString(), via: 'mark' }
      else delete registry.items[id]
      if (on && BY[id] && !entries.some((e) => e.itemId === id)) entries.push({ key: 'manual:' + id, source: 'manual', id, itemId: id, kind: BY[id].kind, name: BY[id].name, enabled: null, marked: true, can: { toggle: false, update: false, remove: true, open: false } })
      emit('state', state())
      return registry
    },
    open: async (t) => {
      if (t && t.url && /^https?:/.test(t.url)) window.open(t.url, '_blank', 'noopener')
      return true
    },
    copy: async (text) => {
      try {
        await navigator.clipboard.writeText(text)
      } catch {}
      return true
    },
    pickFolder: async () => null,
    decode: async () => null,
    dismissRequest: async () => null,
    // "Na web" na demonstração: guarda só na memória, sem arquivo de verdade
    webList: async () => web.slice(),
    webExport: async (key) => {
      const e = entries.find((x) => x.key === key)
      const names = !e ? [] : e.source === 'skill' ? [e.id] : e.source === 'plugin' ? e.inventory?.skills || [] : []
      if (!names.length) return { ok: false, code: 'sem-skill' }
      const folder = paths.base + sep + 'Para a web'
      const files = names.map((n) => ({ name: n, file: folder + sep + n + '.zip', size: 4096 + n.length * 911 }))
      web = [{ key, name: e.name, itemId: e.itemId || null, files, at: new Date().toISOString() }, ...web.filter((w) => w.key !== key)]
      return { ok: true, files, folder }
    },
    webForget: async (key) => ((web = web.filter((w) => w.key !== key)), web.slice()),
    on(ev, fn) {
      ;(L[ev] = L[ev] || []).push(fn)
      return () => (L[ev] = (L[ev] || []).filter((f) => f !== fn))
    },
  }
}
