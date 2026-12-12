// `skill validate <path>` (spec core/create-skill.md R14): the format check and the security read of a SKILL.md that
// already exists, the same ones `skill create` runs before saving, and the read of the rest of its folder (R16). It only
// reads: the file through one descriptor, up to the 300 KB of the catalog's read limit, the names in its folder, to warn
// when there is no license, and the folder's other files through `analisarPasta` without network.
import { closeSync, fstatSync, openSync, readdirSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { overallLevel, type FoundPackage } from '../../../../scripts/security-read.mjs'
import { analisarPasta, type Leitura } from './analise.ts'
import { FILE_MAX_BYTES, checkSkill, readCapped, scanSkill, skillHeader, type FormatCheck, type SecurityRead, type SkillFinding } from './skill-draft.ts'

/** A file name of a license, without its extension, lowercase (`LICENSE`, `LICENSE.md`, `COPYING.txt`). */
const LICENSE_NAMES = new Set(['license', 'licence', 'copying', 'unlicense'])

export type ValidateErrorId = 'missing' | 'no-skill-file' | 'unreadable'

export interface SkillValidation {
  /** The SKILL.md read (the path given, or `<folder>/SKILL.md`). */
  file: string
  format: FormatCheck
  /** Null when the file is over the read limit: it is not read, so not scanned. */
  security: SecurityRead | null
  /** The header's `name` and `description` (`skill publish`, R17); empty when not read or missing. */
  header: { name: string; description: string }
  /** The rest of the skill's folder (R16): what was read, the findings outside the SKILL.md and the packages, not checked. */
  folder: FolderRead
  /** No format error and a security level `ok`, in the SKILL.md and in the rest of the folder: the exit code 0. */
  ok: boolean
}

export interface FolderRead {
  read: Leitura
  level: SecurityRead['level']
  findings: (SkillFinding & { file: string | null })[]
  /** Found in the folder's configuration; without network none is checked in the registry or OSV. */
  packages: FoundPackage[]
}

/** The skill's folder read as the catalog reads a skill, without network; the SKILL.md's own findings are R5's. */
function readFolder(folder: string, file: string): FolderRead {
  const a = analisarPasta(folder, { rede: false, skill: true })
  const own = basename(file)
  const rest = a.achados.filter((x) => x.arquivo !== own)
  const findings = rest.map((x) => ({ id: x.id, level: x.nivel, line: x.linha ?? null, excerpt: x.trecho ?? '', file: x.arquivo ?? null }))
  return { read: a.leitura, level: overallLevel(rest), findings, packages: a.pacotesNaoConferidos }
}

const codeOf = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '')

/** Opens the file, or `<folder>/SKILL.md` for a folder; the folder is told apart by the descriptor itself, never by a stat of the path. */
function openSkill(path: string): { fd: number; file: string } | { error: ValidateErrorId } {
  const inFolder = () => {
    const file = join(path, 'SKILL.md')
    try {
      return { fd: openSync(file, 'r'), file }
    } catch (e) {
      return { error: codeOf(e) === 'ENOENT' ? 'no-skill-file' : 'unreadable' } as const
    }
  }
  let fd: number
  try {
    fd = openSync(path, 'r')
  } catch (e) {
    const code = codeOf(e)
    // Node opens a folder for reading on Windows, Mac and Linux; a system that refuses says EISDIR.
    if (code === 'EISDIR') return inFolder()
    return { error: code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : 'unreadable' }
  }
  let folder = false
  try {
    folder = fstatSync(fd).isDirectory()
  } catch {
    closeSync(fd)
    return { error: 'unreadable' }
  }
  if (!folder) return { fd, file: path }
  closeSync(fd)
  return inFolder()
}

/** No file in the folder is a license (`sem-licenca`, the catalog's id): a warning, it does not change the exit code. */
function hasLicense(folder: string): boolean {
  try {
    return readdirSync(folder).some((n) => LICENSE_NAMES.has(n.toLowerCase().split('.')[0]!))
  } catch {
    return false
  }
}

/** The format check (R4) and the security read (R5) of an existing SKILL.md or skill folder (R14). Reads only. */
export function validateSkill(path: string): SkillValidation | { error: ValidateErrorId } {
  const opened = openSkill(resolve(path))
  if ('error' in opened) return opened
  let read: { bytes: Buffer; over: boolean }
  try {
    read = readCapped(opened.fd, FILE_MAX_BYTES)
  } catch {
    return { error: 'unreadable' }
  } finally {
    closeSync(opened.fd)
  }
  const folder = dirname(opened.file)
  const warnings: FormatCheck['warnings'] = []
  let format: FormatCheck
  let security: SecurityRead | null = null
  let header = { name: '', description: '' }
  if (read.over) format = { errors: [{ id: 'file-too-large' }], warnings }
  else {
    const text = new TextDecoder('utf-8').decode(read.bytes)
    format = checkSkill(text, { folder: basename(folder) })
    security = scanSkill(text)
    header = skillHeader(text)
  }
  if (!hasLicense(folder)) format.warnings.push({ id: 'sem-licenca' })
  const rest = readFolder(folder, opened.file)
  return { file: opened.file, format, security, header, folder: rest, ok: !format.errors.length && security?.level === 'ok' && rest.level === 'ok' }
}
