// The sample of a team for the demo (`?scenario=team`): a private catalog with one skill and one pack that mixes it with a
// public item, and a policy that requires them and forbids another one. The address is a reserved example domain: nothing here exists.
import type { PolicyFiles } from '../../../../shared/policy'
import { policyStops } from '../../../../shared/policy'
import { AgentError } from '../http'
import type { Catalog, CatalogItem } from '../../../../shared/catalog'
import type { PrivateCatalogInfo } from '../../../../shared/types'

export const DEMO_PRIVATE: PrivateCatalogInfo = { url: 'https://git.example.com/time/catalogo', items: 1, packs: 1, problems: [] }

const FILE = '~/.specialist-agent/policy.json'
export const DEMO_POLICY: PolicyFiles = {
  files: [{ scope: 'machine', file: FILE, sha256: null, valid: true, problems: [] }],
  sources: [{ scope: 'machine', file: FILE, policy: { version: 1, forbidden: { items: ['roblox', 'ida-mcp'], owners: [] }, required: ['superpowers', 'time-revisao'] } }],
}
export const NO_POLICY: PolicyFiles = { files: [], sources: [] }

/** Refuses a change as the agent does. */
export function demoPolicyCheck(change: Parameters<typeof policyStops>[0], byId: Record<string, CatalogItem | undefined>, policy: PolicyFiles): void {
  const reasons = policyStops(change, byId, policy)
  if (reasons.length) throw new AgentError('error', 'policy', reasons)
}

export function addDemoPrivate(cat: Catalog): void {
  const item = {
    id: 'time-revisao', name: 'Revisão do time', kind: 'skill', env: ['ccpc'], repo: 'time/revisao', private: true, sub: 'As regras de revisão do time', what: 'Confere cada mudança pela lista do time antes de pedir a revisão.',
    lvl: 'easy', cats: ['code'], need: ['git'], deps: [], os: { win: 1, mac: 1, linux: 1 }, req: { any: 1 }, i: { t: 'skilldir', url: 'https://git.example.com/time/revisao', dir: 'time-revisao' },
    en: { name: 'Team review', sub: "The team's review rules", what: "Checks each change against the team's list before asking for a review." },
  }
  cat.items.unshift(item as unknown as Catalog['items'][number])
  cat.packs.unshift({ id: 'time-comeco', name: 'Começo do time', goal: 'O que toda pessoa do time instala no primeiro dia.', theme: 'dev', mods: ['time-revisao', 'superpowers'], private: true, en: { name: 'Team start', goal: 'What everyone on the team installs on the first day.' } } as unknown as Catalog['packs'][number])
}
