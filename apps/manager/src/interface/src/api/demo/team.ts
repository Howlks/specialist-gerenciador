// The sample of a team for the demo (`?scenario=team`): a private catalog with one skill and one pack that mixes it with a
// public item. The address is a reserved example domain: nothing here exists.
import type { Catalog } from '../../../../shared/catalog'
import type { PrivateCatalogInfo } from '../../../../shared/types'

export const DEMO_PRIVATE: PrivateCatalogInfo = { url: 'https://git.example.com/time/catalogo', items: 1, packs: 1, problems: [] }

export function addDemoPrivate(cat: Catalog): void {
  const item = {
    id: 'time-revisao', name: 'Revisão do time', kind: 'skill', env: ['ccpc'], repo: 'time/revisao', private: true, sub: 'As regras de revisão do time', what: 'Confere cada mudança pela lista do time antes de pedir a revisão.',
    lvl: 'easy', cats: ['code'], need: ['git'], deps: [], os: { win: 1, mac: 1, linux: 1 }, req: { any: 1 }, i: { t: 'skilldir', url: 'https://git.example.com/time/revisao', dir: 'time-revisao' },
    en: { name: 'Team review', sub: "The team's review rules", what: "Checks each change against the team's list before asking for a review." },
  }
  cat.items.unshift(item as unknown as Catalog['items'][number])
  cat.packs.unshift({ id: 'time-comeco', name: 'Começo do time', goal: 'O que toda pessoa do time instala no primeiro dia.', theme: 'dev', mods: ['time-revisao', 'superpowers'], private: true, en: { name: 'Team start', goal: 'What everyone on the team installs on the first day.' } } as unknown as Catalog['packs'][number])
}
