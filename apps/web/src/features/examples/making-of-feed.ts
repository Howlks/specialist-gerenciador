// The "how it was made" story of every example, as the example pages read it from /examples/making-of.json
// (docs/specs/site/example-pages.md R12). Built at export time from MAKING_OF and the catalog: catalog items get their
// names in both languages and whether they belong to the example's pack, and the pack items that were not used are listed.
import { itemById, packById } from '@/lib/catalog'
import { createTranslator } from '@/lib/i18n/translate'
import { EXAMPLES, MAKING_OF, MAKING_OF_COMMON, type Bilingual, type MakingOfPrompt } from './examples'

export interface MakingOfFeedTool {
  name: Bilingual
  /** An item of the example's pack. */
  inPack: boolean
  did: Bilingual
}

export interface MakingOfFeedExample {
  date: string
  pack: { id: string; name: Bilingual }
  /** The pack was not used to make it. */
  related: boolean
  prompts: readonly MakingOfPrompt[]
  tools: MakingOfFeedTool[]
  /** Items of the pack that were not used. */
  notUsed: Bilingual[]
  outside: Bilingual[]
  controls?: readonly { keys: Bilingual; does: Bilingual }[]
}

export interface MakingOfFeed {
  intro: Bilingual
  rules: Bilingual
  demo: Bilingual
  examples: Record<string, MakingOfFeedExample>
}

export function makingOfFeed(): MakingOfFeed {
  const pt = createTranslator('pt')
  const en = createTranslator('en')
  const examples: Record<string, MakingOfFeedExample> = {}
  for (const x of EXAMPLES) {
    const story = MAKING_OF[x.slug]
    const pack = packById(x.pack)
    if (!pack) throw new Error(`making-of ${x.slug}: pack ${x.pack} is not in the catalog`)
    const used = new Set(story.tools.flatMap((t) => (t.item ? [t.item] : [])))
    const tools = story.tools.map((t): MakingOfFeedTool => {
      if (t.item) {
        const m = itemById(t.item)
        if (!m) throw new Error(`making-of ${x.slug}: ${t.item} is not in the catalog`)
        return { name: [pt.name(m), en.name(m)], inPack: pack.mods.includes(t.item), did: t.did }
      }
      if (!t.name) throw new Error(`making-of ${x.slug}: a tool has neither an item nor a name`)
      return { name: [t.name, t.name], inPack: false, did: t.did }
    })
    examples[x.slug] = {
      date: x.date,
      pack: { id: pack.id, name: [pt.tx(pack, 'name') || pack.name, en.tx(pack, 'name') || pack.name] },
      related: x.madeWith.length === 0,
      prompts: story.prompts,
      tools,
      notUsed: pack.mods.filter((id) => !used.has(id)).flatMap((id) => {
        const m = itemById(id)
        return m ? [[pt.name(m), en.name(m)] as Bilingual] : []
      }),
      outside: [...MAKING_OF_COMMON.outside, ...story.outside],
      ...(story.controls ? { controls: story.controls } : {}),
    }
  }
  return { intro: MAKING_OF_COMMON.intro, rules: MAKING_OF_COMMON.rules, demo: MAKING_OF_COMMON.demo, examples }
}
