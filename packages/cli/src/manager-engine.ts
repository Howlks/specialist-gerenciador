// The window's own code in the terminal (core/cli-update-and-list.md R1): the agent's controller and its calls, started inside this
// process, so `update`, `rollback`, `remove` and `list` do exactly what the window does. With the agent running, its queue
// comes first: nothing starts here while a job of the window runs, and the agent reads everything again at the end.
import { homedir } from 'node:os'
import { setLibraryLanguage } from '@specialist-agent/core/node/context-controller'
import { recordRemoval, type Removed } from '@specialist-agent/core/node/removals'
import { currentOS } from '@specialist-agent/core/hardware'
import type { Account } from '@specialist-agent/manager/agent/account/account'
import { type Controller, createController } from '@specialist-agent/manager/agent/controller'
import { type Ctx, createEnv } from '@specialist-agent/manager/agent/env'
import { createLog } from '@specialist-agent/manager/agent/log'
import { PolicyRefused } from '@specialist-agent/manager/agent/policy'
import { createRpc } from '@specialist-agent/manager/agent/rpc'
import { type RegistryStore, createRegistry, createSettings } from '@specialist-agent/manager/agent/store'
import { createSystem, moveToOwnTrash } from '@specialist-agent/manager/agent/system'
import type { SelfUpdate } from '@specialist-agent/manager/agent/update'
import type { Approval, BootData, Entry, Job } from '@specialist-agent/manager/shared/types'
import { agentPaths } from './agent/paths.ts'
import { agentFromState } from './agent/process.ts'
import { agentRpc, type CallRpc } from './agent/rpc.ts'
import { DIST, packageVersion } from './context.ts'
import { langOf, say as tx } from './lang.ts'
import { CLI, ask, c as color, fail, isYes, say, wrap } from './ui.ts'

const LIVE: readonly string[] = ['queued', 'running', 'waiting']
const LOG_LINES = 40

export interface Engine {
  c: Controller
  ctx: Ctx
  registry: RegistryStore
  /** One of the window's calls, confirmed: the terminal already asked. */
  call: (method: string, ...args: unknown[]) => Promise<unknown>
  /** Follows a job to its end, with each step as it starts. null when there was nothing to run. */
  run: (job: Job | null) => Promise<Job | null>
  /** What the jobs of this command removed, by the key of the entry, already in the record. */
  removed: Map<string, Removed>
  /** Tells the agent, when it is running, to read what changed. */
  done: () => Promise<void>
}

/** The agent that is running, asked whether it is free; `false` when it is not, already explained. */
async function agentFree(): Promise<CallRpc | null | false> {
  const agent = await agentFromState(agentPaths(currentOS(process.platform)).state)
  if (!agent) return null
  const call = agentRpc(agent.port, agent.token)
  try {
    const { jobs } = (await call('boot', [])) as BootData
    if (!jobs.some((j) => LIVE.includes(j.state))) return call
    fail(wrap(tx('O gerenciador está no meio de um trabalho. Espere ele terminar e rode de novo.', 'The manager is in the middle of a job. Wait for it to finish and run this again.'), 2))
  } catch (err) {
    fail(wrap(tx(`Não consegui falar com o agente: ${err instanceof Error ? err.message : String(err)}. Veja se ele está no ar: ${CLI} agent status`, `Could not talk to the agent: ${err instanceof Error ? err.message : String(err)}. Check whether it is running: ${CLI} agent status`), 2))
  }
  return false
}

/** A marketplace wants to run a command of its own: always asked, also with --yes (there is no answer without a terminal). */
async function approve(a: Approval): Promise<boolean> {
  say()
  if (a.text) say(color.yellow(wrap(a.text, 4)))
  say(wrap(JSON.stringify(a.command), 6))
  return isYes(await ask(tx('    Rodar este comando? [s/N] ', '    Run this command? [y/N] ')))
}

/** Reads what is installed. `changes: false` only reads, so the agent's queue does not matter. null: the reason is on the screen. */
export async function openEngine({ changes = true, home = homedir(), at }: { changes?: boolean; home?: string; /** All that this command removes is one removal in the record, with this mark. */ at?: string } = {}): Promise<Engine | null> {
  // Another home folder (the tests' controller) has no agent of its own to ask.
  const agent = changes && home === homedir() ? await agentFree() : null
  if (agent === false) return null
  setLibraryLanguage(langOf())
  // The open project's policy counts here too: the window has no project (core/team-policy.md R2).
  const ctx = { ...createEnv({ home }), policyFolder: process.cwd() }
  const saved = createSettings(ctx)
  if (saved.get().base) ctx.base = saved.get().base
  // The texts of the jobs come in the terminal's language, whatever the window's is.
  const settings = { ...saved, get: () => ({ ...saved.get(), lang: langOf() }) }
  const registry = createRegistry(ctx)
  const removed = new Map<string, Removed>()
  const get: typeof fetch = (url, init) => fetch(url, init)
  const c = createController({
    ctx,
    here: DIST,
    settings,
    registry,
    lang: langOf,
    namesIn: () => langOf(),
    version: packageVersion(),
    emit: () => undefined,
    log: createLog({ dir: ctx.logsDir }),
    fetch: get,
    openUrl: (url) => say(wrap(tx(`Abra: ${url}`, `Open: ${url}`), 4)),
    trash: async (path) => moveToOwnTrash(path, ctx.trashDir),
    onRemoved: (e: Entry, r: Removed) => {
      removed.set(e.key, r)
      recordRemoval(ctx.home, [r], at)
    },
  })
  const rpc = createRpc({
    c,
    ctx,
    settings,
    registry,
    system: createSystem({ os: ctx.os, env: process.env, home: ctx.home, ownTrash: ctx.trashDir }),
    autoLang: () => langOf(),
    fetch: get,
    // Only `boot` and the account's own calls use these two, and nothing here makes them.
    selfUpdate: {} as SelfUpdate,
    account: {} as Account,
  })
  await c.rescan()

  async function run(job: Job | null): Promise<Job | null> {
    if (!job) return null
    const shown = new Set<number>()
    for (;;) {
      const now = c.jobs.list().find((j) => j.id === job.id)
      if (!now) return null
      now.steps.forEach((s, i) => {
        if (shown.has(i) || !s.state || s.state === 'queued' || s.state === 'skipped') return
        shown.add(i)
        const text = s.label || s.text || s.cmd || s.path
        if (text) say(s.k === 'header' ? '  ' + color.cyan(text) : color.dim(wrap(text, 4)))
        // A page or a command for the person: the window has a button for it.
        if (s.k === 'open' && s.url && !s.auto) say(wrap(s.url, 6))
        if (s.k === 'copy' && s.cmd) say(wrap(s.cmd, 6))
      })
      if (now.state === 'waiting' && now.approval) c.jobs.answer(now.id, (await approve(now.approval)) ? now.approval.sha256 : null)
      // The queue lets go only after the read that follows the job, and the check of what changed comes after it.
      else if (!LIVE.includes(now.state) && !c.jobs.busy() && !c.stateForWindow().checking) {
        const lines = now.state === 'error' ? now.log.slice(-LOG_LINES) : now.log.filter((l) => l.startsWith('! '))
        for (const l of lines) say(color.dim('      ' + l))
        return now
      }
      await new Promise((r) => setTimeout(r, 60))
    }
  }

  return {
    c,
    ctx,
    registry,
    removed,
    run,
    call: (method, ...args) => rpc.call(method, args, { languages: [], confirmed: true }),
    done: async () => void (await agent?.('scan', []).catch(() => undefined)),
  }
}

/** The machine's policy refused inside the call (it is read again there): the reasons, printed. Anything else goes up. */
export function printPolicyRefused(err: unknown): number {
  if (!(err instanceof PolicyRefused)) throw err
  for (const r of err.reasons) fail(wrap(tx(r.pt, r.en), 2))
  say('  ' + tx('Nada mudou.', 'Nothing changed.'))
  return 1
}
