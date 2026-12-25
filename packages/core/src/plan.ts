// Install plan: the list of steps for each item, the prerequisites and the warnings.
// Does not run anything: the terminal and the app receive the plan and run it their own way.
import { AI_LABEL, aiRecipe, goesIntoAi, readMcpAdd, RECIPE_TXT, RECIPE_TXT_EN, type InstallAi } from './ai-recipe.ts'
import { isNew, localize, securityLevel } from './catalog.ts'
import { isBlockedItem } from './filters.ts'
import { OS_NAMES, torchFor, verdict } from './hardware.ts'
import type { CoreLang } from './lang.ts'
import { checkoutSteps, installsNewest, PIN_COMMITS, pinnedCommit } from './pinning.ts'
import { neededPrereqs, prereqSteps, PRE_LABELS, PRE_TX_EN, type PrereqTexts } from './prereqs.ts'
import { refusedItems, type PolicySource, type RefusedItem } from './policy.ts'
import { isPrivate, type Bilingual } from './private-catalog.ts'
import { resolveDeps } from './resolve.ts'
import { CONNECTORS_DIR, connectorCommand, limitFlags, limitKind, packageFolder, prepareArgs, type Limits } from './sandbox.ts'
import type { AgentFile, Catalog, CatalogIndex, CatalogItem, InstallSpec, OS, PC, Step } from './types.ts'

export const BASE_DIR_NAME = 'SpecialistAgent'
const CLI = 'specialist-agent'
const MKT_RE = /^claude plugin marketplace add /

/** Joins path pieces. The terminal and the app pass the join from node:path. */
export type JoinPath = (...parts: string[]) => string
const simpleJoin: JoinPath = (...parts) => parts.join('/').replace(/\/{2,}/g, '/')

/** 0 = not "marketplace add"; 1 = first time (error is tolerated); 2 = repeated in this session, skip. */
export function marketplaceState(cmd: string, seen: Set<string>): 0 | 1 | 2 {
  if (!MKT_RE.test(cmd)) return 0
  if (seen.has(cmd)) return 2
  seen.add(cmd)
  return 1
}

/** The command that installs a rule: it shows the whole text and asks (core/rules-in-catalog.md R2). Cursor reads rules only from a project's files. */
export const ruleCommand = (id: string, ai?: string | null) => `npx specialist-agent rules install ${id}${ai && ai !== 'claude' ? ` --ai ${ai}` : ''}${ai === 'cursor' ? ' --project' : ''}`

/** Opening a page, a message only, or cloning and following the README count as a manual step. */
export function isManual(i: InstallSpec): boolean {
  return i.t === 'open' || i.t === 'info' || i.t === 'rulefile' || (i.t === 'repo' && !(i.all && i.all.length) && !i.pipLocal && !!(i.msg || i.msgWin || i.msgMac))
}

export const runText = (m: Pick<CatalogItem, 'run'>, torch: string) => String(m.run || '').replace(/\{TORCH\}/g, torch)
export const hasTorch = (m: Pick<CatalogItem, 'i' | 'run'>) => /\{TORCH\}/.test(JSON.stringify(m.i) + (m.run || ''))

/** On Windows the commands run in cmd, which does not understand single quotes. */
export const cmdQuotes = (cmd: string) => cmd.replace(/'([^'"]*)'/g, '"$1"')

/**
 * The `uv pip install` of a `pip` item. `pkgs` is a shell fragment (`"kokoro>=0.9.4" soundfile`), so it goes as is, with the
 * Windows quotes of `cmdQuotes`. The install and the manager's update use this same command.
 */
export const pipInstallCmd = (pkgs: string, os: OS, { upgrade = false }: { upgrade?: boolean } = {}) =>
  (os === 'win' ? cmdQuotes : String)(`uv pip install ${upgrade ? '--upgrade ' : ''}--torch-backend=auto ${pkgs}`)

/** On Windows, an MCP connector that runs with npx needs "cmd /c" in front (Claude Code recommendation). */
export const winMcp = (cmd: string) => cmd.replace(/^(claude mcp add\b.*?\s--\s+)(npx\s)/, '$1cmd /c $2')

/** Step texts. The app swaps them for another language (ctx.tx). */
export const TXT = {
  blocked: 'bloqueado pela curadoria',
  newer: (list: string) => (list ? `precisa de ${list}, que só uma versão mais nova do app instala` : 'precisa de uma versão mais nova do app'),
  noOs: (os: OS) => 'sem versão para ' + OS_NAMES[os],
  noCmd: (os: OS) => 'sem comando de instalação para ' + OS_NAMES[os],
  linuxBrew: (name: string, line: string) => `No Linux, instale o ${name} pelo gerenciador de pacotes da sua distribuição. No Mac o comando é: ${line}`,
  opened: (name: string) => `A página do ${name} abre no navegador. `,
  openHint: 'Baixe e instale por lá.',
  rule: (cmd: string) => `Uma regra se instala pelo terminal, que mostra o texto inteiro antes de perguntar: ${cmd}`,
  sandboxClaude: 'o isolamento só cobre o Claude Code',
  sandboxNone: 'este sistema não tem isolamento',
  sandboxRemote: 'conector remoto: não dá para isolar',
  sandboxOther: 'o isolamento só cobre conector que roda com npx e versão exata',
  sandboxExists: 'já está no Claude Code: para dar limites a ele, remova e instale de novo',
  /** The copy of the agents, each with what its header asks for (core/agents-in-catalog.md R3). */
  agents: (list: readonly AgentFile[], folder = '~/.claude/agents') =>
    `Copiar para ${folder}: ${list.map((a) => `${a.name} (${a.tools ? a.tools.join(', ') : 'todas as ferramentas, inclusive o terminal'}${a.model ? `; modelo ${a.model}` : ''})`).join('; ')}`,
  ...RECIPE_TXT,
}
export type PlanTexts = typeof TXT
export const STEP_TX_EN: PlanTexts = {
  blocked: 'blocked by curation',
  newer: (list) => (list ? `needs ${list}, which only a newer version of the app installs` : 'needs a newer version of the app'),
  noOs: (os) => 'no version for ' + OS_NAMES[os],
  noCmd: (os) => 'no install command for ' + OS_NAMES[os],
  linuxBrew: (name, line) => `On Linux, install ${name} with your distribution's package manager. On Mac the command is: ${line}`,
  opened: (name) => `The ${name} page opens in your browser. `,
  openHint: 'Download and install it from there.',
  rule: (cmd) => `A rule installs from the terminal, which shows the whole text before asking: ${cmd}`,
  sandboxClaude: 'the sandbox only covers Claude Code',
  sandboxNone: 'this system has no sandbox',
  sandboxRemote: 'remote connector: it cannot be sandboxed',
  sandboxOther: 'the sandbox only covers a connector that runs with npx and an exact version',
  sandboxExists: 'already in Claude Code: to give it limits, remove it and install it again',
  agents: (list, folder = '~/.claude/agents') =>
    `Copy to ${folder}: ${list.map((a) => `${a.name} (${a.tools ? a.tools.join(', ') : 'every tool, the terminal included'}${a.model ? `; model ${a.model}` : ''})`).join('; ')}`,
  ...RECIPE_TXT_EN,
}

/** Connectors registered behind the launcher (`sandboxed-connector.md`). */
export interface PlanSandbox {
  limits: Limits
  /** Whether this computer applies the limits: false skips every connector; null did not check (`--os`). */
  can: boolean | null
  /** The npm package that starts the launcher, with its version (`specialist-agent@4.0.0`). */
  launcher: string
  /** Whether Claude Code already has a connector with this name: `claude mcp add` refuses it, so it would keep running open. */
  registered?: (name: string) => boolean
}

export interface StepContext {
  os: OS
  base: string
  home: string
  /** Claude Code's folder when `CLAUDE_CONFIG_DIR` moves it (default `~/.claude`). */
  claudeDir?: string
  torch: string
  seen: Set<string>
  has?: (cmd: string) => boolean
  tx?: Partial<PlanTexts>
  join?: JoinPath
  /** The AI the item goes into (default `claude`). Only `skill`, `mcp`, `plugin` and `mod` change with it. */
  ai?: InstallAi
  /** Without it the connectors are registered with no limits. */
  sandbox?: PlanSandbox | null
  /** Takes a fresh clone to the analyzed commit (R25). Without it, `PIN_COMMITS` decides. */
  pinCommits?: boolean
}

export type ItemStatus = 'install' | 'manual' | 'skip'

export interface ItemPlan {
  status: ItemStatus
  steps: Step[]
  reason?: string
  /** The destination AI for `skill`, `mcp`, `plugin` and `mod`; null for the rest, which install the same way in any AI. */
  ai: InstallAi | null
  /** The limits the connector is registered with. */
  limits?: Limits
}

/**
 * The steps of a sandboxed connector: the package is downloaded outside the sandbox, and Claude Code registers the
 * launcher. A connector that cannot be limited is skipped, never installed open. Null: the item is not a connector.
 */
function sandboxSteps(m: CatalogItem, { sandbox, os, base, home }: StepContext, T: PlanTexts, join: JoinPath): Pick<ItemPlan, 'status' | 'steps' | 'reason' | 'limits'> | null {
  const kind = limitKind(m)
  if (!sandbox || !kind) return null
  const skip = (reason: string) => ({ status: 'skip' as const, steps: [], reason })
  if (os !== 'linux' || sandbox.can === false) return skip(T.sandboxNone)
  if (kind !== 'npx') return skip(kind === 'remote' ? T.sandboxRemote : T.sandboxOther)
  if (sandbox.registered && m.i.c!.some((line) => sandbox.registered!(readMcpAdd(line)?.name ?? ''))) return skip(T.sandboxExists)
  const steps: Step[] = []
  // A variable the catalog sets reaches the launcher; the program only gets the ones on the list, so it goes there too.
  const found = m.i.c!.map(connectorCommand)
  const limits: Limits = { ...sandbox.limits, env: [...new Set([...sandbox.limits.env, ...found.flatMap((x) => (x?.kind === 'npx' ? x.env : []))])] }
  for (const x of found) {
    if (x?.kind !== 'npx') continue
    const dir = join(home, ...CONNECTORS_DIR, packageFolder(x.npx))
    steps.push(
      { type: 'mkdir', path: dir },
      { type: 'exec', file: 'npm', args: prepareArgs(dir, x.npx), cwd: base },
      { type: 'exec', file: 'claude', args: [...x.add.slice(1), '--', 'npx', '-y', sandbox.launcher, 'sandbox', ...limitFlags(limits), '--', ...x.command], cwd: base },
    )
  }
  return { status: 'install', steps, limits }
}

/** Steps of an item for the chosen system. */
export function itemSteps(m: CatalogItem, ctx: StepContext): ItemPlan {
  const { os, base, home, torch, seen } = ctx
  const T = { ...TXT, ...(ctx.tx || {}) }
  const has = ctx.has || (() => false)
  const join = ctx.join || simpleJoin
  const usual = join(home, '.claude')
  const claudeDir = ctx.claudeDir || usual
  const i = m.i
  const steps: Step[] = []
  const ai = goesIntoAi(m.kind) ? ctx.ai || 'claude' : null
  // Curation blocked it (security-phase-2 R13): no steps, before any other check, in any AI and on any system.
  if (isBlockedItem(m)) return { status: 'skip', reason: T.blocked, steps, ai }
  // Of an install type only a newer app knows, or in need of one (catalog-validate-download.md R24, R25).
  if (m.newer || m.needsNewer?.length) return { status: 'skip', reason: T.newer((m.needsNewer ?? []).join(', ')), steps, ai }
  if (!m.os[os]) return { status: 'skip', reason: T.noOs(os), steps, ai }
  const toShell = (cmd: string, cwd: string): Step | null => {
    const k = marketplaceState(cmd, seen)
    if (k === 2) return null
    return { type: 'shell', cmd: os === 'win' ? cmdQuotes(winMcp(cmd)) : cmd, cwd, lenient: k === 1 }
  }
  // The analyzed commit (R25): a fresh clone is taken to it; a folder that already existed stays as it is. Off until the
  // update follows the commit too (`planned/security-phase-2.md` R3).
  const commit = (ctx.pinCommits ?? PIN_COMMITS) ? pinnedCommit(m) : null
  const checkout = (dir: string): Step[] => (commit ? checkoutSteps(dir, commit, { afterClone: true }) : [])
  if (ai && ai !== 'claude') {
    if (ctx.sandbox && m.kind === 'mcp') return { status: 'skip', reason: T.sandboxClaude, steps, ai }
    const r = aiRecipe(m, ai, { os, base, home, join, shell: toShell, checkout, tx: T })
    return 'skip' in r ? { status: 'skip', reason: r.skip, steps, ai } : { status: 'install', steps: r.steps, ai }
  }
  const limited = sandboxSteps(m, ctx, T, join)
  if (limited) return { ...limited, ai }
  const shell = (cmd: string, cwd: string) => {
    const s = toShell(cmd, cwd)
    if (s) steps.push(s)
  }
  const uvVenv = (cwd: string): Step => ({ type: 'exec', file: 'uv', args: ['venv', '--python', '3.11', '--allow-existing'], cwd })
  switch (i.t) {
    case 'cmd':
      ;(i.c || []).forEach((cmd) => shell(cmd, base))
      break
    case 'one': {
      const line = os === 'win' ? i.win : i.mac
      if (!line) return { status: 'skip', reason: T.noCmd(os), steps, ai }
      if (os === 'linux' && /^brew\s/.test(line) && !has('brew')) {
        steps.push({ type: 'msg', text: T.linuxBrew(m.name, line) })
        return { status: 'manual', steps, ai }
      }
      steps.push(
        os === 'win'
          ? { type: 'exec', file: 'powershell', args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', line], cwd: base }
          : { type: 'exec', file: 'bash', args: ['-c', line], cwd: base },
      )
      break
    }
    case 'open': {
      const url = os === 'win' ? i.win || i.mac : i.mac || i.win
      if (url) steps.push({ type: 'open', url })
      steps.push({ type: 'msg', text: (url ? T.opened(m.name) : '') + (i.msg || T.openHint) })
      break
    }
    case 'info':
      steps.push({ type: 'msg', text: i.msg || '' })
      break
    case 'rulefile':
      steps.push({ type: 'msg', text: T.rule(ruleCommand(m.id, ctx.ai)) })
      break
    case 'pip': {
      const dir = join(base, i.dir!)
      steps.push({ type: 'mkdir', path: dir }, uvVenv(dir))
      steps.push({ type: 'shell', cmd: pipInstallCmd(i.pkgs!, os), cwd: dir })
      break
    }
    case 'repo': {
      const dir = join(base, i.dir!)
      steps.push({ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url!, i.dir!], cwd: base, unlessExists: dir, cloneOf: i.url! })
      steps.push(...checkout(dir))
      if (i.venv) steps.push(uvVenv(dir))
      if (i.pipLocal) steps.push({ type: 'exec', file: 'uv', args: ['pip', 'install', '--torch-backend=auto', '.'], cwd: dir })
      for (const cmd of i.all || []) shell(cmd.replace(/\{TORCH\}/g, torch), dir)
      const msg = os === 'win' ? i.msgWin || i.msg : i.msgMac || i.msg
      if (msg) steps.push({ type: 'msg', text: msg })
      break
    }
    case 'skilldir': {
      const dest = join(claudeDir, 'skills', i.dir!)
      steps.push({ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url!, dest], cwd: base, unlessExists: dest, cloneOf: i.url! })
      steps.push(...checkout(dest))
      break
    }
    case 'agentfile': {
      const from = join(base, i.dir!)
      steps.push({ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url!, from], cwd: base, unlessExists: from, cloneOf: i.url! })
      steps.push(...checkout(from))
      steps.push({ type: 'agents', home, claudeDir, item: m.id, from, agents: i.agents!, label: T.agents(i.agents!, claudeDir === usual ? undefined : join(claudeDir, 'agents')) })
      break
    }
  }
  return { status: isManual(i) ? 'manual' : 'install', steps, ai }
}

const names = (list: { name: string }[]) => list.map((x) => x.name).join(', ')
const reason = (d: string) => d.replace(/\.$/, '').replace(/^./, (ch) => ch.toLowerCase())

export interface PlannedItem extends ItemPlan {
  m: CatalogItem
  /** Who pulled this dependency (null when the user chose it). */
  why: CatalogItem | null
}

/**
 * Plan warning type: risk in the security analysis, does not run on the PC, at the limit, unknown whether it runs,
 * large models, new project, PyTorch version, items of the private catalog, which nobody at Specialist Agent read, items whose
 * note says what comes without a fixed version, and the others that install the newest version there is.
 */
export type PlanNoticeKind = 'risk' | 'no' | 'slow' | 'none' | 'models' | 'new' | 'torch' | 'private' | 'updates' | 'newest'

export interface PlanNotice {
  k: PlanNoticeKind
  /** The items of the warning; `d` is the reason for the verdict (only in `no` and `slow`). */
  items: { m: CatalogItem; d?: string }[]
}

/**
 * The plan warnings, without text: the terminal shows them with `planWarnings` and the manager, in the window language.
 * They only look at the items not skipped.
 */
export function planNotices(items: readonly Pick<PlannedItem, 'm' | 'status'>[], cat: Pick<Catalog, 'starThreshold'>, index: Pick<CatalogIndex, 'byId'>, { pc, lang = 'pt' }: { pc: Partial<PC> | null; torch: string; lang?: CoreLang }): PlanNotice[] {
  const out: PlanNotice[] = []
  const add = (k: PlanNoticeKind, list: PlanNotice['items']) => {
    if (list.length) out.push({ k, items: list })
  }
  const active = items.filter((it) => it.status !== 'skip').map((it) => it.m)
  add('risk', active.filter((m) => securityLevel(m) === 'risk').map((m) => ({ m })))
  if (pc) {
    const judged = active.filter((m) => m.env.includes('app') || m.req.from).map((m) => ({ m, v: verdict(m, pc, index.byId, lang) }))
    const pick = (k: string) => judged.filter((x) => x.v.k === k)
    add('no', pick('no').map((x) => ({ m: x.m, d: reason(x.v.d) })))
    add('slow', pick('slow').map((x) => ({ m: x.m, d: reason(x.v.t) })))
    add('none', pick('none').map((x) => ({ m: x.m })))
  }
  add('models', active.filter((m) => m.models).map((m) => ({ m })))
  add('new', active.filter((m) => isNew(m, cat)).map((m) => ({ m })))
  add('torch', active.filter(hasTorch).map((m) => ({ m })))
  add('private', active.filter(isPrivate).map((m) => ({ m })))
  // One per item: the text is the item's own note, with the author's switch, what comes unfixed and when, or what to expect of the install.
  const told = active.filter((m) => (m.selfUpdate || m.unpinnedNote || m.installNote) && m.note)
  for (const m of told) add('updates', [{ m }])
  add('newest', active.filter((m) => !(m.unpinnedNote && m.note) && installsNewest(m)).map((m) => ({ m })))
  return out
}

/** Plan warnings as text, for the terminal. */
export function planWarnings(items: readonly Pick<PlannedItem, 'm' | 'status'>[], cat: Pick<Catalog, 'starThreshold'>, index: Pick<CatalogIndex, 'byId'>, opts: { pc: Partial<PC> | null; torch: string; lang?: CoreLang }): string[] {
  return planNotices(items, cat, index, opts).map((n) => noticeText(n, cat, opts.torch, opts.lang))
}

/** The private items' warning, in both languages (the other warnings are written by each interface). */
export const privateNotice = (list: string): Bilingual => ({
  pt: `Itens privados, sem verificação do Specialist Agent: ${list}. Confira o código antes de instalar.`,
  en: `Private items, not checked by Specialist Agent: ${list}. Check the code before installing.`,
})

function noticeText({ k, items }: PlanNotice, cat: Pick<Catalog, 'starThreshold'>, torch: string, lang: CoreLang = 'pt'): string {
  const list = names(items.map((x) => (lang === 'en' ? localize(x.m, lang) : x.m)))
  const withWhy = items.map((x) => `${localize(x.m, lang).name} (${x.d})`).join(', ')
  if (k === 'updates') return items.map((x) => localize(x.m, lang)).map((m) => `${m.name}: ${m.note}`).join(' ')
  if (lang === 'en') {
    switch (k) {
      case 'risk':
        return `The security analysis found risk in: ${list}. Read the item's alerts before installing.`
      case 'no':
        return `Do not run well on your PC: ${withWhy}. You can install them, but they will fail or be very slow.`
      case 'slow':
        return `At the limit on your PC: ${withWhy}.`
      case 'none':
        return `Unknown whether they run on your PC: ${list}. Check with: ${CLI} pc`
      case 'models':
        return `Download AI models of several GB the first time: ${list}. Leave free space on the disk.`
      case 'new':
        return `New projects, with fewer than ${cat.starThreshold} stars: ${list}. Check the code before installing.`
      case 'private':
        return privateNotice(list).en
      case 'newest':
        return `Install the newest version there is at that moment, which can be newer than the one analyzed: ${list}.`
      case 'torch':
        return `Programs with PyTorch will use the build for ${torch === 'cuda' ? 'NVIDIA graphics cards (cuda)' : 'the processor (cpu)'}.`
    }
  }
  switch (k) {
    case 'risk':
      return `A análise de segurança achou risco em: ${list}. Leia os alertas do item antes de instalar.`
    case 'no':
      return `Não rodam bem no seu PC: ${withWhy}. Dá para instalar, mas vai falhar ou ficar muito lento.`
    case 'slow':
      return `No limite no seu PC: ${withWhy}.`
    case 'none':
      return `Não sei se rodam no seu PC: ${list}. Veja com: ${CLI} pc`
    case 'models':
      return `Baixam modelos de IA de vários GB na primeira vez: ${list}. Deixe espaço livre no disco.`
    case 'new':
      return `Projetos novos, com menos de ${cat.starThreshold} estrelas: ${list}. Confira o código antes de instalar.`
    case 'torch':
      return `Programas com PyTorch vão usar a versão ${torch === 'cuda' ? 'para placa NVIDIA (cuda)' : 'para processador (cpu)'}.`
    case 'private':
      return privateNotice(list).pt
    case 'newest':
      return `Instalam a versão mais nova que houver na hora, que pode ser mais nova que a analisada: ${list}.`
  }
}

export interface PlanWeight {
  /** Always-on tokens the items add to every conversation, by the catalog's estimate (`tok`). */
  tokens: number
  /** Active items without an estimate: the total does not count them. */
  unknown: number
}

/** The weight in the conversation of what the plan installs (R28): items not skipped, only the ones with an estimate. */
export function planWeight(items: readonly Pick<PlannedItem, 'm' | 'status'>[]): PlanWeight {
  const active = items.filter((it) => it.status !== 'skip')
  const known = active.flatMap((it) => (typeof it.m.tok === 'number' ? [it.m.tok] : []))
  return { tokens: known.reduce((sum, n) => sum + n, 0), unknown: active.length - known.length }
}

export interface PlanOptions {
  os: OS
  /** Language of the warnings, and of the step texts when `tx`, `prereqTx` and `localize` are not given (default `pt`). */
  lang?: CoreLang
  /** Folder where the programs live (e.g.: ~/SpecialistAgent). */
  base: string
  home: string
  /** Claude Code's folder, for its skills and agents, when `CLAUDE_CONFIG_DIR` moves it (default `~/.claude`). */
  claudeDir?: string
  pc?: Partial<PC> | null
  has?: (cmd: string) => boolean
  /** true = has it, false = missing, null = cannot check. */
  hasPrereq?: (id: string) => boolean | null
  isRoot?: boolean
  tx?: Partial<PlanTexts>
  prereqTx?: Partial<PrereqTexts>
  localize?: (m: CatalogItem) => CatalogItem
  join?: JoinPath
  /** The AI the `skill`, `mcp`, `plugin` and `mod` items go into (default `claude`: the plan is the Claude Code one). */
  ai?: InstallAi
  /** Registers the connectors with limits (`sandboxed-connector.md` R12). */
  sandbox?: PlanSandbox | null
  /** The policies that apply (`core/team-policy.md` R8). Without it, nothing changes. */
  policy?: readonly PolicySource[]
}

export interface PrereqStatus {
  id: string
  label: string
  found: boolean | null
}

export interface Plan {
  os: OS
  /** The destination AI of the `skill`, `mcp`, `plugin` and `mod` items. */
  ai: InstallAi
  base: string
  home: string
  torch: string
  items: PlannedItem[]
  /** What the policy refuses. With any, `items` is empty: the whole request installs nothing. */
  refused: RefusedItem[]
  prereqs: PrereqStatus[]
  prereqSteps: Step[]
  /** The warnings without text, for whoever shows them in another language. */
  notices: PlanNotice[]
  warnings: string[]
  installsClaude: boolean
  hasPrereq: (id: string) => boolean | null
  labels: Record<string, string>
}

/**
 * The items without the dependencies that only skipped items asked for: the program of a connector that does not install
 * is not needed. Dependencies come before who asks for them, so it reads from the end.
 */
function withoutOrphans(items: readonly PlannedItem[], requested: readonly string[]): PlannedItem[] {
  const needed = new Set(requested)
  const out: PlannedItem[] = []
  for (const it of [...items].reverse()) {
    if (!needed.has(it.m.id)) continue
    if (it.status !== 'skip') (it.m.deps || []).forEach((d) => needed.add(d))
    out.unshift(it)
  }
  return out
}

/** Builds the full plan. opts.has and opts.hasPrereq check the computer (in the tests they are fakes). */
export function buildPlan(requested: readonly string[], cat: Catalog, index: CatalogIndex, opts: PlanOptions): Plan {
  const { os, pc = null, base, home, ai = 'claude', lang = 'pt' } = opts
  const tx = opts.tx ?? (lang === 'en' ? STEP_TX_EN : undefined)
  const prereqTx = opts.prereqTx ?? (lang === 'en' ? PRE_TX_EN : undefined)
  const has = opts.has || (() => false)
  const hasPrereq = opts.hasPrereq || (() => null)
  const resolved = resolveDeps(requested, index.byId)
  const why = resolved.why
  const refused = refusedItems(resolved.ids, index.byId, opts.policy ?? [], why)
  const ids = refused.length ? [] : resolved.ids
  const torch = torchFor(os, pc)
  const stepsOf = (list: readonly CatalogItem[]): PlannedItem[] => {
    const seen = new Set<string>()
    return list.map((m) => ({
      m,
      why: why[m.id] ? index.byId[why[m.id]!]! : null,
      ...itemSteps(opts.localize ? opts.localize(m) : localize(m, lang), { os, base, home, claudeDir: opts.claudeDir, torch, seen, has, tx, join: opts.join, ai, sandbox: opts.sandbox }),
    }))
  }
  const planned = stepsOf(ids.map((id) => index.byId[id]!))
  const kept = withoutOrphans(planned, requested)
  // The steps are made again without what left: it may have had the only line that adds a marketplace another item uses.
  const items = kept.length < planned.length ? stepsOf(kept.map((it) => it.m)) : kept
  const labels: Record<string, string> = { ...PRE_LABELS, ...cat.prerequisites }
  // A skipped item (no version or no command for the system) does not ask for a prerequisite. An item with a Cursor or
  // Codex recipe does not need Claude Code.
  const list = items
    .filter((it) => it.status !== 'skip')
    .map((it) => (it.ai && it.ai !== 'claude' ? { ...it.m, need: it.m.need.filter((x) => x !== 'claude') } : it.m))
  const prereqs = neededPrereqs(list, os).map((id) => ({ id, label: labels[id] || id, found: hasPrereq(id) }))
  const missing = prereqs.filter((p) => p.found === false).map((p) => p.id)
  const wantBrew = os === 'mac' && items.some((it) => it.status !== 'skip' && it.m.i.t === 'one' && /^brew\s/.test(it.m.i.mac || ''))
  const preSteps = prereqSteps(missing, os, { has, isRoot: !!opts.isRoot, wantBrew, tx: prereqTx }, labels)
  const notices = planNotices(items, cat, index, { pc, torch, lang })
  return {
    os,
    ai,
    base,
    home,
    torch,
    items,
    refused,
    prereqs,
    prereqSteps: preSteps,
    notices,
    warnings: notices.map((n) => noticeText(n, cat, torch, lang)),
    installsClaude: missing.includes('claude'),
    hasPrereq,
    labels,
  }
}
