// Everything the app does in Claude Code: plugins, mods, skills and MCP connectors.
// Uses the official command line (claude plugin ..., claude mcp ...) and, if it is missing, the files. What Claude Code
// has installed is read through the specialist-context adapter, the same read as the context controller's.
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { folderMark } from '@specialist-agent/core/node/folder-mark'
import { type GitInfo, readGitInfo } from '@specialist-agent/core/node/git-info'
import { forgetMarketplace, lonelyMarketplace, pluginInMarketplace, pluginInstalled } from '@specialist-agent/core/node/marketplaces'
import { type PluginOffer, pluginOffer, readPluginOffer } from '@specialist-agent/core/node/plugin-offer'
import { type ContextItem, MEASUREMENTS_FILE, REMOVED_FOLDER, createClaudeAdapter, pluginServers, readMeasurements, skillsIn } from 'specialist-context'
import { CLAUDE_ACCEPT_MIN, CLAUDE_JSON_MIN, type StatusInfo } from '../shared/types.ts'
import { LINES, isOutdated, parseClaudeVersion } from './claude-code.ts'
import type { Ctx } from './env.ts'
import type { ExecLike } from './exec.ts'
import { ConfigError, editConfig, isDir, moveDir, readJson, readJsonStrict, realPath, writeJson } from './files.ts'
import { createStashedMcp, has } from './stashed-mcp.ts'
import { cmpVersion } from './status.ts'

type OnData = (text: string) => void
export interface StepResult {
  ok: boolean
  out?: string
  missing?: boolean
  needsApproval?: { command: string; sha256: string }
  /** Why a connector or skill was left as it was: its place is taken (by the connector that is on, or by the folder in `out`), it is not there, it changed midway, or the command left it on. */
  why?: 'taken' | 'absent' | 'changed' | 'notRemoved' | 'notAdded' | 'invalid'
  /** Where a removed connector's configuration was kept. */
  copy?: string
  /** The key a stored connector had in `disabled/mcp.json`, where it comes back to. */
  slot?: string
}

/** The JSON output sometimes comes with warnings before it. Takes from the first [ or { to the end. */
export function parseJsonOut(text: string | null | undefined): unknown {
  const s = String(text || '')
  for (const open of ['[', '{']) {
    const i = s.indexOf(open)
    if (i < 0) continue
    try {
      return JSON.parse(s.slice(i))
    } catch {
      // tries the next format
    }
  }
  try {
    return JSON.parse(s.trim().split('\n').pop() || '')
  } catch {
    return null
  }
}

/** "Always-on:   ~1.2k tok" → 1200 */
export function parseTokenCost(text: string | null | undefined): number | null {
  const m = /Always-on:\s*~?\s*([\d.,]+)\s*(k)?\s*tok/i.exec(String(text || ''))
  if (!m) return null
  const n = parseFloat(m[1]!.replace(/,/g, ''))
  return Math.round(m[2] ? n * 1000 : n)
}

export interface PluginInfo {
  id: string
  version?: string
  scope?: string
  enabled?: boolean
  installPath?: string
  installedAt?: string
  lastUpdated?: string
  gitCommitSha?: string | null
}

export interface SkillInfo {
  /** The folder name. */
  name: string
  /** The front matter's `name`, or the folder. */
  title: string
  description: string
  dir: string
  enabled: boolean
  git: GitInfo | null
  /** The library's listing cost: what the skill puts in every conversation while enabled. */
  tokens: number
}

export interface McpConfig {
  type?: string
  url?: string
  command?: string
  args?: string[]
  [k: string]: unknown
}

interface InstalledRecord {
  version?: string
  scope?: string
  installPath?: string
  installedAt?: string
  lastUpdated?: string
  gitCommitSha?: string
}

interface CliData {
  outcome?: string
  shownCommand?: { command?: string; text?: string; sha256?: string }
  available?: unknown[]
  alreadyInGoalState?: boolean
}

/** A `claude` that does not know `--json` (claude-code-version.md R5). */
const UNKNOWN_JSON = /unknown option ['"]?--json/i
/** The plugin is already where the user asked (claude-code-version.md R6). */
const ALREADY = /is already (enabled|disabled)/i
/** Without --json, the update only displayed the marketplace's command (claude-code-version.md R7). */
const SHOWN_ONLY = /only displayed|Run this command now\?/i
/** The marketplace's repository lost its catalog (claude-code-version.md R9). */
const MARKETPLACE_GONE = /marketplace\.json file is no longer present/i
/** The scopes `plugin update --scope` takes besides user, which goes without the flag (claude-code-version.md R1). */
const UPDATE_SCOPES = ['project', 'local', 'managed']

export type Claude = ReturnType<typeof createClaude>

export function createClaude(ctx: Ctx, exec: ExecLike) {
  const cli = async (args: string[], { timeout = 60000, json = false, onData }: { timeout?: number; json?: boolean; onData?: OnData } = {}) => {
    const r = await exec.tool('claude', args, { timeout, onData })
    if (r.missing) return { ok: false, missing: true, code: null, out: '', err: '', data: null }
    return { ok: r.code === 0, missing: false, code: r.code, out: r.out, err: r.err, data: json ? (parseJsonOut(r.out) as CliData | PluginInfo[] | null) : null }
  }

  // The Claude Code version: read once per process and again when the claude on the PATH changes or someone asks
  // (claude-code-version.md R2). `where` is the claude file the read was made with.
  let read: { where: string; p: Promise<string | null> } | null = null
  let known: { version: string | null; where: string | null } = { version: null, where: null }
  // This claude refused --json once: the plugin commands go without it for the rest of the process (R5).
  let noJson = false
  async function readVersion(): Promise<string | null> {
    const r = await exec.tool('claude', ['--version'], { timeout: 15000 })
    return r.missing || r.code !== 0 ? null : parseClaudeVersion(`${r.out || ''}\n${r.err || ''}`)
  }
  function version(refresh = false): Promise<string | null> {
    const where = exec.which('claude') || ''
    if (refresh || !read || read.where !== where) {
      const p = readVersion().then((v) => {
        if (read?.p === p) {
          if (v !== known.version) noJson = false
          known = { version: v, where: where || null }
        }
        return v
      })
      read = { where, p }
    }
    return read.p
  }
  const knownVersion = () => known

  /**
   * `plugin enable|disable|uninstall|update`: with --json from 2.1.268 (or an unknown version); without it below that,
   * and once more without it when claude says it does not know the option (claude-code-version.md R4, R5).
   */
  async function pluginCli(args: string[], extra: string[], { timeout, onData }: { timeout?: number; onData?: OnData }) {
    const v = await version()
    const json = !noJson && (!v || cmpVersion(v, CLAUDE_JSON_MIN) >= 0)
    const r = await cli([...args, ...(json ? ['--json'] : []), ...extra], { timeout, json, onData })
    if (json && !r.missing && !r.ok && UNKNOWN_JSON.test(r.out + r.err)) {
      noJson = true
      onData?.(LINES.retryNoJson + '\n')
      return { r: await cli([...args, ...extra], { timeout, onData }), json: false, v }
    }
    return { r, json, v }
  }

  /** With --json, the result's outcome; without it, the exit code. A plugin already where it was asked to be counts as done (R6). */
  function pluginOk(r: Awaited<ReturnType<typeof cli>>, json: boolean) {
    if (r.missing) return false
    if (json ? (r.data as CliData | null)?.alreadyInGoalState === true : !r.ok && ALREADY.test(r.out + r.err)) return true
    return json ? outcomeOk(r) : r.ok
  }

  /** A failed plugin step with a Claude Code below the minimum: the log says it may be the cause (R8). */
  const blameOld = (ok: boolean, v: string | null, onData?: OnData) => {
    if (!ok && v && isOutdated(v)) onData?.(LINES.oldClaude(v) + '\n')
  }

  const installedFile = () => readJson<{ plugins?: Record<string, InstalledRecord | InstalledRecord[]> }>(join(ctx.pluginsDir, 'installed_plugins.json'), {})
  const records = (list: InstalledRecord | InstalledRecord[] | undefined) => (Array.isArray(list) ? list : list ? [list] : []).filter((r) => !!r && typeof r === 'object')

  // What Claude Code loads, as the context controller reads it: no open project, so only the user's things.
  const adapter = () => createClaudeAdapter({ home: ctx.home, project: null, env: ctx.env, os: ctx.os })
  // Inside `readOnce` (one scan) the adapter's inventory is read once and shared by plugins and skills; outside it,
  // every call reads again, so nothing stale is kept between scans.
  let held: { items?: ContextItem[] } | null = null
  // The measurements of `context --measure` are only read: a connector without one costs the library's estimate.
  const readItems = () => adapter().inventory(readMeasurements(join(ctx.data, MEASUREMENTS_FILE)))
  const items = () => (held ? (held.items ??= readItems()) : readItems())
  const loaded = (kind: ContextItem['kind']) => items().filter((i) => i.kind === kind && i.scope === 'user')
  async function readOnce<T>(fn: () => Promise<T>): Promise<T> {
    held = {}
    try {
      return await fn()
    } finally {
      held = null
    }
  }

  // Plugins through the files (when the claude command is not on the PATH): the library's plugin items. The version and
  // the dates are not in them, so they come from the same record of installed_plugins.json.
  function pluginsFromFiles(): PluginInfo[] {
    const installed = installedFile().plugins || {}
    return loaded('plugin').map((p) => {
      const rec = records(installed[p.name]).find((r) => (r.scope || 'user') === 'user' && r.installPath === p.path)
      return { id: p.name, version: rec?.version, scope: p.scope, enabled: p.enabled, installPath: p.path, installedAt: rec?.installedAt, lastUpdated: rec?.lastUpdated }
    })
  }

  /** What each plugin or connector puts in every conversation while enabled, by name: the library's cost, the number `specialist-agent context` shows. */
  const costs = (kind: 'plugin' | 'mcp') => new Map(loaded(kind).map((i) => [i.name, { tokens: i.cost ?? i.tokens, ...(i.estimated ? { tokensEstimated: true } : {}) }] as const))

  async function listPlugins() {
    const r = await cli(['plugin', 'list', '--json'], { json: true, timeout: 45000 })
    const list = Array.isArray(r.data) ? (r.data as PluginInfo[]) : pluginsFromFiles()
    const shas = installedFile().plugins || {}
    return {
      cli: !r.missing,
      plugins: list.map((p) => {
        const recs = shas[p.id]
        const rec = (Array.isArray(recs) ? recs : []).find((x) => (x.scope || 'user') === (p.scope || 'user'))
        return { ...p, gitCommitSha: rec?.gitCommitSha || null }
      }),
    }
  }

  const marketplaces = () => readJson<Record<string, { installLocation?: string; source?: { repo?: string; url?: string } }>>(join(ctx.pluginsDir, 'known_marketplaces.json'), {})

  // A plugin's entry in the marketplace already updated on the computer.
  function marketplaceEntry(id: string) {
    const [name, mkt] = id.split('@')
    const loc = marketplaces()[mkt || '']?.installLocation
    if (!loc) return null
    return pluginInMarketplace(loc, name!)
  }

  // What the marketplace already updated on the computer offers for a plugin: the newest version, and its connectors when they are here.
  function marketplaceLatest(id: string): { version: string | null; source: { sha?: string }; mark: string; configs?: unknown[] | null } | null {
    const [name = '', mkt = ''] = id.split('@')
    const loc = marketplaces()[mkt]?.installLocation
    const offer = loc ? pluginOffer(loc, name) : null
    return offer && { version: offer.version, source: offer.sha ? { sha: offer.sha } : {}, mark: offer.mark, ...(offer.configs === undefined ? {} : { configs: offer.configs }) }
  }

  /** The same, with a plugin of another repository downloaded and read at the commit the marketplace pins. */
  async function readOffer(id: string): Promise<PluginOffer | null> {
    const [name = '', mkt = ''] = id.split('@')
    const loc = marketplaces()[mkt]?.installLocation
    return loc ? readPluginOffer(loc, name, async (args) => (await exec.tool('git', args, { timeout: 120_000 })).code === 0) : null
  }

  // What comes inside a plugin: skills, commands, agents and connectors (to link usage to the right plugin).
  // `id` finds the marketplace entry, where a plugin with strict: false declares the connectors.
  function inventory(installPath: string, id?: string) {
    const names = (sub: string, ext?: string) => {
      try {
        return readdirSync(join(installPath, sub))
          .filter((f) => !ext || f.endsWith(ext))
          .map((f) => (ext ? f.slice(0, -ext.length) : f))
      } catch {
        return []
      }
    }
    const manifest = readJson<{ name?: string; description?: string; mcpServers?: unknown } | null>(join(installPath, '.claude-plugin', 'plugin.json'), {}) || {}
    const mcp = pluginServers(installPath,[manifest.mcpServers, id ? marketplaceEntry(id)?.entry.mcpServers : undefined].flat())
    return {
      name: manifest.name || null,
      description: manifest.description || null,
      skills: names('skills').filter((s) => existsSync(join(installPath, 'skills', s, 'SKILL.md'))),
      commands: names('commands', '.md'),
      agents: names('agents', '.md'),
      mcp: Object.keys(mcp),
      /** Their configurations, for the policy to judge what they run; never sent to the window. */
      configs: Object.values(mcp) as unknown[],
    }
  }

  async function details(name: string) {
    const r = await cli(['plugin', 'details', name], { timeout: 30000 })
    return r.ok ? { tokens: parseTokenCost(r.out), text: r.out } : null
  }

  // Standalone skills in ~/.claude/skills, enabled and disabled (the app keeps the disabled ones separately). Name,
  // description and cost are the library's: the enabled ones from the adapter (with skillOverrides), the disabled ones
  // from its skillsIn. A folder that is a plugin stays out. The tokens are the item's `tokens`: 0 for a skill that
  // Claude Code leaves out of its listing (`off` or `user-invocable-only` in skillOverrides, disable-model-invocation).
  function listSkills(): SkillInfo[] {
    const info = (enabled: boolean) => (i: ContextItem): SkillInfo => ({
      name: basename(i.path),
      title: i.name,
      description: i.description,
      dir: i.path,
      enabled,
      git: readGitInfo(realPath(i.path)),
      tokens: i.tokens,
    })
    const notPlugin = (i: ContextItem) => !existsSync(join(i.path, '.claude-plugin', 'plugin.json'))
    return [
      ...loaded('skill').filter(notPlugin).map(info(true)),
      ...skillsIn(ctx.disabledSkills, { ai: 'claude', scope: 'user', manageable: true }).filter(notPlugin).map(info(false)),
    ]
  }

  // The user's connectors in ~/.claude.json, from the adapter (the list the controller measures).
  const mcpOn = (): Record<string, McpConfig> => Object.fromEntries(adapter().servers().map((s) => [s.name, s.config as McpConfig]))
  // To change: a file that cannot be read for the change, with the path in the error (never overwrites it).
  const mcpOnToChange = () => (readJsonStrict(ctx.claudeJson).mcpServers as Record<string, McpConfig> | undefined) || {}
  const stashed = createStashedMcp(ctx)

  /** Unreadable configuration error becomes a step with an error and a line in the log, without changing anything. */
  async function isProtected(onData: OnData | undefined, fn: () => Promise<StepResult>): Promise<StepResult> {
    try {
      return await fn()
    } catch (e) {
      if (!(e instanceof ConfigError)) throw e
      onData?.(e.message + '\n')
      return { ok: false, out: e.message }
    }
  }

  /** The connectors, on and then off. `key` is the entry's; `mark` tells this very configuration, on or off. */
  function listMcp(): { name: string; key: string; mark: string; config: McpConfig; enabled: boolean }[] {
    return [
      ...Object.entries(mcpOn()).map(([name, config]) => ({ name, key: 'mcp:' + name, mark: stashed.markOf(name, config), config, enabled: true })),
      ...stashed.list().map((s) => ({ name: s.name, key: stashed.keyOf(s), mark: stashed.markOf(s.name, s.config), config: s.config, enabled: false })),
    ]
  }

  function editMcp(change: (m: Record<string, McpConfig>) => void) {
    editConfig(ctx.claudeJson, (data) => {
      data.mcpServers = data.mcpServers || {}
      change(data.mcpServers as Record<string, McpConfig>)
    })
  }

  const outcomeOk = (r: Awaited<ReturnType<typeof cli>>) => r.ok && (r.data as CliData | null)?.outcome !== 'failed'

  // Enables or disables a plugin or mod.
  const setPlugin = (id: string, on: boolean, onData?: OnData): Promise<StepResult> =>
    isProtected(onData, async () => {
      const { r, json, v } = await pluginCli(['plugin', on ? 'enable' : 'disable', id], [], { onData })
      if (!r.missing) {
        const ok = pluginOk(r, json)
        blameOld(ok, v, onData)
        return { ok, out: r.out + r.err }
      }
      editConfig(ctx.settingsJson, (s) => {
        s.enabledPlugins = { ...((s.enabledPlugins as Record<string, boolean> | undefined) || {}), [id]: !!on }
      })
      return { ok: true, out: 'settings.json' }
    })

  async function uninstallPlugin(id: string, onData?: OnData): Promise<StepResult> {
    const { r, json, v } = await pluginCli(['plugin', 'uninstall', id], [], { timeout: 120000, onData })
    const ok = pluginOk(r, json)
    blameOld(ok, v, onData)
    // The marketplace our install brought leaves with its last plugin. One the person added has no record: it stays.
    const alone = ok && !pluginInstalled(ctx, id) ? lonelyMarketplace(ctx, id) : null
    if (alone && (await cli(['plugin', 'marketplace', 'remove', alone], { onData })).ok) forgetMarketplace(ctx, alone)
    return { ok, missing: r.missing, out: r.out + r.err }
  }

  const lastRecord = (id: string, scope?: string) =>
    records(installedFile().plugins?.[id]).filter((x) => (x.scope || 'user') === (scope || 'user')).sort((a, b) => String(b.lastUpdated).localeCompare(String(a.lastUpdated)))[0]

  /** What just came in, asked again by its own files: a plugin that may not run is turned off before a session loads it. Returns why. */
  async function arrived(id: string, scope: string | undefined, stops: (offer: PluginOffer) => string[], onData?: OnData): Promise<string[]> {
    const path = lastRecord(id, scope)?.installPath
    const why = path ? stops({ version: null, sha: null, mark: '', configs: inventory(path, id).configs }) : []
    if (!why.length) return why
    const off = await setPlugin(id, false)
    const said = [...why, off.ok ? LINES.pluginOff : LINES.pluginStaysOn]
    for (const w of said) onData?.(`! ${w}\n`)
    return said
  }

  // Updates the marketplace and the plugin. If the marketplace asks to run a command, returns it for the user to approve.
  // A marketplace that did not update stops everything: the plugin would be compared with the old list and show "updated" without the new version.
  // `showed` is the update the window showed: `plugin update` takes no version, so a marketplace that offers something else by now stops it too.
  // `stops`: why what the marketplace offers may not come in, asked right before it does (core/team-policy.md R23).
  async function updatePlugin(id: string, onData?: OnData, acceptSha?: string, scope?: string, showed?: Pick<StatusInfo, 'latest' | 'mark'> | null, stops: (offer: PluginOffer | null) => string[] = () => []): Promise<StepResult> {
    const mkt = id.split('@')[1]
    if (mkt && mkt !== 'builtin' && mkt !== 'skills-dir') {
      const m = await cli(['plugin', 'marketplace', 'update', mkt], { timeout: 180000, onData })
      if (!m.ok) {
        // The marketplace's side, not the computer's: never the `marketplace remove`, which would uninstall its plugins (R9).
        if (MARKETPLACE_GONE.test(m.out + m.err)) onData?.(LINES.marketplaceGone(mkt) + '\n')
        return { ok: false, missing: m.missing, out: m.out + m.err }
      }
    }
    const offer = marketplaceLatest(id)
    const label = offer && (offer.version || offer.source.sha?.slice(0, 7) || null)
    if (showed?.latest) {
      const same = offer && (showed.mark ? showed.mark === offer.mark : [offer.version, offer.source.sha?.slice(0, 7)].includes(showed.latest))
      if (!same) {
        const line = LINES.pluginChanged(showed.latest, offer && (label || showed.latest))
        onData?.(line + '\n')
        return { ok: false, out: line }
      }
    }
    const why = stops(await readOffer(id))
    if (why.length) {
      for (const w of why) onData?.(`! ${w}\n`)
      return { ok: false, out: why.join('\n') }
    }
    // Before 2.1.281, `plugin update` without --scope means user: a plugin installed at another scope names its own (R1).
    // A user plugin goes without the flag, so it works the same on every version.
    const at = scope && UPDATE_SCOPES.includes(scope) ? ['--scope', scope] : []
    const { r, json, v } = await pluginCli(['plugin', 'update', id, ...at], acceptSha ? ['--accept-command', acceptSha] : [], { timeout: 300000, onData })
    const shown = json ? (r.data as CliData | null)?.shownCommand : undefined
    if (!r.ok && !r.missing && (shown?.sha256 || (!json && SHOWN_ONLY.test(r.out + r.err)))) {
      // Approving needs --accept-command, which an older claude does not have: no approval, the step fails with the version (R7).
      if (shown?.sha256 && (!v || cmpVersion(v, CLAUDE_ACCEPT_MIN) >= 0)) return { ok: false, needsApproval: { command: shown.command || shown.text || '', sha256: shown.sha256 }, out: r.out + r.err }
      onData?.(LINES.approvalTooOld(v) + '\n')
      return { ok: false, out: r.out + r.err }
    }
    const ok = pluginOk(r, json)
    blameOld(ok, v, onData)
    if (ok) {
      const came = lastRecord(id, scope)
      const commit = came?.gitCommitSha
      const what = [came?.version, commit && commit.slice(0, 7) !== came?.version ? `(${commit.slice(0, 7)})` : ''].filter(Boolean).join(' ')
      onData?.((what ? LINES.pluginCame(what) : LINES.pluginCameUnknown) + '\n')
      // `plugin update` may read the marketplace again: what came in has to be what was compared above.
      const other = offer && (marketplaceLatest(id)?.mark !== offer.mark || (offer.source.sha && commit && commit !== offer.source.sha))
      if (other) onData?.(LINES.pluginOther(label || offer.mark.slice(0, 7)) + '\n')
      const late = await arrived(id, scope, stops, onData)
      if (late.length) return { ok: false, out: late.join('\n') }
    }
    return { ok, missing: r.missing, out: r.out + r.err }
  }

  /** Updates one marketplace (3 min) or, without a name, all of them (5 min). */
  const refreshMarketplaces = (mkt?: string, onData?: OnData) => cli(['plugin', 'marketplace', 'update', ...(mkt ? [mkt] : [])], { timeout: mkt ? 180000 : 300000, onData })

  // Disabling a skill = taking the folder out of ~/.claude/skills and keeping it with the app. Enabling = putting it back.
  /** With `mark`, only while the folder is still the one that was clicked. */
  function setSkill(name: string, on: boolean, mark?: string): StepResult {
    const from = on ? join(ctx.disabledSkills, name) : join(ctx.skillsDir, name)
    const to = on ? join(ctx.skillsDir, name) : join(ctx.disabledSkills, name)
    if (!isDir(from)) return { ok: false, out: 'pasta não encontrada' }
    if (mark && folderMark(from) !== mark) return { ok: false, why: 'changed' }
    if (existsSync(to)) return { ok: false, why: 'taken', out: to }
    moveDir(from, to)
    return { ok: true, out: to }
  }

  // One change of a connector at a time: each one reads the files only after the one before has finished.
  let lastMcp: Promise<unknown> = Promise.resolve()
  function mcpChange(onData: OnData | undefined, fn: () => Promise<StepResult>): Promise<StepResult> {
    const run = lastMcp.then(() => isProtected(onData, fn))
    lastMcp = run.catch(() => undefined)
    return run
  }

  /** The connector that is on with that name; with `mark`, only while it is still the one that was clicked. */
  function liveOf(name: string, mark?: string): { config: McpConfig } | { why: 'absent' | 'changed' } {
    const live = mcpOnToChange()
    if (!has(live, name) || !live[name]) return { why: 'absent' }
    return mark !== undefined && stashed.markOf(name, live[name]) !== mark ? { why: 'changed' } : { config: live[name] }
  }

  /** Whether ~/.claude.json still has this very configuration; one that cannot be read says no. */
  function stillOn(name: string, config: McpConfig): boolean {
    const on = readJson<{ mcpServers?: Record<string, McpConfig> } | null>(ctx.claudeJson, null)?.mcpServers ?? {}
    return has(on, name) && isDeepStrictEqual(on[name], config)
  }

  const isConfig = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v)

  /** Takes the connector out of the file, only while it still has this configuration. */
  function takeOut(name: string, config: McpConfig): boolean {
    let same = true
    editMcp((m) => {
      same = isDeepStrictEqual(m[name], config)
      if (same) delete m[name]
    })
    return same
  }

  // Disabling a connector = keeping the configuration and removing it from Claude Code. Enabling = putting it back exactly
  // as it was. Both edit the file and do not call `claude mcp`: the command removes whatever has the name at that moment,
  // and `add-json` drops the fields it does not know and refuses names a file can have. The store is written before the
  // connector leaves, a stored one leaves only after it is back, and none is ever replaced (stashed-mcp.ts).
  const setMcp = (name: string, on: boolean, onData?: OnData, mark?: string): Promise<StepResult> =>
    mcpChange(onData, async () => {
      if (!on) {
        const found = liveOf(name, mark)
        if ('why' in found) return { ok: false, why: found.why }
        if (!isConfig(found.config)) return { ok: false, why: 'invalid' }
        const added = stashed.add(name, found.config)
        let out = false
        try {
          out = takeOut(name, found.config)
        } finally {
          // Still on, with the same configuration: the copy made now goes away. In any other case it stays, because it may be the only one.
          if (!out && added && stillOn(name, found.config)) stashed.drop(added)
        }
        return out ? { ok: true, out: '' } : { ok: false, why: 'changed' }
      }
      if (has(mcpOnToChange(), name)) return { ok: false, why: 'taken' }
      const stored = stashed.find(name, mark)
      if (!stored) return { ok: false, why: 'absent' }
      if (!isConfig(stored.config)) return { ok: false, why: 'invalid' }
      let taken = false
      editMcp((m) => {
        taken = has(m, name)
        // Not a plain assignment: with the name "__proto__" it adds nothing to the file.
        if (!taken) Object.defineProperty(m, name, { value: stored.config, enumerable: true, configurable: true, writable: true })
      })
      if (taken) return { ok: false, why: 'taken' }
      // The stored one may be the only copy: it leaves only when the file really has the connector.
      if (!stillOn(name, stored.config)) return { ok: false, why: 'notAdded' }
      stashed.drop(stored)
      return { ok: true, out: '' }
    })

  /** Keeps the configuration of a connector that is leaving, as the library does for the other AIs: `removed/claude/mcp/<name>-<date>.json`. */
  function keepMcp(name: string, config: McpConfig): string {
    const day = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    const stamp = `${day.getFullYear()}${p(day.getMonth() + 1)}${p(day.getDate())}-${p(day.getHours())}${p(day.getMinutes())}${p(day.getSeconds())}`
    const base = join(ctx.data, REMOVED_FOLDER, 'claude', 'mcp', `${name.replace(/[^\w.-]+/g, '-').replace(/^[.-]+/, '') || 'item'}-${stamp}`)
    let file = `${base}.json`
    for (let n = 2; existsSync(file); n++) file = `${base}-${n}.json`
    // It may have a secret: mode 600 on Mac and Linux.
    writeJson(file, config, { mode: 0o600 })
    return file
  }

  /** Removes one connector, the one that is on or, with `stored`, a stored one; the others of the same name stay. `copy`: where its configuration was kept. */
  const removeMcp = (name: string, { stored = false, mark }: { stored?: boolean; mark?: string } = {}, onData?: OnData): Promise<StepResult> =>
    mcpChange(onData, async () => {
      if (stored) {
        const found = stashed.find(name, mark)
        if (!found) return { ok: false, why: 'absent' }
        const copy = keepMcp(name, found.config)
        stashed.drop(found)
        return { ok: true, out: '', copy, slot: found.slot }
      }
      const found = liveOf(name, mark)
      if ('why' in found) return { ok: false, why: found.why }
      const copy = keepMcp(name, found.config)
      let r: StepResult | null = null
      try {
        // The command also forgets the login Claude Code keeps for the connector.
        const c = await cli(['mcp', 'remove', name, '-s', 'user'], { onData })
        if (c.missing) r = takeOut(name, found.config) ? { ok: true, out: '', copy } : { ok: false, why: 'changed' }
        else if (!c.ok) r = { ok: false, out: c.out + c.err }
        else r = has(mcpOnToChange(), name) ? { ok: false, why: 'notRemoved' } : { ok: true, out: c.out + c.err, copy }
        return r
      } finally {
        // Nothing left: the copy would only be a second place with the configuration.
        if (!r?.ok && stillOn(name, found.config)) rmSync(copy, { force: true })
      }
    })

  return { cli, version, knownVersion, readOnce, listPlugins, marketplaces, marketplaceLatest, inventory, costs, details, listSkills, listMcp, setPlugin, uninstallPlugin, updatePlugin, readOffer, arrived, refreshMarketplaces, setSkill, setMcp, removeMcp, markOf: stashed.markOf }
}
