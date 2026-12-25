// Runs the install plan in the terminal, step by step, and shows the summary.
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { AI_LABEL, readMcpAdd, type OtherAi } from '@specialist-agent/core/ai-recipe'
import { AgentFileError, installAgents } from '@specialist-agent/core/node/agent-files'
import { checkClone } from '@specialist-agent/core/node/clone'
import { MARKETPLACE_ADD, watchMarketplaces } from '@specialist-agent/core/node/marketplaces'
import { runText, type Plan, type PlannedItem } from '@specialist-agent/core/plan'
import type { McpServerConfig, OS, Step } from '@specialist-agent/core/types'
import { createEnv } from '@specialist-agent/manager/agent/env'
import { openController } from '../context-controller.ts'
import { CLI, c, say, tilde, wrap } from '../ui.ts'
import { stepText } from './print.ts'
import { say as tx } from '../lang.ts'

const pathKey = () => Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') || 'PATH'

/** Freshly installed programs (uv, Claude Code, Homebrew) live in these folders. */
function extendPath(os: OS, home: string, more: string[] = []) {
  const key = pathKey()
  const parts = (process.env[key] || '').split(delimiter).filter(Boolean)
  const extra = [join(home, '.local', 'bin'), ...more]
  if (os === 'mac') extra.push('/opt/homebrew/bin', '/usr/local/bin')
  if (os === 'linux') extra.push('/home/linuxbrew/.linuxbrew/bin')
  for (const p of extra) if (!parts.includes(p)) parts.push(p)
  process.env[key] = parts.join(delimiter)
}

function refreshPath(os: OS, home: string) {
  let more: string[] = []
  if (os === 'win') {
    try {
      const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"], { encoding: 'utf8', windowsHide: true })
      if (r.status === 0 && r.stdout) more = r.stdout.trim().split(';').filter(Boolean)
    } catch {
      // no PowerShell: continues with the current PATH
    }
  }
  extendPath(os, home, more)
}

/** The system error code (EACCES, ENOTDIR...), in parentheses, when there is one. */
const errorCode = (err: unknown) => {
  const code = (err as NodeJS.ErrnoException | null)?.code
  return code ? ` (${code})` : ''
}

/** Creates the folder; without permission (or with a file in the path), warns and returns false instead of throwing. */
function createFolder(path: string, indent: string): boolean {
  try {
    mkdirSync(path, { recursive: true })
    return true
  } catch (err) {
    say(c.red(tx(`${indent}Não consegui criar a pasta ${tilde(path)}${errorCode(err)}.`, `${indent}Could not create the folder ${tilde(path)}${errorCode(err)}.`)))
    return false
  }
}

/**
 * What the step did: `rodou` (touched the disk or ran a command), `pulou` (went on without changing anything:
 * warning, link, folder that already existed, marketplace already added) or `falhou` (stops the item).
 */
type Done = 'rodou' | 'pulou' | 'falhou'

/** Registers an MCP server in an AI other than Claude Code: the context controller's `register` (a fake one in the tests). */
export type Register = (ai: OtherAi, name: string, config: McpServerConfig) => { status: 'created' | 'exists' | 'stored'; file: string }

/** A configuration that cannot be read says nothing: `claude` gives its own error. */
const claudeHas = (name: string) => {
  try {
    return openController().hasClaudeConnector(name)
  } catch {
    return false
  }
}

const controllerRegister: Register = (ai, name, config) => openController().register(ai, name, config)

/** The `mcp` step: writes only that key; an existing key stays as it is (`manager/manage-cursor-and-codex.md` R13). */
function registerServer(s: Extract<Step, { type: 'mcp' }>, indent: string, register: Register): Done {
  say(c.dim(`${indent}${stepText(s)}`))
  try {
    const r = register(s.ai, s.name, s.config)
    if (r.status === 'created') {
      say(tx(`${indent}Registrei ${s.name} em ${tilde(r.file)}.`, `${indent}Registered ${s.name} in ${tilde(r.file)}.`))
      return 'rodou'
    }
    if (r.status === 'stored') say(c.dim(wrap(tx(`${s.name} está guardado na biblioteca do ${AI_LABEL[s.ai]}: não mexi. Para usar, devolva com ${CLI} library return ${s.name} --ai ${s.ai}.`, `${s.name} is stored in the ${AI_LABEL[s.ai]} library: left as it is. To use it, return it with ${CLI} library return ${s.name} --ai ${s.ai}.`), indent.length)))
    else say(c.dim(tx(`${indent}${s.name} já existe em ${tilde(r.file)}: não mexi.`, `${indent}${s.name} already exists in ${tilde(r.file)}: left as it is.`)))
    return 'pulou'
  } catch (err) {
    say(c.red(wrap(err instanceof Error ? err.message : String(err), indent.length)))
    return 'falhou'
  }
}

/**
 * `cloned`: the `unlessExists` folders whose step ran in this run (`afterClone` only runs for them, `core/install-plan.md` R26).
 * When an `afterClone` step fails, the folder this run cloned is removed, so no clone stays at a commit that was not analyzed.
 */
function runStep(s: Step, indent: string, cloned: Set<string> = new Set(), register: Register = controllerRegister): Done {
  if (s.type === 'exec' && s.afterClone && !cloned.has(s.afterClone)) return 'pulou'
  const done = runOne(s, indent, register)
  if (done === 'rodou' && s.type === 'exec' && s.unlessExists) cloned.add(s.unlessExists)
  if (done === 'falhou' && s.type === 'exec' && s.afterClone) {
    cloned.delete(s.afterClone)
    try {
      rmSync(s.afterClone, { recursive: true, force: true, maxRetries: 3 })
      say(c.yellow(wrap(tx(`Apaguei a pasta ${tilde(s.afterClone)}, que acabei de clonar: ela não chegou ao commit analisado.`, `Deleted the folder ${tilde(s.afterClone)}, just cloned: it did not reach the analyzed commit.`), indent.length)))
    } catch (err) {
      say(c.red(wrap(tx(`Não consegui apagar a pasta ${tilde(s.afterClone)}${errorCode(err)}. Ela não está no commit analisado: apague antes de rodar de novo.`, `Could not delete the folder ${tilde(s.afterClone)}${errorCode(err)}. It is not at the analyzed commit: delete it before running again.`), indent.length)))
    }
  }
  return done
}

function runOne(s: Step, indent: string, register: Register): Done {
  if (s.type === 'mcp') return registerServer(s, indent, register)
  if (s.type === 'agents') {
    say(c.dim(wrap(s.label, indent.length)))
    try {
      return installAgents(s).length ? 'rodou' : 'pulou'
    } catch (err) {
      const why = err instanceof AgentFileError ? tx(err.message, err.en) : err instanceof Error ? err.message : String(err)
      say(c.red(wrap(why, indent.length)))
      return 'falhou'
    }
  }
  if (s.type === 'mkdir') {
    // A folder that already existed is not a leftover of this error: it may hold the previous installation.
    const alreadyExisted = existsSync(s.path)
    if (!createFolder(s.path, indent)) return 'falhou'
    return alreadyExisted ? 'pulou' : 'rodou'
  }
  if (s.type === 'msg') {
    say(c.yellow(wrap(s.text, indent.length)))
    return 'pulou'
  }
  if (s.type === 'open') {
    // Does not open the browser on its own: shows the link for the user to open whenever they want.
    say(tx(`${indent}Abra no navegador quando quiser: ${s.url}`, `${indent}Open in the browser when you want: ${s.url}`))
    return 'pulou'
  }
  if (s.type === 'exec' && s.unlessExists && existsSync(s.unlessExists)) {
    // A folder that already exists is only reused if it is a clone of the same address; nothing in it is changed.
    if (s.cloneOf && checkClone(s.unlessExists, s.cloneOf) !== 'mesmo') {
      say(c.red(wrap(tx(`A pasta ${tilde(s.unlessExists)} já existe e não é um clone de ${s.cloneOf}. Não mexi nela: mova ou apague a pasta e rode de novo.`, `The folder ${tilde(s.unlessExists)} already exists and is not a clone of ${s.cloneOf}. Left as it is: move or delete the folder and run again.`), indent.length)))
      return 'falhou'
    }
    say(c.dim(tx(`${indent}A pasta ${tilde(s.unlessExists)} já existe. Vou usar ela como está, sem atualizar.`, `${indent}The folder ${tilde(s.unlessExists)} already exists. Using it as it is, without updating.`)))
    return 'pulou'
  }
  if (s.cwd && !existsSync(s.cwd)) {
    say(c.red(tx(`${indent}A pasta ${tilde(s.cwd)} não existe.`, `${indent}The folder ${tilde(s.cwd)} does not exist.`)))
    return 'falhou'
  }
  // `claude mcp add` refuses a name that is there: installing again leaves the connector as it is, as in the other AIs.
  const connector = s.type === 'shell' ? readMcpAdd(s.cmd)?.name : undefined
  if (connector && claudeHas(connector)) {
    say(c.dim(tx(`${indent}${connector} já está no Claude Code: não mexi.`, `${indent}${connector} is already in Claude Code: left as it is.`)))
    return 'pulou'
  }
  say(c.dim(`${indent}$ ${stepText(s)}`))
  const lenient = s.type === 'shell' && !!s.lenient
  // A marketplace that was not there before our install leaves with its last plugin (core/cli-update-and-list.md R11).
  const recordMarketplaces = s.type === 'shell' && MARKETPLACE_ADD.test(s.cmd) ? watchMarketplaces(createEnv({ home: homedir() })) : null
  let r: Pick<SpawnSyncReturns<Buffer>, 'status' | 'error'>
  try {
    r = s.type === 'exec' ? spawnSync(s.file, s.args, { cwd: s.cwd, stdio: 'inherit' }) : spawnSync(s.cmd, { cwd: s.cwd, stdio: 'inherit', shell: true })
  } catch (err) {
    r = { status: null, error: err as Error }
  }
  recordMarketplaces?.()
  if (r.error) {
    const code = (r.error as NodeJS.ErrnoException).code
    say(c.red(tx(`${indent}Não consegui rodar ${s.type === 'exec' ? s.file : 'o comando'}${code === 'ENOENT' ? ': programa não encontrado' : ''}.`, `${indent}Could not run ${s.type === 'exec' ? s.file : 'the command'}${code === 'ENOENT' ? ': program not found' : ''}.`)))
    return lenient ? 'pulou' : 'falhou'
  }
  if (r.status !== 0) {
    if (lenient) {
      say(c.dim(tx(`${indent}Seguindo: esse marketplace provavelmente já estava adicionado.`, `${indent}Going on: this marketplace was probably already added.`)))
      return 'pulou'
    }
    say(c.red(tx(`${indent}O comando terminou com erro${r.status != null ? ` (código ${r.status})` : ''}.`, `${indent}The command ended with an error${r.status != null ? ` (code ${r.status})` : ''}.`)))
    return 'falhou'
  }
  return 'rodou'
}

export interface Summary {
  ok: PlannedItem[]
  manual: PlannedItem[]
  skipped: PlannedItem[]
  failed: PlannedItem[]
}

/** Runs the plan in order and returns the summary. `register` writes the mcp steps (default: the context controller). */
export function executePlan(plan: Plan, { register = controllerRegister }: { register?: Register } = {}): Summary {
  if (!createFolder(plan.base, '  ')) {
    // Without the base folder nothing runs: every active item gets a problem and the summary comes out anyway.
    say(c.red(tx('  Nada foi instalado.', '  Nothing was installed.')))
    const summary: Summary = { ok: [], manual: [], skipped: plan.items.filter((it) => it.status === 'skip'), failed: plan.items.filter((it) => it.status !== 'skip') }
    printSummary(summary, plan, { noFolder: true })
    return summary
  }
  extendPath(plan.os, plan.home)
  const still = new Set<string>()
  if (plan.prereqSteps.length) {
    say()
    say('  ' + c.bold(tx('Preparando o computador', 'Getting the computer ready')))
    for (const s of plan.prereqSteps) runStep(s.type === 'exec' || s.type === 'shell' ? { ...s, cwd: s.cwd || plan.base } : s, '    ')
    refreshPath(plan.os, plan.home)
    for (const p of plan.prereqs) if (p.found === false && plan.hasPrereq(p.id) === false) still.add(p.id)
    if (still.size) say(c.yellow(wrap(tx(`Ainda não encontrei: ${[...still].map((id) => plan.labels[id] || id).join(', ')}. Se acabou de instalar, feche e abra o terminal e rode de novo.`, `Still not found: ${[...still].map((id) => plan.labels[id] || id).join(', ')}. If you just installed it, close and open the terminal and run again.`), 4)))
  }
  const summary: Summary = { ok: [], manual: [], skipped: [], failed: [] }
  const active = plan.items.filter((it) => it.status !== 'skip')
  let n = 0
  let withLeftovers = false
  for (const it of plan.items) {
    if (it.status === 'skip') {
      summary.skipped.push(it)
      continue
    }
    n++
    say()
    say('  ' + c.cyan(`[${n}/${active.length}] ${it.m.name}`))
    const lacking = it.m.need.filter((id) => still.has(id))
    if (lacking.length) say(c.yellow(tx(`    Atenção: falta ${lacking.map((id) => plan.labels[id] || id).join(', ')}. Pode não funcionar.`, `    Attention: ${lacking.map((id) => plan.labels[id] || id).join(', ')} is missing. It may not work.`)))
    // Steps that touched the disk before an error: nothing is undone on its own, so the user gets to know which ones.
    const ran: Step[] = []
    const cloned = new Set<string>()
    const ok = it.steps.every((s) => {
      const done = runStep(s, '    ', cloned, register)
      if (done === 'rodou') ran.push(s)
      return done !== 'falhou'
    })
    if (!ok) {
      summary.failed.push(it)
      say(c.red(tx(`    Algo deu errado em ${it.m.name}.`, `    Something went wrong with ${it.m.name}.`)))
      // A clone already removed after a failed checkout (runStep) is not a leftover.
      const left = ran.filter((s) => !(s.type === 'exec' && s.unlessExists && !existsSync(s.unlessExists)))
      if (left.length) {
        withLeftovers = true
        say(c.yellow(tx('    Não desfiz o que já tinha rodado antes do erro. Ficou no lugar:', '    What had already run before the error was not undone. Left in place:')))
        for (const s of left) say(c.dim(`      ${s.type === 'mkdir' || s.type === 'agents' ? '' : '$ '}${stepText(s)}`))
      }
    } else if (it.status === 'manual') {
      summary.manual.push(it)
      say(c.yellow(tx(`    ${it.m.name}: termine pela página ou pasta indicada.`, `    ${it.m.name}: finish on the page or folder shown.`)))
    } else {
      summary.ok.push(it)
      say(c.green(tx(`    ✓ ${it.m.name} pronto.`, `    ✓ ${it.m.name} done.`)))
    }
  }
  printSummary(summary, plan, { withLeftovers })
  return summary
}

function printSummary(s: Summary, plan: Plan, { noFolder = false, withLeftovers = false }: { noFolder?: boolean; withLeftovers?: boolean } = {}) {
  const list = (items: PlannedItem[]) => items.map((it) => it.m.name).join(', ')
  say()
  say('  ' + c.bold(tx('Resumo', 'Summary')))
  if (s.ok.length) say(c.green(wrap(tx(`Prontos: ${list(s.ok)}`, `Done: ${list(s.ok)}`), 4)))
  if (s.manual.length) say(c.yellow(wrap(tx(`Termine pela página ou pasta indicada: ${list(s.manual)}`, `Finish on the page or folder shown: ${list(s.manual)}`), 4)))
  if (s.skipped.length) {
    const why = s.skipped.map((it) => it.m.name + (it.reason ? ` (${it.reason})` : '')).join(', ')
    say(c.dim(wrap(tx(`Pulados: ${why}`, `Skipped: ${why}`), 4)))
  }
  if (s.failed.length) say(c.red(wrap(tx(`Com problema: ${list(s.failed)}. Suba a tela para ver o erro de cada um${withLeftovers ? ' e o que ficou no lugar' : ''}.`, `With a problem: ${list(s.failed)}. Scroll up to see the error of each one${withLeftovers ? ' and what was left in place' : ''}.`), 4)))
  if (noFolder) return
  say(tx(`    Tudo ficou na pasta ${tilde(plan.base)}`, `    Everything is in the folder ${tilde(plan.base)}`))
  const usage = [...s.ok, ...s.manual].filter((it) => it.m.run)
  if (usage.length) {
    say()
    say('  ' + c.bold(tx('Como usar', 'How to use')))
    for (const it of usage) say(wrap(`${it.m.name}: ${runText(it.m, plan.torch)}`, 4))
  }
  if (plan.installsClaude) {
    say()
    say(wrap(tx('Primeira vez com o Claude Code? Abra um terminal novo e digite claude para entrar na sua conta.', 'First time with Claude Code? Open a new terminal and type claude to sign in to your account.'), 2))
  }
}
