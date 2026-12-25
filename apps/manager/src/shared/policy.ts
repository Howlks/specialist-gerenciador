// What the team policy of this computer says about what the window shows and changes (core/team-policy.md R14, R15). The
// rules are the core's; here they become what the window reads. Used by the agent and by the demo.
import { auditPolicy, heldItems, policyRefusal, refusalText, refusedItems, requiredItems, type PolicyFileAudit, type PolicySource } from '@specialist-agent/core/policy'
import type { CatalogItem } from './catalog.ts'
import { type Entry, type PolicyInfo, isOtherAi } from './types.ts'

type ById = Record<string, CatalogItem | undefined>
type Reason = { pt: string; en: string }

export interface PolicyFiles {
  files: PolicyFileAudit[]
  sources: PolicySource[]
}

const MAX_PROBLEMS = 5

/**
 * Why a change cannot happen, one reason per item; empty when it can. `enable`: catalog ids that would come in, turn on or
 * move to another version; `leave`: ids that would be removed or turned off. An invalid file stops every change.
 */
export function policyStops({ enable = [], leave = [] }: { enable?: readonly string[]; leave?: readonly string[] }, byId: ById, { files, sources }: PolicyFiles): Reason[] {
  const bad = files.filter((f) => !f.valid)
  if (bad.length)
    return bad.map((f) => ({
      pt: `A política deste computador tem problemas, e nada instala nem muda até ela ser corrigida: ${f.problems.slice(0, MAX_PROBLEMS).map((p) => p.pt).join('; ')}.`,
      en: `The policy of this computer has problems, and nothing installs or changes until it is fixed: ${f.problems.slice(0, MAX_PROBLEMS).map((p) => p.en).join('; ')}.`,
    }))
  if (!sources.length) return []
  const name = (id: string) => byId[id]?.name ?? id
  const nameEn = (id: string) => byId[id]?.en?.name ?? name(id)
  return [
    ...refusedItems([...new Set(enable)], byId, sources).map((r) => {
      const why = refusalText(r)
      return { pt: `A política não deixa usar ${name(r.id)}: ${why.pt}.`, en: `The policy does not allow ${nameEn(r.id)}: ${why.en}.` }
    }),
    ...heldItems([...new Set(leave)], byId, sources).map((r) => ({ pt: `A política exige ${name(r.id)}, então ele fica instalado e ligado.`, en: `The policy requires ${nameEn(r.id)}, so it stays installed and on.` })),
  ]
}

/** The policy as the window shows it, over what is installed; null without a file. `shown`: the path to display. */
export function policyInfo({ files, sources }: PolicyFiles, byId: ById, entries: readonly Entry[], shown: (file: string) => string): PolicyInfo | null {
  const file = files[0]
  if (!file) return null
  const info = { file: shown(file.file), problems: file.problems.slice(0, MAX_PROBLEMS) }
  if (!file.valid) return { ...info, refused: {}, required: [], missing: [], off: [], onlyAllowed: false }
  const idsOf = (e: Entry) => [...(e.itemId ? [e.itemId] : []), ...(e.runs ?? [])]
  const mine = entries.filter((e) => !isOtherAi(e))
  const ids = (list: readonly Entry[]) => [...new Set(list.flatMap(idsOf))]
  const required = requiredItems(sources).map((r) => r.id)
  const isOff = (id: string) => mine.some((e) => idsOf(e).includes(id)) && mine.filter((e) => idsOf(e).includes(id)).every((e) => e.enabled === false)
  const audit = auditPolicy(files, sources, byId, { kind: 'machine', present: ids(entries), satisfied: ids(mine), disabled: required.filter(isOff) })
  return {
    ...info,
    refused: Object.fromEntries(audit.refused.map((r) => [r.id, refusalText(r)])),
    required: heldItems(required, byId, sources).map((r) => r.id),
    // Only what "Instalar" could bring: in the catalog and not refused by the same policy.
    missing: audit.missing.filter((id) => byId[id] && !policyRefusal(byId[id], sources)),
    off: audit.disabled,
    onlyAllowed: sources.some((s) => !!s.policy.allowed),
  }
}
