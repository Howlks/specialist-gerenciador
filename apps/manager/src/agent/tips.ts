// Community tips inside the agent (operations/community-tips.md R17): on start, the newest of the bundled copy
// (dist/tips.json) and the cache; once a day, the site's /tips.json with the feed's freshness rule (only a newer
// generatedAt replaces the cache). The tips never go to an MCP tool, the router or the plan (R19): only to the window.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readLimited } from '@specialist-agent/core/catalog'
import { EMPTY_TIPS, readTips } from '@specialist-agent/core/community-tips'
import type { TipsFile } from '../shared/types.ts'
import { type FetchLike, httpsOrigin, siteFile, validDate } from './catalog.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'

export { EMPTY_TIPS }

/** Larger than any real tips file: a bigger body is refused before parsing. */
export const MAX_TIPS_BYTES = 1024 * 1024

/** The bundled tips: next to the package (dist/tips.json) or, in source, at the repository root (catalog/tips.json). */
export function bundledTipsText(): string {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const f of [join(here, 'tips.json'), join(here, '..', '..', '..', '..', 'catalog', 'tips.json')]) if (existsSync(f)) return readFileSync(f, 'utf8')
  return ''
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** A file is usable when it passes the core check and has a readable `generatedAt` not more than 24 h in the future. */
const usable = (raw: unknown): TipsFile | null => {
  const file = readTips(raw)
  return file.generatedAt && validDate(file.generatedAt) ? file : null
}

/** On start: the newest of the bundled copy and the cache; a broken or future one is ignored; neither gives the empty file. */
export function loadTips(ctx: Pick<Ctx, 'tipsCache'>, bundled: string = bundledTipsText()): TipsFile {
  const candidates = [usable(parse(bundled)), usable(readJson<unknown>(ctx.tipsCache, null))].filter((f): f is TipsFile => !!f)
  candidates.sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt))
  return candidates[0] ?? EMPTY_TIPS
}

/** Downloads `<site>/tips.json`. Keeps it only if newer than the current one; any failure keeps what the agent has. */
export async function refreshTips(ctx: Pick<Ctx, 'tipsCache'>, site: string | undefined, fetchImpl: FetchLike, current?: TipsFile | null): Promise<TipsFile | null> {
  if (!site || !httpsOrigin(site)) return null
  try {
    const res = await fetchImpl(siteFile(site, 'tips.json'), { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    // The core's capped read: it counts bytes while reading and stops past the limit, with or without a content-length.
    const file = usable(JSON.parse(await readLimited(res, MAX_TIPS_BYTES)))
    if (!file) return null
    if (current?.generatedAt && validDate(current.generatedAt) && !(Date.parse(file.generatedAt) > Date.parse(current.generatedAt))) return null
    writeJson(ctx.tipsCache, file)
    return file
  } catch {
    return null
  }
}