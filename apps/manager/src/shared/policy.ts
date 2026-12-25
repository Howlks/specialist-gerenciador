// What the team policy of this computer says about what the window shows and changes (core/team-policy.md R14, R15). The
// rules are the core's; here they become what the window reads. Used by the agent and by the demo.
import { type Changed, UNREAD, checkChange } from '@specialist-agent/core/change-check'
import { itemsBehind } from '@specialist-agent/core/connector-items'
import { blockedNote } from '@specialist-agent/core/filters'
import { auditPolicy, heldItems, policyRefusal, refusalText, requiredItems, type PolicyFileAudit, type PolicySource } from '@specialist-agent/core/policy'
import type { CatalogItem } from './catalog.ts'
import { type Entry, type PolicyInfo, type StatusInfo, isOtherAi } from './types.ts'

type ById = Record<string, CatalogItem | undefined>
type Reason = { pt: string; en: string }

export interface PolicyFiles {
  files: PolicyFileAudit[]
  sources: PolicySource[]
}

const MAX_PROBLEMS = 5

/**
 * Why a change cannot happen, one reason per item; empty when it can. `enable`: catalog ids that would come in, turn on or
 * move to another version, or the things themselves; `leave`: the ones that would be removed or turned off. An invalid file stops every change.
 */
export function policyStops({ enable = [], leave = [] }: { enable?: readonly (string | Changed)[]; leave?: readonly (string | Changed)[] }, byId: ById, { files, sources }: PolicyFiles): Reason[] {
  const bad = files.filter((f) => !f.valid)
  if (bad.length)
    return bad.map((f) => ({
      pt: `A política deste computador tem problemas, e nada instala nem muda até ela ser corrigida: ${f.problems.slice(0, MAX_PROBLEMS).map((p) => p.pt).join('; ')}.`,
      en: `The policy of this computer has problems, and nothing installs or changes until it is fixed: ${f.problems.slice(0, MAX_PROBLEMS).map((p) => p.en).join('; ')}.`,
    }))
  if (!sources.length) return []
  const things = (list: readonly (string | Changed)[]) => list.map((x) => (typeof x === 'string' ? { catalogId: x } : x))
  const check = checkChange({ enable: things(enable), leave: things(leave) }, sources, byId)
  const name = (id: string) => byId[id]?.name ?? id
  const nameEn = (id: string) => byId[id]?.en?.name ?? name(id)
  return [
    ...check.refused.map((r) => {
      const why = refusalText(r)
      return { pt: `A política não deixa usar ${name(r.id)}: ${why.pt}.`, en: `The policy does not allow ${nameEn(r.id)}: ${why.en}.` }
    }),
    ...(check.unread.length ? [{ pt: `A política deste computador não deixa: ${UNREAD.pt}.`, en: `The policy of this computer does not allow it: ${UNREAD.en}.` }] : []),
    ...check.required.map((r) => ({ pt: `A política exige ${name(r.id)}, então ele fica instalado e ligado.`, en: `The policy requires ${nameEn(r.id)}, so it stays installed and on.` })),
  ]
}

/** What an entry would be after its update: a plugin runs what its marketplace offers now, when the check could read it, and not what the installed one does. */
export const afterUpdate = (e: Pick<Entry, 'source' | 'itemId' | 'runs'>, status: StatusInfo | null | undefined): Changed => ({
  catalogId: e.itemId,
  runs: e.source === 'plugin' && status?.status === 'update' && status.runs !== undefined ? status.runs : e.runs,
})

/** Why an entry cannot be updated: our review blocked something of it (security-phase-2 R13), or the policy says no. */
export function updateStops(after: Changed, byId: ById, files: PolicyFiles): Reason[] {
  const blocked = checkChange({ enable: [after] }, [], byId).blocked.map((id) => {
    const m = byId[id]!
    const text = (label: string, name: string, note: string) => `${label.split('{}').join(name)}${note ? `: ${note.replace(/\.$/, '')}` : ''}.`
    return { pt: text('A curadoria bloqueou {}', m.name, blockedNote(m, 'pt')), en: text('Curation blocked {}', m.en?.name ?? m.name, blockedNote(m, 'en')) }
  })
  return [...blocked, ...policyStops({ enable: [after] }, byId, files)]
}

/** The entries that cannot be updated, by key, with the first reason: the window shows no button for them. */
export const noUpdates = (entries: readonly Entry[], statuses: Readonly<Record<string, StatusInfo>>, byId: ById, files: PolicyFiles): Record<string, Reason> =>
  Object.fromEntries(entries.flatMap((e) => (e.can.update ? updateStops(afterUpdate(e, statuses[e.key]), byId, files).slice(0, 1).map((why) => [e.key, why] as const) : [])))

/** The policy as the window shows it, over what is installed; null without a file. `shown`: the path to display. */
export function policyInfo({ files, sources }: PolicyFiles, byId: ById, entries: readonly Entry[], shown: (file: string) => string): PolicyInfo | null {
  const file = files[0]
  if (!file) return null
  const info = { file: shown(file.file), problems: file.problems.slice(0, MAX_PROBLEMS) }
  if (!file.valid) return { ...info, refused: {}, required: [], missing: [], off: [], onlyAllowed: false }
  const idsOf = (e: Entry) => itemsBehind({ catalogId: e.itemId, runs: e.runs })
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
    missing: audit.missing.filter((id) => byId[id] && !byId[id].newer && !policyRefusal(byId[id], sources)),
    off: audit.disabled,
    onlyAllowed: sources.some((s) => !!s.policy.allowed),
  }
}
