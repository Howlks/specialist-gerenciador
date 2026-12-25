// Whether this computer applies the limits, with the reason in the language of the terminal. The trial is the core's.
import { protectedPaths as paths, sandboxReady as ready } from '@specialist-agent/core/node/sandbox-ready'
import { claudeDir } from '../context.ts'
import { say } from '../lang.ts'

export type Ready = { ok: true; bwrap: string } | { ok: false; why: string }

export const protectedPaths = (): string[] => paths(claudeDir())

export async function sandboxReady(...args: Parameters<typeof ready>): Promise<Ready> {
  const r = await ready(...args)
  return r.ok ? r : { ok: false, why: say(r.why.pt, r.why.en) }
}
