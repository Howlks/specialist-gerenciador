// The text of a catalog rule (docs/specs/core/rules-in-catalog.md R4): downloaded from the commit the catalog names, and
// used only when its bytes are the ones curation read.
import { createHash } from 'node:crypto'
import { codeNotRead, isBlockedItem } from '../filters.ts'
import { pinnedCommit } from '../pinning.ts'
import type { CatalogItem } from '../types.ts'
import { MAX_RULE_BYTES, parseRule, type Rule } from './rules-install.ts'

export const RULE_TIMEOUT_MS = 20_000

/**
 * `blocked`: curation blocked it; `notAnalyzed`: the scan did not read this exact text; `network`: no answer; `status`: an
 * answer other than 200, a redirect included; `tooBig`; `text`: not UTF-8, or with a null byte; `changed`: not the bytes
 * of the catalog.
 */
export type RuleSourceErrorCode = 'blocked' | 'notAnalyzed' | 'network' | 'status' | 'tooBig' | 'text' | 'changed'

export class RuleSourceError extends Error {
  readonly code: RuleSourceErrorCode
  constructor(code: RuleSourceErrorCode, detail = '') {
    super(detail || code)
    this.name = 'RuleSourceError'
    this.code = code
  }
}

export type RuleItem = Pick<CatalogItem, 'id' | 'repo' | 'i'> & { security?: unknown }

/** The one address a rule comes from. */
export const ruleUrl = (m: RuleItem): string => `https://raw.githubusercontent.com/${m.repo}/${m.i.commit}/${m.i.file!.split('/').map(encodeURIComponent).join('/')}`

/** The reason a rule cannot install, known before any download; null when it can. */
export function ruleStop(m: RuleItem): 'blocked' | 'notAnalyzed' | null {
  if (isBlockedItem(m)) return 'blocked'
  const commit = pinnedCommit(m)
  return commit && (m.security as { commit?: unknown } | null | undefined)?.commit === commit && !codeNotRead(m) ? null : 'notAnalyzed'
}

/** At most `MAX_RULE_BYTES`: a longer answer stops there, whatever its headers say. */
async function readBytes(res: Response): Promise<Buffer> {
  const parts: Uint8Array[] = []
  let size = 0
  const reader = res.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_RULE_BYTES) {
      await reader.cancel().catch(() => {})
      throw new RuleSourceError('tooBig')
    }
    parts.push(value)
  }
  return Buffer.concat(parts)
}

/** Downloads the rule and checks it: one `GET`, no redirect, nothing written. Throws `RuleSourceError` or `RuleError`. */
export async function downloadRule(m: RuleItem, { fetch: get = fetch, timeout = RULE_TIMEOUT_MS }: { fetch?: typeof fetch; timeout?: number } = {}): Promise<Rule> {
  const stop = ruleStop(m)
  if (stop) throw new RuleSourceError(stop)
  let bytes: Buffer
  try {
    const res = await get(ruleUrl(m), { redirect: 'manual', signal: AbortSignal.timeout(timeout), headers: { accept: 'text/plain' } })
    if (res.status !== 200 || res.redirected) throw new RuleSourceError('status', String(res.status))
    bytes = await readBytes(res)
  } catch (e) {
    if (e instanceof RuleSourceError) throw e
    const cause = (e as { cause?: { code?: string } }).cause?.code
    throw new RuleSourceError('network', cause ?? (e instanceof Error ? e.message : String(e)))
  }
  if (createHash('sha256').update(bytes).digest('hex') !== m.i.sha256) throw new RuleSourceError('changed')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new RuleSourceError('text')
  }
  if (text.includes('\0')) throw new RuleSourceError('text')
  return parseRule(m.id, text)
}