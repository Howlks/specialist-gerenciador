// The agent package is the npm .tgz (folder "package/"). Here it is checked and extracted, without depending on the system tar.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, normalize, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'

/**
 * Accepted address to download the agent: only the Releases of this repository, over https.
 * This repository is Howlks/specialist-gerenciador. The old name HerbertJulio/specialist-agent redirects here
 * and stays accepted for the owner transition (see "Owner transition" in docs/PUBLISHING.md).
 * Howlks/specialist-agent is a different repository and is never accepted.
 * The same rule is copied in apps/web/src/lib/config.ts, scripts/feed-app.mjs and both installers
 * (apps/web/public/install.ps1 and install.sh); apps/web/test/package-url-allowlist.test.ts keeps them equal.
 * The whole raw string is matched, not a parsed URL, so query, user info, port and host case are refused.
 * The tag must be vX.Y.Z and the file name starts with a letter or digit and only has letters, digits, `.`, `_` and `-`:
 * fetch and Invoke-WebRequest turn `\` into `/`, decode `%2e` and resolve dot segments, so a looser segment
 * (`..\..\Howlks\specialist-agent\...`) would download from another repository.
 */
export function isPackageUrl(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\/github\.com\/(?:Howlks\/specialist-gerenciador|HerbertJulio\/specialist-agent)\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/.test(url)
}

export const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
export const isValidSha256 = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)

const text = (b: Buffer, start: number, end: number) => {
  const chunk = b.subarray(start, end)
  const zero = chunk.indexOf(0)
  return chunk.subarray(0, zero < 0 ? chunk.length : zero).toString('utf8')
}
const octal = (b: Buffer, start: number, end: number) => parseInt(text(b, start, end).trim() || '0', 8)

/** Safe path inside the destination: nothing absolute, no "..". */
export function safePath(name: string): string | null {
  const clean = name.replace(/\\/g, '/')
  if (!clean || isAbsolute(clean) || /^[A-Za-z]:/.test(clean)) return null
  const parts = clean.split('/').filter((p) => p && p !== '.')
  if (parts.some((p) => p === '..')) return null
  return parts.join(sep)
}

/** Extracts a .tgz (npm format: regular files and folders, with pax or GNU headers for long names). */
export function extractTgz(tgz: Uint8Array, destination: string): string[] {
  const tar = gunzipSync(tgz)
  const written: string[] = []
  let pos = 0
  let longName: string | null = null
  while (pos + 512 <= tar.length) {
    const header = tar.subarray(pos, pos + 512)
    if (header.every((b) => b === 0)) break
    const size = octal(header, 124, 136)
    const type = String.fromCharCode(header[156] || 48)
    const prefix = text(header, 345, 500)
    let name = longName || (prefix ? prefix + '/' : '') + text(header, 0, 100)
    longName = null
    const body = tar.subarray(pos + 512, pos + 512 + size)
    pos += 512 + Math.ceil(size / 512) * 512
    if (type === 'x' || type === 'L') {
      const long = type === 'L' ? body.toString('utf8').replace(/\0+$/, '') : /(?:^|\n)\d+ path=([^\n]*)\n/.exec(body.toString('utf8'))?.[1]
      if (long) longName = long
      continue
    }
    if (type === 'g') continue
    const rel = safePath(name)
    if (!rel) throw new Error(`unexpected path in the package: ${name}`)
    const target = normalize(join(destination, rel))
    if (type === '5') {
      mkdirSync(target, { recursive: true })
      continue
    }
    if (type !== '0' && type !== '\0' && type !== '7') throw new Error(`file type not accepted in the package: ${name}`)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, body)
    written.push(rel)
    name = ''
  }
  return written
}
