// The signature of the agent package (manager/agent-self-update.md R18 to R21), with a real attestation: the build provenance
// that GitHub Actions signed for a public release of the `gh` tool (cli/cli v2.108.0). Nothing here goes to the network.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hiccupServer, ok, status } from '@specialist-agent/core/test/hiccup-server'
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import { checkBundle, checkSignature, RELEASE_IDENTITY, trustedRoot, type Root } from '../../src/agent/signing'

const BUNDLE = readFileSync(join(import.meta.dirname, 'fixtures', 'gh-cli-provenance.sigstore.json'), 'utf8')
const SHA = 'd49bb99ea094b012a1581b318b393c405cca8ff6e3b7f062cfe5678b8bd7ecaf'
const GH_CLI = /^https:\/\/github\.com\/cli\/cli\/\.github\/workflows\/deployment\.yml@refs\/heads\/trunk$/
const url = 'https://github.com/Howlks/specialist-gerenciador/releases/download/v9.9.9/specialist-agent-9.9.9.tgz'

let dir = ''
let root: Root
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'sa-trust-'))
  // Sigstore out of reach: the root is the copy bundled with the library.
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('fetch failed')
  })
  root = await trustedRoot(dir)
})
afterAll(() => {
  vi.unstubAllGlobals()
  rmSync(dir, { recursive: true, force: true })
})

const fresh = () => ({ ...root, fresh: true })
const answering = (body: string, init?: ResponseInit) => vi.fn(async () => new Response(body, init)) as unknown as typeof fetch
const ask = (fetchFn: typeof fetch) => checkSignature({ url, sha256: SHA, dir, fetch: fetchFn })
/** The same bundle with one change in it. */
const changed = (edit: (b: { dsseEnvelope: { payload: string; signatures: { sig: string }[] } }) => void) => {
  const b = JSON.parse(BUNDLE)
  edit(b)
  return JSON.stringify(b)
}

describe('the attestation of a file', () => {
  test('without Sigstore, the bundled trust root is used and marked as not fresh', () => {
    expect(root.fresh).toBe(false)
  })

  test('a real one is accepted for its file and its workflow, even with the bundled root', async () => {
    await expect(checkBundle(BUNDLE, SHA, root, GH_CLI)).resolves.toBeUndefined()
  })

  test('another file, another project, a changed statement and a changed signature are refused', async () => {
    await expect(checkBundle(BUNDLE, 'a'.repeat(64), fresh(), GH_CLI)).rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('another file') })
    await expect(checkBundle(BUNDLE, SHA, fresh())).rejects.toMatchObject({ code: 'invalid' })
    // Signed by somebody else stays wrong with an old root too.
    await expect(checkBundle(BUNDLE, SHA, root)).rejects.toMatchObject({ code: 'invalid' })
    const statement = changed((b) => (b.dsseEnvelope.payload = Buffer.from(Buffer.from(b.dsseEnvelope.payload, 'base64').toString().replace(SHA, 'b'.repeat(64))).toString('base64')))
    await expect(checkBundle(statement, 'b'.repeat(64), fresh(), GH_CLI)).rejects.toMatchObject({ code: 'invalid' })
    const signature = changed((b) => (b.dsseEnvelope.signatures[0].sig = b.dsseEnvelope.signatures[0].sig.replace(/^.{12}/, 'MEUCIQDAAAAA')))
    await expect(checkBundle(signature, SHA, fresh(), GH_CLI)).rejects.toMatchObject({ code: 'invalid' })
    await expect(checkBundle('{}', SHA, fresh(), GH_CLI)).rejects.toMatchObject({ code: 'invalid' })
  })

  test('with an old trust root, a signature that fails is "could not check", not "wrong"', async () => {
    const empty = { root: { ...root.root, tlogs: [], timestampAuthorities: [], certificateAuthorities: [], ctlogs: [] }, fresh: false }
    await expect(checkBundle(BUNDLE, SHA, empty, GH_CLI)).rejects.toMatchObject({ code: 'unchecked' })
    await expect(checkBundle(BUNDLE, SHA, { ...empty, fresh: true }, GH_CLI)).rejects.toMatchObject({ code: 'invalid' })
  })

  test('only the release workflow of this repository signs, under its two names and on a release branch', () => {
    const at = (path: string) => RELEASE_IDENTITY.test(`https://github.com/${path}`)
    expect(at('Howlks/specialist-gerenciador/.github/workflows/lancar-versao.yml@refs/heads/v3')).toBe(true)
    expect(at('Howlks/specialist-gerenciador/.github/workflows/release.yml@refs/heads/main')).toBe(true)
    expect(at('Howlks/specialist-gerenciador/.github/workflows/validar.yml@refs/heads/v3')).toBe(false)
    expect(at('Howlks/specialist-gerenciador/.github/workflows/release.yml@refs/heads/feat/x')).toBe(false)
    expect(at('Howlks/specialist-gerenciador/.github/workflows/release.yml@refs/pull/1/merge')).toBe(false)
    expect(at('Howlks/specialist-agent/.github/workflows/release.yml@refs/heads/main')).toBe(false)
    expect(at('evil/x/https://github.com/Howlks/specialist-gerenciador/.github/workflows/release.yml@refs/heads/v3')).toBe(false)
  })
})

describe('the signature next to the package', () => {
  test('asks for the package address plus .sigstore.json; a Release without it is refused', async () => {
    const f = answering('', { status: 404 })
    await expect(ask(f)).rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('no signature') })
    expect(vi.mocked(f).mock.calls[0][0]).toBe(`${url}.sigstore.json`)
  })

  test('offline, a server error or a download cut in the middle: could not check', async () => {
    const offline = (async () => {
      throw new TypeError('fetch failed')
    }) as unknown as typeof fetch
    await expect(ask(offline)).rejects.toMatchObject({ code: 'unchecked' })
    await expect(ask(answering('', { status: 503 }))).rejects.toMatchObject({ code: 'unchecked' })
  })

  test('a hiccup is asked again; a missing file and a refused one are not (core/download-retry.md)', async () => {
    const server = await hiccupServer([status(503), ok(BUNDLE)])
    // The answer came: what is refused now is the signature of another project, and no longer the download.
    await expect(ask(server.fetch)).rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('not accepted') })
    expect(server.asked).toHaveLength(2)
    await server.close()
    const missing = await hiccupServer([status(404), ok(BUNDLE)])
    await expect(ask(missing.fetch)).rejects.toMatchObject({ code: 'invalid', message: expect.stringContaining('no signature') })
    expect(missing.asked).toHaveLength(1)
    await missing.close()
  })

  test('a page instead of a signature, one over the size limit and one of another project are refused', async () => {
    await expect(ask(answering('<html></html>'))).rejects.toMatchObject({ code: 'invalid' })
    await expect(ask(answering('x'.repeat(1024 * 1024 + 1)))).rejects.toMatchObject({ code: 'invalid' })
    await expect(ask(answering('x', { headers: { 'content-length': String(1024 * 1024 + 1) } }))).rejects.toMatchObject({ code: 'invalid' })
    await expect(ask(answering(BUNDLE))).rejects.toMatchObject({ code: 'invalid' })
  })
})
