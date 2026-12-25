// The layers of the security analysis (`planned/security-phase-2.md` R14): the single list the site report, the guides and
// the analysis outside the catalog use. Each finding falls in one layer, and each layer says whether it ran for the item.
// The install lines and the registry packages the analysis queries live here too, so the scripts and the report read the
// same rule (`scripts/security-rules.mjs` imports them).
import { installLines } from './pinning.ts'
import { INSTRUCTION_FILE } from './release-changes.ts'
import type { InstallSpec } from './types.ts'

export const SECURITY_LAYERS = ['instalacao', 'instrucoes', 'codigo', 'pacotes', 'reputacao'] as const
export type SecurityLayer = (typeof SECURITY_LAYERS)[number]

/** The findings that come from the repository's stats, not from reading it (`scripts/security-rules.mjs`, `buildSecurity`). */
export const REPUTATION_FINDINGS = ['sem-licenca', 'nao-comercial', 'arquivado', 'parado', 'novo'] as const
const REPUTATION_CHECKS = ['licenca', 'manutencao', 'popular', 'comunidade']

/** The command lines the `comandos` check reads: the install lines, plus `uv pip install` of a `pip` item. */
export const installationLines = (i: unknown): string[] => {
  const spec = (i && typeof i === 'object' ? i : {}) as Partial<InstallSpec> & { pkgs?: unknown }
  return [...installLines(spec), typeof spec.pkgs === 'string' && spec.pkgs ? `uv pip install ${spec.pkgs}` : ''].filter(Boolean)
}

const NPX = /\b(?:npx|bunx|pnpm\s+dlx)\s+((?:-[\w-]+\s+)*)((?:@[\w.-]+\/)?[a-zA-Z0-9][\w.-]*)(?:@([\w.-]+))?(?![\w.\-:+/])/g
const UVX = /\buvx\s+((?:(?:--python|-p|--with|--index-url|--extra-index-url|--index)\s+\S+\s+|-(?!-from\b)[\w-]+\s+)*)(?:--from\s+(\S+)\s+)?(?:-[\w-]+\s+)*([a-zA-Z0-9][\w.-]*)(?:(?:==|@)([\w.]+))?(?![\w.\-:+/])/g

export interface RegistryPackage {
  eco: 'npm' | 'PyPI'
  nome: string
  /** The exact version written, or null. */
  versao: string | null
}

/**
 * The npm and PyPI packages a command text runs through `npx`, `bunx`, `pnpm dlx` or `uvx`: the ones the analysis queries.
 * Local paths and git or URL addresses are left out: a name followed by ":", "+" or "/" (github:owner/repo,
 * git+https://..., https://..., owner/repo) is not a registry package.
 */
export function packagesOf(text: unknown): RegistryPackage[] {
  const list: RegistryPackage[] = []
  const add = (eco: RegistryPackage['eco'], nome: string | undefined, version: string | undefined) => {
    const versao = version && /^\d/.test(version) ? version : null
    if (nome && !list.some((p) => p.eco === eco && p.nome === nome)) list.push({ eco, nome, versao })
  }
  const t = String(text || '')
  for (const m of t.matchAll(NPX)) add('npm', m[2], m[3])
  for (const m of t.matchAll(UVX)) {
    if (!m[2]) add('PyPI', m[3], m[4])
    else if (!/[/:]/.test(m[2])) {
      const from = /^([\w.-]+?)(?:\[[^\]]*\])?(?:==([\w.]+))?$/.exec(m[2])
      if (from) add('PyPI', from[1], from[2])
    }
  }
  return list
}

/** The plan runs a registry package the analysis queries (`itemPackages` in the scripts). */
export const runsPackage = (i: unknown): boolean => packagesOf(installationLines(i).join('\n')).length > 0

/** The layer of one finding: a package, a reputation finding, an instruction file, another file, or else the install commands. `agents` are files read as agents outside an `agents` folder. */
export function findingLayer(a: { id?: unknown; file?: unknown; package?: unknown }, agents?: ReadonlySet<string>): SecurityLayer {
  const filled = (v: unknown) => typeof v === 'string' && v.trim() !== ''
  if (filled(a.package)) return 'pacotes'
  if ((REPUTATION_FINDINGS as readonly unknown[]).includes(a.id)) return 'reputacao'
  if (filled(a.file)) return INSTRUCTION_FILE.test(String(a.file).trim()) || agents?.has(String(a.file)) ? 'instrucoes' : 'codigo'
  return 'instalacao'
}

type Finding = { id: string; file?: unknown; package?: unknown }
type Check = { id?: unknown; ok?: unknown }

export interface LayerResult<F> {
  id: SecurityLayer
  /**
   * Its checks have a result: `comandos` with an install line; `conteudo` for `instrucoes` and `codigo`; any of the four
   * reputation ones. `pacotes` follows `packagesRead`.
   */
  read: boolean
  findings: F[]
}

/**
 * The layers of an item, in the order of the list, with its findings. Null without `security`. `pacotes` only shows when the
 * plan runs a registry package or a finding names one, or the check
 * recorded where one was built (`security.packages`); it is read unless `packagesRead` is false (an analysis that could not
 * query the registries). A finding without a text id is dropped, as on the screens.
 */
export function securityLayers<F extends Finding = Finding>(
  m: { i?: unknown; security?: unknown } | null | undefined,
  { packagesRead = true, agents }: { packagesRead?: boolean; agents?: ReadonlySet<string> } = {},
): LayerResult<F>[] | null {
  const security = m?.security as { checks?: unknown; findings?: unknown; packages?: unknown } | null | undefined
  if (!security || typeof security !== 'object') return null
  const checks = (Array.isArray(security.checks) ? security.checks : []) as Check[]
  const ran = (ids: string[]) => checks.some((c) => !!c && ids.includes(c.id as string) && typeof c.ok === 'boolean')
  const findings = (Array.isArray(security.findings) ? security.findings : []).filter((a): a is F => !!a && typeof (a as Finding).id === 'string')
  const read: Record<SecurityLayer, boolean> = {
    // The catalog always gives `comandos` a result; with no install line there was nothing to read.
    instalacao: ran(['comandos']) && installationLines(m?.i).length > 0,
    instrucoes: ran(['conteudo']),
    codigo: ran(['conteudo']),
    pacotes: packagesRead,
    reputacao: ran(REPUTATION_CHECKS),
  }
  const of = (id: SecurityLayer) => findings.filter((a) => findingLayer(a, agents) === id)
  const withPackages = runsPackage(m?.i) || of('pacotes').length > 0 || (Array.isArray(security.packages) && security.packages.length > 0)
  return SECURITY_LAYERS.filter((id) => id !== 'pacotes' || withPackages).map((id) => ({ id, read: read[id], findings: of(id) }))
}
