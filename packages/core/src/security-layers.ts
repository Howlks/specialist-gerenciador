// The layers of the security analysis (`planned/security-phase-2.md` R14): the single list the site report, the guides and
// the analysis outside the catalog use. Each finding falls in one layer, and each layer says whether it ran for the item.
import { installLines } from './pinning.ts'
import { INSTRUCTION_FILE } from './release-changes.ts'
import type { InstallSpec } from './types.ts'

export const SECURITY_LAYERS = ['instalacao', 'instrucoes', 'codigo', 'pacotes', 'reputacao'] as const
export type SecurityLayer = (typeof SECURITY_LAYERS)[number]

/** The findings that come from the repository's stats, not from reading it (`scripts/security-rules.mjs`, `buildSecurity`). */
export const REPUTATION_FINDINGS = ['sem-licenca', 'nao-comercial', 'arquivado', 'parado', 'novo'] as const
const REPUTATION_CHECKS = ['licenca', 'manutencao', 'popular', 'comunidade']

type Finding = { id: string; arquivo?: unknown; pacote?: unknown }
type Check = { id?: unknown; ok?: unknown }

const filled = (v: unknown) => typeof v === 'string' && v.trim() !== ''

/** The layer of one finding: a package, a reputation finding, an instruction file, another file, or else the install commands. */
export function findingLayer(a: { id?: unknown; arquivo?: unknown; pacote?: unknown }): SecurityLayer {
  if (filled(a.pacote)) return 'pacotes'
  if ((REPUTATION_FINDINGS as readonly unknown[]).includes(a.id)) return 'reputacao'
  if (filled(a.arquivo)) return INSTRUCTION_FILE.test(String(a.arquivo).trim()) ? 'instrucoes' : 'codigo'
  return 'instalacao'
}

/** A command of the plan runs a package the analysis queries: `npx`, `bunx`, `pnpm dlx` or `uvx` (`packagesOf` in the scripts). */
export const runsPackage = (i: unknown): boolean => installLines(i as Partial<InstallSpec> | null | undefined).some((l) => /\b(?:npx|bunx|pnpm\s+dlx|uvx)\s/.test(l))

export interface LayerResult<F> {
  id: SecurityLayer
  /** Its checks have a result: `comandos`; `conteudo` for `instrucoes` and `codigo`; any of the four reputation ones. `pacotes` is always read. */
  read: boolean
  findings: F[]
}

/**
 * The layers of an item, in the order of the list, with its findings. Null without `seg`. `pacotes` only shows when the
 * plan runs a package or a finding names one. A finding without a text id is dropped, as on the screens.
 */
export function securityLayers<F extends Finding = Finding>(m: { i?: unknown; seg?: unknown } | null | undefined): LayerResult<F>[] | null {
  const seg = m?.seg as { checks?: unknown; achados?: unknown } | null | undefined
  if (!seg || typeof seg !== 'object') return null
  const checks = (Array.isArray(seg.checks) ? seg.checks : []) as Check[]
  const ran = (ids: string[]) => checks.some((c) => !!c && ids.includes(c.id as string) && typeof c.ok === 'boolean')
  const findings = (Array.isArray(seg.achados) ? seg.achados : []).filter((a): a is F => !!a && typeof (a as Finding).id === 'string')
  const read: Record<SecurityLayer, boolean> = {
    instalacao: ran(['comandos']),
    instrucoes: ran(['conteudo']),
    codigo: ran(['conteudo']),
    pacotes: true,
    reputacao: ran(REPUTATION_CHECKS),
  }
  const of = (id: SecurityLayer) => findings.filter((a) => findingLayer(a) === id)
  const withPackages = runsPackage(m?.i) || of('pacotes').length > 0
  return SECURITY_LAYERS.filter((id) => id !== 'pacotes' || withPackages).map((id) => ({ id, read: read[id], findings: of(id) }))
}
