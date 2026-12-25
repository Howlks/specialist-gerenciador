// The signature of a downloaded agent package (manager/agent-self-update.md R18 to R21): the build provenance attestation
// that the release run publishes next to the .tgz, checked here with the Sigstore library, without the `gh` tool.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { TrustedRoot } from '@sigstore/protobuf-specs'
import { askAgain, type Get } from '@specialist-agent/core/ask-again'
import { errorTextWithoutPath } from './log.ts'

const ISSUER = 'https://token.actions.githubusercontent.com'
const PROVENANCE = 'https://slsa.dev/provenance/v1'
/**
 * Who may sign: the release workflow of this repository, on a branch that releases. The file is accepted under its two
 * names, because `lancar-versao.yml` is being renamed to `release.yml` and an installed agent must accept both.
 */
export const RELEASE_IDENTITY = /^https:\/\/github\.com\/Howlks\/specialist-gerenciador\/\.github\/workflows\/(?:lancar-versao|release)\.yml@refs\/heads\/(?:main|v3)$/

const MAX_SIGNATURE = 1024 * 1024
const TIMEOUT = 15000
/** Where the Sigstore library keeps the trust root inside the folder it gets. */
const KEPT_ROOT = join('tuf-repo-cdn.sigstore.dev', 'targets', 'trusted_root.json')

/** `invalid`: there is no signature, or it does not match this package or this project. `unchecked`: it could not be checked now. */
export class SignatureError extends Error {
  readonly code: 'invalid' | 'unchecked'
  constructor(code: SignatureError['code'], message: string) {
    super(message)
    this.name = 'SignatureError'
    this.code = code
  }
}

export interface Root {
  root: TrustedRoot
  /** false: Sigstore did not answer, and this is the copy kept on disk or bundled with the library. */
  fresh: boolean
}

/** Sigstore's trust root, refreshed through TUF and kept in `dir`; without an answer, the kept or bundled copy. */
export async function trustedRoot(dir: string): Promise<Root> {
  const { getTrustedRoot } = await import('@sigstore/tuf')
  try {
    return { root: await getTrustedRoot({ cachePath: dir, retry: 1, timeout: TIMEOUT }), fresh: true }
  } catch {
    const { TrustedRoot } = await import('@sigstore/protobuf-specs')
    return { root: TrustedRoot.fromJSON(JSON.parse(readFileSync(join(dir, KEPT_ROOT), 'utf8'))), fresh: false }
  }
}

/** Checks a Sigstore bundle: the signature, who signed it and that it is about the file with this sha256. */
export async function checkBundle(text: string, sha256: string, { root, fresh }: Root, identity = RELEASE_IDENTITY): Promise<void> {
  const { bundleFromJSON } = await import('@sigstore/bundle')
  const { PolicyError, Verifier, VerificationError, toSignedEntity, toTrustMaterial } = await import('@sigstore/verify')
  let bundle: ReturnType<typeof bundleFromJSON>
  try {
    bundle = bundleFromJSON(JSON.parse(text))
  } catch {
    throw new SignatureError('invalid', 'the signature file is not a Sigstore bundle')
  }
  try {
    new Verifier(toTrustMaterial(root)).verify(toSignedEntity(bundle), { subjectAlternativeName: identity, extensions: { issuer: ISSUER } })
  } catch (e) {
    // With an old trust root, a signature made with a newer Sigstore key looks wrong without being wrong.
    const invalid = e instanceof PolicyError || (e instanceof VerificationError && fresh)
    throw new SignatureError(invalid ? 'invalid' : 'unchecked', `the signature was not accepted: ${errorTextWithoutPath(e)}`)
  }
  if (!signedDigests(bundle.content).includes(sha256)) throw new SignatureError('invalid', 'the signature is of another file')
}

/** The sha256 of each file a build provenance statement is about; empty for anything else. */
function signedDigests(content: { $case: string; dsseEnvelope?: { payload: Buffer } }): unknown[] {
  try {
    const statement = JSON.parse(content.dsseEnvelope!.payload.toString('utf8'))
    return statement.predicateType === PROVENANCE ? statement.subject.map((s: { digest?: { sha256?: unknown } }) => s.digest?.sha256) : []
  } catch {
    return []
  }
}

export interface SignatureRequest {
  /** Address of the package; the signature is the same address plus `.sigstore.json`. */
  url: string
  sha256: string
  /** Folder of the trust root. */
  dir: string
  fetch: typeof fetch
}

/** Checks the signature published next to the package. Throws SignatureError, also when there is none: every release is signed. */
export async function checkSignature(r: SignatureRequest): Promise<void> {
  const text = await downloadSignature(r)
  try {
    await checkBundle(text, r.sha256, await trustedRoot(r.dir))
  } catch (e) {
    if (e instanceof SignatureError) throw e
    throw new SignatureError('unchecked', `the signature could not be checked: ${errorTextWithoutPath(e)}`)
  }
}

async function downloadSignature({ url, fetch }: SignatureRequest): Promise<string> {
  const attempt = async (get: Get) => {
    const answer = await get(`${url}.sigstore.json`, { redirect: 'follow' })
    if (answer.status === 404) throw new SignatureError('invalid', 'the release has no signature file')
    if (!answer.ok) throw new SignatureError('unchecked', `the signature download answered ${answer.status}`)
    if (Number(answer.headers.get('content-length')) > MAX_SIGNATURE) {
      void answer.body?.cancel().catch(() => undefined)
      throw new SignatureError('invalid', 'the signature file is over the size limit')
    }
    return answer.text()
  }
  let body: string
  try {
    body = await askAgain(attempt, { fetch: fetch as Get, tryMs: TIMEOUT, totalMs: 2 * TIMEOUT })
  } catch (e) {
    if (e instanceof SignatureError) throw e
    throw new SignatureError('unchecked', `the signature could not be downloaded: ${errorTextWithoutPath(e)}`)
  }
  if (body.length > MAX_SIGNATURE) throw new SignatureError('invalid', 'the signature file is over the size limit')
  return body
}
