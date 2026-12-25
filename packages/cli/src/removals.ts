// The way back of `remove --undo` (core/cli-update-and-list.md R12). The record is the window's and the terminal's, in the core
// (`@specialist-agent/core/node/removals`).
import { existsSync } from 'node:fs'
import { basename } from 'node:path'
import { AgentFileError, installAgents, setAgents } from '@specialist-agent/core/node/agent-files'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { knownMarketplaces, watchMarketplaces } from '@specialist-agent/core/node/marketplaces'
import { copyGone, type Removed } from '@specialist-agent/core/node/removals'
import { move, readJson } from 'specialist-context'
import { say as tx } from './lang.ts'
import type { Engine } from './manager-engine.ts'

/** The command that puts a global npm program back, in the version that left. */
export const npmInstall = (r: Extract<Removed, { kind: 'npm' }>) => ['install', '-g', r.version ? `${r.npm}@${r.version}` : r.npm]

/** Why it cannot come back, or null. */
export function undoProblem(r: Removed, ctl: ContextController): string | null {
  if (r.kind === 'files') {
    if (copyGone(r)) return tx('a cópia não está mais no lixo do aplicativo', "its copy is no longer in the app's trash")
    return existsSync(r.from) ? tx(`já existe algo em ${r.from}`, `there is already something at ${r.from}`) : null
  }
  if (r.kind === 'connector') {
    if (copyGone(r)) return tx('a cópia da configuração não existe mais', 'the copy of its configuration is gone')
    return ctl.items(r.ai).some((i) => i.kind === 'mcp' && i.scope === 'user' && i.name === r.name) ? tx('já existe um conector com esse nome', 'there is already a connector with that name') : null
  }
  return null
}

/** Brings one back. Returns the error, or null when it is back. */
export async function bringBackRemoved(r: Removed, { c, ctx, registry }: Engine, ctl: ContextController): Promise<string | null> {
  const tool = async (file: 'claude' | 'npm', args: string[]) => {
    const out = await c.exec.tool(file, args, { timeout: 300_000 })
    if (out.missing) return tx(`o comando ${file} não foi encontrado`, `the ${file} command was not found`)
    return out.code === 0 ? null : (out.err || out.out).trim().slice(-600) || tx('o comando terminou com erro', 'the command ended with an error')
  }
  const claude = (...args: string[]) => tool('claude', ['plugin', ...args])
  try {
    if (r.kind === 'files') {
      move(r.to, r.from)
      const item = r.agents === undefined ? undefined : c.index.byId[r.catalogId ?? '']
      if (item) {
        installAgents({ home: ctx.home, claudeDir: ctx.claudeDir, item: item.id, from: r.from, agents: item.i.agents ?? [] })
        if (!r.agents) setAgents(ctx, item.id, false)
      }
    } else if (r.kind === 'connector') {
      const config = readJson<Record<string, unknown> | null>(r.copy, null)
      if (!config) return tx(`não consegui ler ${basename(r.copy)}`, `could not read ${basename(r.copy)}`)
      if (!ctl.library.operation(() => ctl.library.register(r.lever, config))) return tx('já existe um conector com esse nome', 'there is already a connector with that name')
    } else if (r.kind === 'npm') {
      const error = await tool('npm', npmInstall(r))
      if (error) return error
    } else if (r.kind === 'plugin') {
      if (r.marketplace && !Object.hasOwn(knownMarketplaces(ctx), r.marketplace.name)) {
        const record = watchMarketplaces(ctx)
        const error = await claude('marketplace', 'add', r.marketplace.source)
        record()
        if (error) return error
      }
      const error = (await claude('install', r.plugin, '--scope', r.scope)) ?? (r.enabled ? null : await claude('disable', r.plugin))
      if (error) return error
    }
  } catch (err) {
    return err instanceof AgentFileError ? tx(err.message, err.en) : err instanceof Error ? err.message : String(err)
  }
  if (r.mark && r.catalogId) registry.mark(r.catalogId, r.mark)
  return null
}
