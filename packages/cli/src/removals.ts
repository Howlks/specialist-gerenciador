// The way back of `remove --undo` (core/cli-update-and-list.md R12). The record is the window's and the terminal's, in the core
// (`@specialist-agent/core/node/removals`).
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { AgentFileError, installAgents, setAgents } from '@specialist-agent/core/node/agent-files'
import { samePlace } from '@specialist-agent/core/node/connector-configs'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { ruleInLibrary } from '@specialist-agent/core/node/instructions'
import { forgetMarketplace, knownMarketplaces, watchMarketplaces } from '@specialist-agent/core/node/marketplaces'
import { type PluginOffer, readPluginOffer } from '@specialist-agent/core/node/plugin-offer'
import { copyGone, type Removed } from '@specialist-agent/core/node/removals'
import { applyRule, planRuleReturn } from '@specialist-agent/core/node/rules-install'
import { removeTree } from '@specialist-agent/manager/agent/own-trash'
import { move, readJson } from 'specialist-context'
import { problemText } from './commands/rules-install.ts'
import { langOf, say as tx } from './lang.ts'
import type { Engine } from './manager-engine.ts'

/** The command that puts a global npm program back, in the version that left. */
export const npmInstall = (r: Extract<Removed, { kind: 'npm' }>) => ['install', '-g', r.version ? `${r.npm}@${r.version}` : r.npm]

type RemovedRule = Extract<Removed, { kind: 'rule' }>
const ruleEnv = (r: RemovedRule, ctl: ContextController) => ({ ...ctl.environment, project: r.project ?? null })
/** What comes back of a rule, planned again now. null: its copy does not have it any more. */
export const ruleReturn = (r: RemovedRule, ctl: ContextController) => planRuleReturn(ruleEnv(r, ctl), { name: r.name, ais: r.ais, file: r.from, copy: r.to, project: !!r.project })

const REPOSITORY = /^[\w.-]+\/[\w.-]+$/
export type RemovedPlugin = Extract<Removed, { kind: 'plugin' }>

/**
 * What a removed plugin comes back as: what its marketplace offers now, on this computer or, when the marketplace left too, in a
 * temporary copy of its repository. null when nothing says it (no internet, a plugin the marketplace no longer has).
 */
export async function pluginOfferNow(r: RemovedPlugin, { c, ctx }: Engine): Promise<PluginOffer | null> {
  const [name = '', market = ''] = r.plugin.split('@')
  if (Object.hasOwn(knownMarketplaces(ctx), market)) return c.claude.readOffer(r.plugin)
  const from = r.marketplace?.source ?? ''
  const url = REPOSITORY.test(from) ? `https://github.com/${from}` : /^https:\/\//.test(from) ? from : null
  const git = async (args: string[]) => (await c.exec.tool('git', args, { timeout: 120_000 })).code === 0
  if (!url) return existsSync(from) ? readPluginOffer(from, name, git) : null
  const temp = mkdtempSync(join(tmpdir(), 'sa-marketplace-'))
  try {
    const copy = await git(['clone', '--quiet', '--depth', '1', '--', url, join(temp, 'm')])
    return copy ? await readPluginOffer(join(temp, 'm'), name, git) : null
  } finally {
    await removeTree(temp).catch(() => undefined)
  }
}

/** The version of an offer, in words; null when nothing says it. */
export const offerVersion = (offer: PluginOffer | null | undefined): string | null => offer?.version ?? offer?.sha?.slice(0, 7) ?? null

/** Why it cannot come back, or null. */
export function undoProblem(r: Removed, ctl: ContextController): string | null {
  if (r.kind === 'files') {
    if (copyGone(r)) return tx('a cópia não está mais no lixo do aplicativo', "its copy is no longer in the app's trash")
    return existsSync(r.from) ? tx(`já existe algo em ${r.from}`, `there is already something at ${r.from}`) : null
  }
  if (r.kind === 'connector') {
    if (copyGone(r)) return tx('a cópia da configuração não existe mais', 'the copy of its configuration is gone')
    return ctl.items(r.ai).some((i) => i.kind === 'mcp' && i.scope === 'user' && i.name === r.name && ((r.ai === 'claude' && r.lever.mode === 'json' && r.lever.key[0] === 'mcpServers') || samePlace(i.lever, r.lever))) ? tx('já existe um conector com esse nome', 'there is already a connector with that name') : null
  }
  if (r.kind === 'rule') {
    if (copyGone(r)) return tx('a cópia do arquivo de antes não existe mais', 'the copy of the file from before is gone')
    if (r.project && !existsSync(r.project)) return tx(`a pasta do projeto não existe mais: ${r.project}`, `the project folder is gone: ${r.project}`)
    if (!r.project && r.ais.includes('claude') && ruleInLibrary(ctl, r.name)) return tx('há uma regra com esse nome guardada na biblioteca', 'a rule with that name is stored in the library')
    const plan = ruleReturn(r, ctl)
    if (!plan) return tx('a cópia guardada não tem mais a regra', 'the kept copy does not have the rule any more')
    const [problem] = plan.problems
    if (problem) return problemText(problem, r.name)
    return plan.targets.some((t) => t.action === 'same' || t.action === 'update') ? tx('a regra já está instalada', 'the rule is already installed') : null
  }
  return null
}

/** Brings one back. `shown`: what a plugin's marketplace offered when the person said yes. Returns the error, or null when it is back. */
export async function bringBackRemoved(r: Removed, engine: Engine, ctl: ContextController, shown?: PluginOffer | null): Promise<string | null> {
  const { c, ctx, registry } = engine
  const tool = async (file: 'claude' | 'npm', args: string[]) => {
    const out = await c.exec.tool(file, args, { timeout: 300_000 })
    if (out.missing) return tx(`o comando ${file} não foi encontrado`, `the ${file} command was not found`)
    return out.code === 0 ? null : (out.err || out.out).trim().slice(-600) || tx('o comando terminou com erro', 'the command ended with an error')
  }
  const claude = (...args: string[]) => tool('claude', ['plugin', ...args])
  try {
    if (r.kind === 'files') {
      move(r.to, r.from)
      const item = r.agents === undefined ? undefined : c.installedIndex.byId[r.catalogId ?? '']
      if (item) {
        installAgents({ home: ctx.home, claudeDir: ctx.claudeDir, item: item.id, from: r.from, agents: item.i.agents ?? [] })
        if (!r.agents) setAgents(ctx, item.id, false)
      }
    } else if (r.kind === 'connector') {
      const config = readJson<Record<string, unknown> | null>(r.copy, null)
      if (!config) return tx(`não consegui ler ${basename(r.copy)}`, `could not read ${basename(r.copy)}`)
      if (!ctl.library.operation(() => ctl.library.register(r.lever, config))) return tx('já existe um conector com esse nome', 'there is already a connector with that name')
    } else if (r.kind === 'rule') {
      const plan = ruleReturn(r, ctl)
      const bad = plan ? applyRule(ruleEnv(r, ctl), plan, { project: !!r.project }).find((x) => !x.ok) : null
      if (!plan || bad) return !bad?.error || bad.error === 'changed' ? tx('o arquivo mudou agora e ficou como estava', 'the file changed just now and was left as it is') : bad.error
    } else if (r.kind === 'npm') {
      const error = await tool('npm', npmInstall(r))
      if (error) return error
    } else if (r.kind === 'plugin') {
      const added = r.marketplace && !Object.hasOwn(knownMarketplaces(ctx), r.marketplace.name) ? r.marketplace : null
      if (added) {
        const record = watchMarketplaces(ctx)
        const error = await claude('marketplace', 'add', added.source)
        record()
        if (error) return error
      }
      // What comes in is what the marketplace has now, so that is what is judged, right before it does (core/team-policy.md R23).
      const stops = (offer: PluginOffer | null) => c.ops.offerStops({ itemId: r.catalogId ?? null, runs: r.runs ?? [] }, offer, langOf())
      const offer = await pluginOfferNow(r, engine)
      const [was, now] = [offerVersion(shown), offerVersion(offer)]
      const why = was !== now ? [tx(`o marketplace mudou agora: ${was ?? 'versão desconhecida'} virou ${now ?? 'versão desconhecida'}. Rode de novo para ver o que volta`, `the marketplace changed just now: ${was ?? 'unknown version'} became ${now ?? 'unknown version'}. Run this again to see what comes back`)] : stops(offer)
      if (why.length) {
        // The marketplace came only for this plugin: it does not stay without it.
        if (added && !(await claude('marketplace', 'remove', added.name))) forgetMarketplace(ctx, added.name)
        return why.join(' ')
      }
      const error = (await claude('install', r.plugin, '--scope', r.scope)) ?? (r.enabled ? null : await claude('disable', r.plugin))
      if (error) return error
      const late = await c.claude.arrived(r.plugin, r.scope, stops)
      if (late.length) return late.join(' ')
    }
  } catch (err) {
    return err instanceof AgentFileError ? tx(err.message, err.en) : err instanceof Error ? err.message : String(err)
  }
  if (r.mark && r.catalogId) registry.mark(r.catalogId, r.mark)
  return null
}
