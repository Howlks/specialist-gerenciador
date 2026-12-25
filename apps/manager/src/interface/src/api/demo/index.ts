// Demo mode: the same window, with sample data, for the browser preview, screenshots and tests.
// In the real app the local agent answers, through the HTTP API (api/http.ts); this file is not even in the app build.
import { normalizeCatalog } from '@specialist-agent/core/catalog'
import { applyOverrides } from '@specialist-agent/core/hardware'
import type { Limits } from '@specialist-agent/core/sandbox'
import catalogJson from '@repo/catalog/catalog.json'
import desktopPkg from '@repo/apps/manager/package.json'
import type { SaApi, SaEvent, SaEvents } from '../../../../shared/api'
import { noUpdates, policyInfo } from '../../../../shared/policy'
import { withRules } from '../../../../shared/rule-plan'
import { type AccountState, type AgentSource, type AppUpdateState, CLAUDE_CODE_MIN, type ClaudeCodeState, type Entry, type InstallAi, type Lang, type Registry, type ScanState, type WebRecord } from '../../../../shared/types'
import { type Catalog, entryName } from '../../../../shared/catalog'
import { AI_LABEL, isInAi, isOtherAi } from '../../state/derived'
import { createDemoAccount } from './account'
import { DEMO_TRENDING, browserLang, browserOS, demoAgentFiles, demoCommunity, demoEntries, demoFeed, demoHardware, demoPaths, demoPluginTokens, demoSettings, demoStatuses, demoUsage } from './data'
import { createDemoJobs, demoPlan, withLimits } from './jobs'
import { createDemoHooks } from './hooks'
import { demoProfiles } from './profiles'
import { demoAnalysis } from './analysis'
import { demoGit } from './git'
import { demoRules } from './rules'
import { demoSecurityReport } from './security-report'
import { demoSkill } from './skill'
import { DEMO_POLICY, DEMO_PRIVATE, NO_POLICY, addDemoPrivate, demoPolicyCheck } from './team'
import { demoChangelog, demoPrevious, demoRelease, demoReleasedCommit } from './versions'

const MANAGED = ['plugin', 'mod', 'skill', 'mcp']
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Scenarios for the screenshots: ?scenario=account,update,clean,first-run,claude-old,claude-perm,team,profile-request (clean: no affiliate; first-run: the first read and check; claude-old: an out-of-date Claude Code; claude-perm: and a failed update; team: a private catalog and a policy; profile-request: the terminal asks to apply the web profile) */
const scenario = (name: string) => new URLSearchParams(location.search).get('scenario')?.split(',').includes(name) ?? false
/** Version offered in the `update` scenario: the next minor of the app version, always higher than it. */
const nextVersion = (v: string) => {
  const [maj = 0, min = 0] = v.split(/[.-]/).map(Number)
  return `${maj}.${min + 1}.0`
}

export function createDemoApi(): SaApi {
  const cat = normalizeCatalog(structuredClone(catalogJson) as unknown as Catalog) as Catalog
  // Sample weekly gains, so "Em alta esta semana" shows (community.md R13).
  for (const m of cat.items) if (DEMO_TRENDING[m.id] != null) m.trending = DEMO_TRENDING[m.id]
  const team = scenario('team')
  if (team) addDemoPrivate(cat)
  const byId = Object.fromEntries(cat.items.map((m) => [m.id, m]))
  const policy = team ? DEMO_POLICY : NO_POLICY
  const mayChange = (change: Parameters<typeof demoPolicyCheck>[0]) => demoPolicyCheck(change, byId, policy)
  const linked = (list: readonly (Entry | undefined)[]) => list.flatMap((e) => (e?.itemId ? [e.itemId] : []))
  // A released commit with its change summary, so the update and "O que mudou" show them (security-phase-2 R3).
  demoRelease(byId)
  const autoLang: Lang = browserLang()
  const os = browserOS()
  const settings = demoSettings()
  const paths = demoPaths(os)
  const lang = () => (settings.lang === 'auto' ? autoLang : settings.lang)
  const listeners: { [E in SaEvent]?: ((d: SaEvents[E]) => void)[] } = {}
  const emit = <E extends SaEvent>(ev: E, data: SaEvents[E]) => (listeners[ev] || []).forEach((f) => f(data))
  const entries: Entry[] = demoEntries(byId, os, paths)
  const statuses = demoStatuses(entries, settings.lastCheck || '')
  const usage = demoUsage()
  const agentFiles = demoAgentFiles(paths)
  let trash = { items: 3, bytes: 18_400_000 }
  const hw = demoHardware(os)
  // The GPU entered in My PC on top of the sample one, as the agent does.
  const withGpu = () => (settings.reportedGpu && hw.pc ? { ...hw, pc: applyOverrides(hw.pc, settings.reportedGpu) } : hw)
  const registry: Registry = { version: 1, items: {} }
  let web: WebRecord[] = []
  const webView = (): WebRecord[] => web.map((w) => ({ ...w, files: w.files.map((f) => ({ ...f, state: f.sentAt ? ('sent' as const) : ('new' as const) })) }))
  let update: AppUpdateState = scenario('update') ? { status: 'ready', version: nextVersion(desktopPkg.version), percent: 100, manual: false } : { status: 'idle', version: null, percent: null, manual: false }
  const previous = demoPrevious(entries)
  const ignored: Record<string, string> = {}
  const withIgnored = () => Object.fromEntries(Object.entries(statuses).map(([k, s]) => [k, ignored[k] && s.status === 'update' && s.latest === ignored[k] ? { ...s, status: 'current' as const, ignored: ignored[k] } : s]))
  // `first-run` scenario: the window opens before the first read and the first check (the loading panels of Installed).
  let phase: 'reading' | 'checking' | 'ready' = scenario('first-run') ? 'reading' : 'ready'
  // The Claude Code of the demo: up to date, or out of date with the `claude-old` scenario (and a permission error with
  // `claude-perm`). The Update Claude job is a fake: nothing runs (claude-code-version.md R13).
  const claudeDir = os === 'win' ? 'C:\\Program Files\\nodejs' : '/usr/local/bin'
  const claudeAt = () => new Date().toISOString()
  let claudeCode: ClaudeCodeState = scenario('claude-old')
    ? { version: '2.1.29', outdated: true, dir: claudeDir, result: scenario('claude-perm') ? { kind: 'permission', version: '2.1.29', at: claudeAt() } : null }
    : { version: CLAUDE_CODE_MIN, outdated: false, dir: claudeDir, result: null }
  const claudeUpdated = () => (claudeCode = { version: CLAUDE_CODE_MIN, outdated: false, dir: claudeDir, result: { kind: 'updated', version: CLAUDE_CODE_MIN, at: claudeAt() } })
  const state = (): ScanState => {
    if (phase === 'reading') return { entries: [], statuses: {}, previous: {}, scannedAt: null, claudeCli: null, checking: false, lastCheck: null, claudeCode }
    const s: ScanState = { entries: [...entries], statuses: withIgnored(), previous: { ...previous }, scannedAt: new Date().toISOString(), claudeCli: true, checking: false, lastCheck: settings.lastCheck, claudeCode, privateCatalog: team ? DEMO_PRIVATE : null, policy: policyInfo(policy, byId, entries, (f) => f), noUpdate: noUpdates(entries, statuses, byId, policy) }
    return phase === 'checking' ? { ...s, statuses: {}, checking: true, lastCheck: null } : s
  }
  let loading: Promise<void> | null = null
  async function firstRun() {
    await wait(3000)
    phase = 'checking'
    emit('state', state())
    for (let k = 0; k <= entries.length; k++) {
      emit('progress', { kind: 'check', done: k, total: entries.length })
      await wait(700)
    }
    phase = 'ready'
    emit('state', state())
  }
  const jobs = createDemoJobs((j) => emit('job', j), lang)
  const account = createDemoAccount((a: AccountState) => emit('account', a), () => entries, scenario('account'))
  const find = (key: string) => entries.find((e) => e.key === key)
  const en = () => lang() === 'en'
  /** The name in the language of the window, as the agent writes it in a job. */
  const said = (e: Entry): Entry => ({ ...e, name: entryName(e, byId, lang()) })
  const hooks = createDemoHooks()
  const done = (fn: () => void) => () => {
    fn()
    emit('state', state())
  }

  const rules = demoRules({ textOf: (id) => { const m = byId[id]; return m?.i.t === 'rulefile' ? (lang() === 'en' && m.en?.what) || m.what : null }, en: () => lang() === 'en', run: async (kind, title, target, fn) => jobs.run(kind, title, [{ k: 'header', key: target, label: title }, { k: 'fn', label: title }], [target], done(fn)) })
  const planned = async (ids: string[], ai: InstallAi = 'claude', limits?: Limits, by?: typeof policy) => {
    const p = withLimits(demoPlan(ids, cat, byId, os, lang(), paths.base, hw, ai, by), byId, os, lang(), desktopPkg.version, limits)
    const list = p.items.filter((i) => i.status !== 'skip' && byId[i.id]!.i.t === 'rulefile').map((i) => i.id)
    return list.length ? withRules(p, await rules.inPlan(list, ai), ai, rules.step) : p
  }

  return {
    boot: async () => {
      if (phase === 'reading' && !loading) loading = firstRun()
      return { version: desktopPkg.version, os, demo: true, lang: lang(), autoLang, settings, catalog: cat, feed: scenario('clean') ? { ...demoFeed(lang()), affiliates: {} } : demoFeed(lang()), community: demoCommunity(), registry, state: state(), hw, usage, jobs: jobs.list(), paths, request: null, update, account: account.get() }
    },
    scan: async () => state(),
    check: async () => {
      for (let k = 1; k <= entries.length; k += 3) {
        emit('progress', { kind: 'check', done: Math.min(k, entries.length), total: entries.length })
        await wait(120)
      }
      settings.lastCheck = new Date().toISOString()
      return state()
    },
    plan: async (ids, ai, limits) => planned(ids, ai, limits, policy),
    install: async (ids, _warningsRead, _fingerprint, _from, ai = 'claude', limits) => {
      mayChange({ enable: ids })
      const p = await planned(ids, ai, limits)
      const n = p.items.filter((i) => i.status !== 'skip').length
      const where = ai === 'claude' ? '' : (en() ? ' in ' : ' no ') + AI_LABEL[ai]
      const title = (en() ? `Install ${n} item${n === 1 ? '' : 's'}` : `Instalar ${n} ${n === 1 ? 'item' : 'itens'}`) + where
      return jobs.run('install', title, p.steps, ids, done(() => {
        rules.write(p.rules ?? [], ai)
        for (const i of p.items) {
          if (byId[i.id]!.i.t === 'rulefile') continue
          // An item that is only in another AI still gets its entry in the one it was installed in (manage-cursor-and-codex.md R17).
          if (i.status === 'skip' || entries.some((e) => e.itemId === i.id && isInAi(e, ai))) continue
          const m = byId[i.id]!
          if (i.ai && i.ai !== 'claude') {
            const e: Entry = { key: `${ai}:${m.kind}:${i.id}`, source: m.kind === 'mcp' ? 'mcp' : 'skill', id: i.id, ai: i.ai, itemId: i.id, kind: m.kind, name: m.name, enabled: true, scope: 'user', tokens: m.tok || 60, ...(m.kind === 'mcp' ? { tokensEstimated: true } : {}), can: { toggle: true, update: false, remove: true, open: false } }
            entries.push(e)
            statuses[e.key] = { status: 'current', checkedAt: new Date().toISOString() }
            continue
          }
          const managed = MANAGED.includes(m.kind)
          const source = m.kind === 'mcp' ? 'mcp' : m.kind === 'skill' ? 'skill' : managed ? 'plugin' : 'program'
          const e: Entry = { key: 'demo:' + i.id, source, id: i.id, itemId: i.id, kind: m.kind, name: m.name, enabled: managed ? true : null, installedAt: new Date().toISOString(), inventory: { skills: [], commands: [], agents: [], mcp: [] }, can: { toggle: managed, update: true, remove: true, open: false } }
          entries.push(e)
          statuses[e.key] = { status: 'current', checkedAt: new Date().toISOString() }
        }
        account.refresh()
      }))
    },
    update: async (keys) => {
      const list = keys.map(find).filter((e): e is Entry => !!e)
      mayChange({ enable: linked(list) })
      // Like the agent: an item with a released commit fetches and checks it out; the others pull (install-update-toggle-remove.md R6).
      const released = (e: Entry) => demoReleasedCommit(e, e.itemId ? byId[e.itemId] : undefined)
      const getCode = (e: Entry, c: string | null) => (c ? [{ k: 'exec' as const, file: 'git', args: ['fetch', '--depth', '1', 'origin', c], cwd: e.path }, { k: 'exec' as const, file: 'git', args: ['checkout', '--detach', c], cwd: e.path }] : [{ k: 'exec' as const, file: 'git', args: ['pull', '--ff-only', 'origin', 'HEAD'] }])
      const steps = list.flatMap((e) => [{ k: 'header' as const, key: e.key, label: said(e).name }, ...(e.source === 'plugin' ? [{ k: 'exec' as const, file: 'claude', args: ['plugin', 'update', e.id] }] : getCode(e, released(e)))])
      const title = list.length === 1 ? (en() ? 'Update ' : 'Atualizar ') + said(list[0]!).name : en() ? `Update ${list.length} items` : `Atualizar ${list.length} itens`
      return jobs.run('update', title, steps, keys, done(() => {
        for (const e of list) {
          const c = released(e)
          if (c) e.commit = c
          else if (statuses[e.key]?.latest) e.version = statuses[e.key]!.latest
          statuses[e.key] = { status: 'current', checkedAt: new Date().toISOString() }
        }
      }))
    },
    toggle: async (key, on) => {
      const e = find(key)
      // Like the agent: without the permission (an item turned off by hand in its AI), nothing goes into the queue.
      if (!e || !e.can.toggle) return null
      mayChange(on ? { enable: linked([e]) } : { leave: linked([e]) })
      const title = (on ? (en() ? 'Enable ' : 'Ativar ') : en() ? 'Disable ' : 'Desativar ') + said(e).name
      return jobs.run(on ? 'enable' : 'disable', title, [{ k: 'header', key, label: said(e).name }, isOtherAi(e) ? { k: 'fn', label: title } : { k: 'exec', file: 'claude', args: ['plugin', on ? 'enable' : 'disable', e.id] }], [key], done(() => {
        e.enabled = !!on
        // Another AI's item goes to the library and back: stashed, it only turns on (manage-cursor-and-codex.md R1, R2).
        if (isOtherAi(e) || e.source === 'agent') {
          e.stored = !on
          e.can = { ...e.can, remove: !!on, open: !!on && !!e.path && e.source !== 'agent' }
        } else if (on && e.stored) {
          // Stashed by a profile: back where it was (scan-installed.md R18).
          e.stored = false
          e.can = { ...e.can, remove: true, open: !!e.path }
        }
      }))
    },
    remove: async (key) => {
      const e = find(key)
      if (!e || !e.can.remove) return null
      mayChange({ leave: linked([e]) })
      return jobs.run('remove', (en() ? 'Remove ' : 'Remover ') + said(e).name, [{ k: 'header', key, label: said(e).name }, isOtherAi(e) ? { k: 'fn', label: (en() ? 'Remove ' : 'Remover ') + said(e).name } : { k: 'exec', file: 'claude', args: ['plugin', 'uninstall', e.id] }], [key], done(() => {
        const i = entries.indexOf(e)
        if (i >= 0) entries.splice(i, 1)
        account.refresh()
      }))
    },
    rollback: async (key) => {
      const e = find(key)
      const v = previous[key]
      if (!e || !v) return null
      mayChange({ enable: linked([e]) })
      const step = v.how === 'git' ? { k: 'exec' as const, file: 'git', args: ['-C', e.path || '', 'reset', '--keep', v.commit || ''] } : { k: 'open' as const, url: `https://github.com/${v.repo}/releases?q=${v.version}&expanded=true`, label: said(e).name }
      return jobs.run('rollback', (en() ? 'Roll back ' : 'Voltar a versão de ') + said(e).name, [{ k: 'header', key, label: said(e).name }, step], [key], done(() => {
        if (v.commit) e.commit = v.commit.slice(0, 7)
        if (v.version) e.version = v.version
        delete previous[key]
      }))
    },
    ignoreVersion: async (key, version) => {
      if (version) ignored[key] = version
      else delete ignored[key]
      emit('state', state())
      return state()
    },
    changelog: async (key) => {
      const e = find(key)
      return demoChangelog(e, statuses[key], lang(), e?.itemId ? byId[e.itemId] : undefined)
    },
    cancel: async (id) => jobs.cancel(id),
    answer: async () => true,
    clearJobs: async () => jobs.clear(),
    usage: async () => usage,
    hw: async () => withGpu(),
    details: async (key) => {
      const e = find(key)
      if (e?.source === 'plugin') return { tokens: demoPluginTokens(e.inventory?.skills.length) || 180 }
      return e?.tokens ? { tokens: e.tokens } : null
    },
    settings: async (patch) => {
      Object.assign(settings, patch)
      if (patch.reportedGpu !== undefined) emit('hw', withGpu())
      return { settings: { ...settings }, lang: lang(), paths }
    },
    mark: async (id, on) => {
      if (on) registry.items[id] = { at: new Date().toISOString(), via: 'mark' }
      else delete registry.items[id]
      const m = byId[id]
      if (on && m && !entries.some((e) => e.itemId === id)) entries.push({ key: 'manual:' + id, source: 'manual', id, itemId: id, kind: m.kind, name: m.name, enabled: null, marked: true, can: { toggle: false, update: false, remove: true, open: false } })
      emit('state', state())
      return { ...registry }
    },
    open: async (t) => {
      if ('url' in t && /^https?:/.test(t.url)) window.open(t.url, '_blank', 'noopener')
      return true
    },
    copy: async (text) => {
      await navigator.clipboard?.writeText(text).catch(() => undefined)
      return true
    },
    pickFolder: async () => null,
    decode: async () => null,
    dismissRequest: async () => null,
    dismissProfileRequest: async () => null,
    // "Na web" in the demo: keeps it only in memory, with no real file; nothing changes after an upload, so no skill shows "changed"
    webList: async () => webView(),
    webExport: async (key) => {
      const e = find(key)
      const names = !e ? [] : e.source === 'skill' ? [e.id] : e.source === 'plugin' ? e.inventory?.skills || [] : []
      if (!e || !names.length) return { ok: false, code: 'no-skill' }
      const folder = paths.base + paths.sep + 'Para a web'
      const before = web.find((w) => w.key === key)
      const files = names.map((n) => ({ ...before?.files.find((f) => f.name === n), name: n, file: folder + paths.sep + n + '.zip', size: 4096 + n.length * 911 }))
      web = [{ key, name: e.name, itemId: e.itemId || null, files, at: new Date().toISOString() }, ...web.filter((w) => w.key !== key)]
      return { ok: true, files, folder }
    },
    webMarkSent: async (key, names, on) => {
      const at = new Date().toISOString()
      web = web.map((w) => (w.key !== key ? w : { ...w, files: w.files.map((f) => (!names.includes(f.name) ? f : on ? { ...f, sentAt: at } : { name: f.name, file: f.file, size: f.size })) }))
      return webView()
    },
    webForget: async (key, name) => {
      web = web.map((w) => (w.key === key && name ? { ...w, files: w.files.filter((f) => f.name !== name) } : w)).filter((w) => w.key !== key || (!!name && w.files.length > 0))
      return webView()
    },
    updateCheck: async () => {
      update = { ...update, status: update.status === 'ready' ? 'ready' : 'latest' }
      return update
    },
    updateDownload: async () => update,
    updateInstall: async () => true,
    revokeWindows: async () => 0,
    trashInfo: async () => trash,
    emptyTrash: async () => (trash = { items: 0, bytes: 0 }),
    // The same order as the agent's (usage.md R19), over the sample: plugin prefix, files, inventory, Claude Code's own.
    agentSources: async (names) =>
      names.map((name): AgentSource => {
        const plugins = entries.filter((e) => e.source === 'plugin')
        const colon = name.indexOf(':')
        if (colon > 0) {
          const e = plugins.find((x) => x.id.split('@')[0] === name.slice(0, colon))
          return e ? { name, kind: 'plugin', key: e.key } : { name, kind: 'missing' }
        }
        const f = agentFiles[name]
        if (f) return { name, ...f }
        const e = plugins.find((x) => x.inventory?.agents.includes(name))
        if (e) return { name, kind: 'plugin', key: e.key }
        return { name, kind: ['general-purpose', 'Explore', 'Plan', 'statusline-setup', 'output-style-setup', 'claude-code-guide'].includes(name) ? 'builtin' : 'missing' }
      }),
    removeAgent: async (name) => {
      const ok = !!agentFiles[name]
      delete agentFiles[name]
      return { ok, kept: null }
    },
    claudeUpdate: async () => jobs.run('claude-update', en() ? 'Update Claude Code' : 'Atualizar o Claude Code', [{ k: 'exec', file: 'claude', args: ['update'] }], ['claude'], done(claudeUpdated)),
    claudeUpdateAdmin: async () => {
      const kind = claudeCode.result?.kind
      if (os !== 'win' || (kind !== 'permission' && kind !== 'admin-refused' && kind !== 'admin-still-old')) return null
      return jobs.run('claude-update', en() ? 'Update Claude Code as administrator' : 'Atualizar o Claude Code como administrador', [{ k: 'exec', file: 'powershell', args: ['claude update'] }], ['claude'], done(claudeUpdated))
    },
    claudeCheck: async () => state(),
    // No agent in the demo: no live counts, so the feed's sample counts stay (community.md R13).
    githubCounts: async () => null,
    securityReport: async () => demoSecurityReport({ version: desktopPkg.version, catalogDate: cat.updatedAt?.slice(0, 10) ?? null }),
    // The demo writes nothing: it answers as if the file had been saved in the home folder.
    saveSecurityReport: async () => ({ ok: true, path: `~/specialist-agent-security-report-${new Date().toISOString().slice(0, 10)}.md` }),
    // Hooks and permissions (hooks-and-permissions.md R10): switching off and on is a job that changes only the demo's memory.
    hooksAndPermissions: async () => hooks.view(lang() === 'en'),
    settingOff: async (id) => {
      const label = hooks.off(id)
      return label === null ? null : jobs.run('disable', (lang() === 'en' ? 'Switch off ' : 'Desligar ') + label, [{ k: 'header', key: `setting:${id}`, label }], [`setting:${id}`])
    },
    settingOn: async (id) => {
      const label = hooks.on(id)
      return label === null ? null : jobs.run('enable', (lang() === 'en' ? `Switch ${label} back on` : `Ligar ${label} de novo`), [{ k: 'header', key: `setting:${id}`, label }], [`setting:${id}`])
    },
    ...demoProfiles({ cat, byId, policy, entries: () => entries, en: () => lang() === 'en', run: async (kind, title, target, fn) => jobs.run(kind, title, [{ k: 'header', key: target, label: title }, { k: 'fn', label: title }], [target], done(fn)) }),
    ...demoGit(),
    ...demoAnalysis(() => entries),
    ...rules.calls,
    ...account.calls,
    ...demoSkill,
    on(ev, fn) {
      const list = (listeners[ev] ||= []) as ((d: SaEvents[typeof ev]) => void)[]
      list.push(fn)
      // The terminal's `profile web`, as the agent sends it (core/profile-requests.md R2).
      if (ev === 'profileRequest' && scenario('profile-request')) setTimeout(() => emit('profileRequest', { profile: { id: 'web', ai: 'claude' } }), 800)
      return () => {
        const i = list.indexOf(fn)
        if (i >= 0) list.splice(i, 1)
      }
    },
  }
}
