// A computer with Claude Code in a home folder of its own, through the real controller and rpc: what the tests of two things
// with the same name share, in the agent and in the window.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, vi } from 'vitest'
import type { SaApi, SaEvent } from '../src/shared/api'
import { createClaude } from '../src/agent/claude'
import { createController } from '../src/agent/controller'
import { createEnv } from '../src/agent/env'
import { createRpc } from '../src/agent/rpc'
import { createRegistry, createSettings } from '../src/agent/store'
import type { Entry, Lang, ScanState } from '../src/shared/types'
import { tempFolder } from './temp-folder'

export type Config = Record<string, unknown>
export const conn = (name: string): Config => ({ type: 'http', url: `https://${name}.example.com/mcp`, headers: { Authorization: `Bearer ${name}-mark` } })

export const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
export const put = (f: string, v: unknown) => {
  mkdirSync(join(f, '..'), { recursive: true })
  writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v))
}
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))

/** `command: false` is a computer without `claude`. `before` runs when the command is called; its answer replaces the command's. */
export function claudeHome({ command = true, lang = 'en' as Lang } = {}) {
  const home = tempFolder('sa-same-name-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  mkdirSync(ctx.data, { recursive: true })
  mkdirSync(join(home, '.claude'), { recursive: true })
  const hook: { before?: (args: string[]) => unknown } = {}
  const calls: string[][] = []
  const listeners = new Set<(event: SaEvent, data: unknown) => void>()
  const trashed: string[] = []
  const removed = join(ctx.data, 'removed', 'claude', 'mcp')
  const live = (servers?: Record<string, Config>): Record<string, Config> => {
    if (servers) put(ctx.claudeJson, { other: 1, mcpServers: servers })
    return existsSync(ctx.claudeJson) ? json(ctx.claudeJson).mcpServers : {}
  }
  // What `claude mcp` does to the file: remove deletes the entry, add-json refuses a name that exists.
  const claude = async (args: string[]) => {
    const done = (out: string) => ({ ok: true, code: 0, out, err: '' })
    if (args[0] !== 'mcp') return done('')
    calls.push(args)
    const answer = await hook.before?.(args)
    if (answer) return answer
    const servers = live()
    if (args[1] === 'remove') {
      delete servers[args[2]!]
      live(servers)
      return done('removed')
    }
    const [name, text] = args.slice(-2) as [string, string]
    if (servers[name]) return { ok: false, code: 1, out: '', err: `MCP server ${name} already exists in user config` }
    live({ ...servers, [name]: JSON.parse(text) })
    return done('added')
  }
  const run = async (_c: string, args: string[] = []) => (command ? claude(args) : { ok: false, missing: true, code: 1, out: '', err: '' })
  const exec = { path: '', has: () => command, which: () => (command ? '/x/claude' : null), setPath: () => undefined, run, tool: run, killAll: () => undefined }
  const [settings, registry] = [createSettings(ctx), createRegistry(ctx)]
  const c = createController({ ctx, here: home, settings, registry, lang: () => lang, version: '1.0.0', emit: (event, data) => listeners.forEach((l) => l(event, data)), fetch: async () => Promise.reject(new Error('x')), openUrl: () => undefined, trash: async (p) => (trashed.push(p), '/t'), exec: exec as never })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account: { get: () => ({}), webSent: vi.fn() }, system: {}, autoLang: () => lang } as never)
  const call = (m: string, x: unknown[] = []) => rpc.call(m, x, { languages: [], confirmed: true }) as Promise<never>
  const entries = async (source = 'mcp'): Promise<Entry[]> => ((await call('scan')) as ScanState).entries.filter((e) => e.source === source)
  const act = async (method: 'toggle' | 'remove', key: string, ...rest: unknown[]) => {
    const { id } = (await call(method, [key, ...rest])) as { id: string }
    const job = () => c.jobs.list().find((x) => x.id === id) as unknown as { state: string; log: string[] }
    await vi.waitFor(() => expect(['done', 'error', 'manual']).toContain(job()?.state), { timeout: 15000 })
    return { ok: job().state === 'done', log: job().log.join('\n') }
  }
  /** How many files have that configuration, without the copies kept before a rewrite and the ones of what was removed. */
  const kept = (x: Config) => walk(home).filter((f) => !f.endsWith('.sa-bak') && !f.startsWith(removed) && readFileSync(f, 'utf8').includes(x.url as string)).length
  /** The configurations kept of what was removed. */
  const inTrash = (): Config[] => (existsSync(removed) ? walk(removed).map(json) : [])
  /** What the window calls: every method goes through the rpc, and the events come from the controller. */
  const api = new Proxy({} as SaApi, {
    get: (_, method: string) =>
      method === 'on'
        ? (event: SaEvent, fn: (data: never) => void) => {
            const l = (name: SaEvent, data: unknown) => void (name === event && fn(data as never))
            listeners.add(l)
            return () => listeners.delete(l)
          }
        : (...args: unknown[]) => call(method, args),
  })
  return { home, api, call, inTrash, ctx, hook, calls, trashed, live, entries, act, kept, direct: createClaude(ctx, exec as never) }
}
