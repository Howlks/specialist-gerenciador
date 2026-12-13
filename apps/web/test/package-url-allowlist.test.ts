// The agent package URL rule lives in five places: isPackageUrl (apps/manager/src/agent/agent-package.ts),
// agentPackage in apps/web/src/lib/config.ts and in scripts/feed-app.mjs, and the two installers.
// The same cases run against every copy, so the five cannot drift apart.
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildAppFeed } from '../../../scripts/feed-app.mjs'
import { isPackageUrl } from '../../manager/src/agent/agent-package'
import { buildPublicConfig } from '@/lib/config'

const release = (repo: string, rest = 'v3.3.0/specialist-agent-3.3.0.tgz') => `https://github.com/${repo}/releases/download/${rest}`

const ACCEPTED = [release('Howlks/specialist-gerenciador'), release('HerbertJulio/specialist-agent', 'v3.2.0/specialist-agent-3.2.0.tgz')]

const REJECTED = [
  release('Howlks/specialist-agent'), // another repository (the context-controller lib), never this one
  release('HerbertJulio/specialist-gerenciador'),
  release('Howlks/specialist-agent-pro'),
  release('Howlks/other'),
  release('someone/specialist-gerenciador'),
  release('someone/specialist-agent'),
  release('Howlks-fake/specialist-gerenciador'),
  release('howlks/specialist-gerenciador'),
  release('Howlks/specialist-gerenciador', 'v3.3.0/extra/specialist-agent-3.3.0.tgz'),
  release('Howlks/specialist-gerenciador', 'specialist-agent-3.3.0.tgz'),
  release('Howlks/specialist-gerenciador', 'v3.3.0/specialist-agent-3.3.0.zip'),
  release('Howlks/specialist-gerenciador', 'v3.3.0/specialist-agent-3.3.0.tgz.exe'),
  'http://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  'https://evil.example/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  'https://github.com.evil.example/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  'https://github.com/Howlks/specialist-gerenciador/archive/v3.3.0/specialist-agent-3.3.0.tgz',
  // Only the exact string is accepted: no query, fragment, user info, host case change, port or dot segments.
  `${release('Howlks/specialist-gerenciador')}?x=1`,
  `${release('Howlks/specialist-gerenciador')}#x`,
  'https://user@github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  'https://GitHub.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  'https://github.com:443/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  'https://user@GitHub.com:443/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  'https://github.com/Howlks/specialist-agent/../specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  'https://github.com/Howlks/./specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz',
  // The tag and file segments only take the real release shape: fetch and Invoke-WebRequest turn `\` into `/`,
  // decode `%2e` and resolve dot segments, which would lead to another repository.
  release('Howlks/specialist-gerenciador', '..\\..\\..\\..\\Howlks\\specialist-agent\\releases\\download\\v1.0.0/specialist-agent-1.0.0.tgz'),
  release('Howlks/specialist-gerenciador', '..%5C..%5C..%5C..%5CHowlks%5Cspecialist-agent%5Creleases%5Cdownload%5Cv1.0.0/specialist-agent-1.0.0.tgz'),
  release('Howlks/specialist-gerenciador', '%2e%2e/%2e%2e/%2e%2e/%2e%2e/Howlks/specialist-agent/releases/download/v1.0.0/specialist-agent-1.0.0.tgz'),
  release('Howlks/specialist-gerenciador', '%2e%2e/specialist-agent-3.3.0.tgz'),
  release('Howlks/specialist-gerenciador', '../specialist-agent-3.3.0.tgz'),
  release('Howlks/specialist-gerenciador', 'v3.3.0/..tgz'),
  release('Howlks/specialist-gerenciador', 'v3.3.0/%2e.tgz'),
  release('Howlks/specialist-gerenciador', 'v3.3.0/a\\..\\..\\b.tgz'),
  release('Howlks/specialist-gerenciador', 'v3.3/specialist-agent-3.3.0.tgz'),
  release('Howlks/specialist-gerenciador', 'latest/specialist-agent-3.3.0.tgz'),
  '',
]

const CASES = [...ACCEPTED.map((url) => [url, true] as const), ...REJECTED.map((url) => [url, false] as const)]
const SHA = 'c'.repeat(64)
const readInstaller = (name: string) => readFileSync(join(__dirname, '..', 'public', name), 'utf8')

describe('package URL allowlist: the same rule in all five copies', () => {
  it.each(CASES)('isPackageUrl: %s -> %s', (url, ok) => {
    expect(isPackageUrl(url)).toBe(ok)
  })

  it.each(CASES)('site config (agentPackage): %s -> %s', (url, ok) => {
    expect(buildPublicConfig({ app: { versao: '3.3.0', agente: { url, sha256: SHA } } }).app.agente).toEqual(ok ? { url, sha256: SHA } : { url: '', sha256: '' })
  })

  it.each(CASES)('agent feed (scripts/feed-app.mjs): %s -> %s', (url, ok) => {
    expect(buildAppFeed({ config: { app: { versao: '3.3.0', agente: { url, sha256: SHA } } } }).app.agente).toEqual(ok ? { url, sha256: SHA } : { url: '', sha256: '' })
  })

  // One real Node start per case (37): they run a few at a time, and the limit is sized for a busy machine (about 7 s one
  // after the other on an idle Windows machine).
  it('install.sh: its real app.json check (the node -e script) gives the same answers', async () => {
    const sh = readInstaller('install.sh')
    const script = /INFO="\$\("\$NODE" -e '([^']*)' "\$TMP\/app\.json"\)"/.exec(sh)?.[1]
    expect(script).toContain('releases\\/download')
    const dir = mkdtempSync(join(tmpdir(), 'sa-allowlist-'))
    try {
      // Each case has its own app.json, so the runs never share a file.
      const check = (url: string, i: number) =>
        new Promise<boolean>((done) => {
          const file = join(dir, `app-${i}.json`)
          writeFileSync(file, JSON.stringify({ app: { versao: '3.3.0', agente: { url, sha256: SHA } } }))
          const p = spawn(process.execPath, ['-e', script!, file], { stdio: 'ignore', timeout: 60000 })
          p.on('error', () => done(false))
          p.on('close', (code) => done(code === 0))
        })
      const results: boolean[] = new Array(CASES.length)
      let next = 0
      const worker = async () => {
        while (next < CASES.length) {
          const i = next++
          results[i] = await check(CASES[i]![0], i)
        }
      }
      await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker))
      expect(results).toEqual(CASES.map(([, ok]) => ok))
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    }
  }, 120000)

  it('both installers refuse an uppercase sha256: lowercase hex only (R5)', () => {
    const sh = readInstaller('install.sh')
    const script = /INFO="\$\("\$NODE" -e '([^']*)' "\$TMP\/app\.json"\)"/.exec(sh)![1]!
    const dir = mkdtempSync(join(tmpdir(), 'sa-allowlist-'))
    try {
      const run = (sha256: string) => {
        const file = join(dir, 'app.json')
        writeFileSync(file, JSON.stringify({ app: { versao: '3.3.0', agente: { url: ACCEPTED[0], sha256 } } }))
        return spawnSync(process.execPath, ['-e', script, file], { encoding: 'utf8' }).status === 0
      }
      expect([run(SHA), run(SHA.toUpperCase())]).toEqual([true, false])
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    }
    const shaRule = /\$sha (-c?notmatch) '([^']+)'/.exec(readInstaller('install.ps1'))
    expect(shaRule?.[1]).toBe('-cnotmatch')
    expect([SHA, SHA.toUpperCase()].map((s) => new RegExp(shaRule![2]!).test(s))).toEqual([true, false])
  })

  const ps = readInstaller('install.ps1')
  const psRule = /\$url (-c?notmatch) '([^']+)'/.exec(ps)

  it('install.ps1: the pattern is case-sensitive and gives the same answers', () => {
    expect(psRule?.[1]).toBe('-cnotmatch')
    const pattern = new RegExp(psRule![2]!)
    expect(CASES.map(([url]) => pattern.test(url))).toEqual(CASES.map(([, ok]) => ok))
  })

  it.skipIf(process.platform !== 'win32')('install.ps1: real PowerShell gives the same answers', () => {
    const lines = CASES.map(([url]) => `[Console]::Out.WriteLine((-not ('${url}' ${psRule![1]} '${psRule![2]}')))`)
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(lines.join('\n'), 'utf16le').toString('base64')], { encoding: 'utf8', timeout: 60000 })
    expect(r.status).toBe(0)
    expect(r.stdout.split(/\r?\n/).filter(Boolean)).toEqual(CASES.map(([, ok]) => (ok ? 'True' : 'False')))
  }, 60000)
})
