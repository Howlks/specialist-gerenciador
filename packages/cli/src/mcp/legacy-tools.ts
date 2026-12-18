// The 3.2.0 names of the context controller's MCP tools, kept only as hidden compatibility (planned/english-names.md, P2).
//
// Since english-names R26 the router has an English name, so a router 3.2.0 wrote is not found and tools/list no longer
// shows the old names; a call to one still works until R28 takes this file out.
//
// Why they still exist: the router skill that 3.2.0 wrote in the AIs' folders tells the AI to call
// these names, and an AI may also have them from an earlier conversation. The manager never rewrites that file on its
// own (it is in another tool's folder, and the library removes it only while it is exactly what was created), so:
// - a call to an old name always works: its parameters are read under the old and the new names, and the reply is the
//   English tool's;
// - tools/list shows the old names only while such a router is visible to the client's AI (a client lets the AI call only
//   listed tools), each with one short line, so the context of everyone else does not grow.
// The old router leaves when the library empties (the library deletes it, as it was created); the next one has the English
// names. This file is the only source file that lists the old names; packages/cli/test/legacy-tools.test.ts checks them.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MANAGER_ROUTER_NAME } from '@specialist-agent/core/node/context-controller'
import { claudePaths, codexPaths, cursorPaths, type Ai, type Environment } from 'specialist-context'

/** Old tool → the English tool and its parameters' old names (old → English). */
export const LEGACY_TOOLS: Readonly<Record<string, { tool: string; params: Readonly<Record<string, string>> }>> = {
  achar_skills: { tool: 'find_skills', params: { tarefa: 'task', limite: 'limit' } },
  carregar_skill: { tool: 'load_skill', params: {} },
  ativar_perfil: { tool: 'activate_profile', params: { nome: 'name' } },
}

const OLD_NAMES = new RegExp(`\\b(?:${Object.keys(LEGACY_TOOLS).join('|')})\\b`)

/** The arguments of an old call under the English names (an English name that also came wins). */
export function currentArgs(old: string, args: Record<string, unknown>): Record<string, unknown> {
  const params = Object.hasOwn(LEGACY_TOOLS, old) ? LEGACY_TOOLS[old]!.params : {}
  const entries = Object.entries(args)
  const renamed = entries.filter(([k]) => Object.hasOwn(params, k)).map(([k, v]): [string, unknown] => [params[k]!, v])
  // fromEntries: the later entry wins, and no key reaches a prototype.
  return Object.fromEntries([...renamed, ...entries.filter(([k]) => !Object.hasOwn(params, k))])
}

type Schema = { properties?: Record<string, unknown>; required?: string[] } & Record<string, unknown>

/** The tools/list entries of the old names: one short line and the old parameter names, as the old router describes them. */
export function legacyToolList(current: readonly { name: string; inputSchema: unknown }[]): { name: string; description: string; inputSchema: Schema }[] {
  return Object.entries(LEGACY_TOOLS).flatMap(([old, { tool, params }]) => {
    const t = current.find((x) => x.name === tool)
    if (!t) return []
    const schema = t.inputSchema as Schema
    const back = Object.fromEntries(Object.entries(params).map(([pt, en]) => [en, pt]))
    const rename = (k: string) => (Object.hasOwn(back, k) ? back[k]! : k)
    const properties = Object.fromEntries(Object.entries(schema.properties || {}).map(([k, v]) => [rename(k), v]))
    const required = schema.required?.map(rename)
    return [{ name: old, description: `Same as ${tool}.`, inputSchema: { ...schema, properties, ...(required ? { required } : {}) } }]
  })
}

/** Every file where the AI reads a router skill or rule, as the manager's router plans look for it. */
function routerFiles(ai: Ai, env: Environment): string[] {
  const skill = (folder: string) => join(folder, MANAGER_ROUTER_NAME, 'SKILL.md')
  if (ai === 'claude') return [skill(claudePaths(env).skills)]
  if (ai === 'codex') {
    const p = codexPaths(env)
    return [p.skills, p.legacySkills].map(skill)
  }
  const p = cursorPaths(env)
  const rule = env.project ? [join(env.project, '.cursor', 'rules', `${MANAGER_ROUTER_NAME}.mdc`)] : []
  return [...[p.skills, p.agents, p.claude, p.codex].map(skill), ...rule]
}

/** A router that names the old tools is visible to this AI (only reads; an unreadable file does not count). */
export function legacyRouterVisible(ai: Ai | null, env: Environment): boolean {
  if (!ai) return false
  return routerFiles(ai, env).some((f) => {
    try {
      return existsSync(f) && OLD_NAMES.test(readFileSync(f, 'utf8'))
    } catch {
      return false
    }
  })
}
