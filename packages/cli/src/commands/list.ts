// specialist-agent list [--ai <ai>] [--check] [--json]: what is installed in each AI, with its version and whether it has an update,
// from the window's own list (core/cli-update-and-list.md). It changes nothing; without --check it uses the last check.
import type { Entry, StatusInfo } from '@specialist-agent/manager/shared/types'
import { AIS, AI_NAME, type Ai } from 'specialist-context'
import { UsageError, flagText, type Flags } from '../args.ts'
import { readAi } from '../context-controller.ts'
import { getCatalog } from '../context.ts'
import { kindOf, ofAi, statusText, typedId, versionOf } from '../installed.ts'
import { say as tx } from '../lang.ts'
import { openEngine } from '../manager-engine.ts'
import { CLI, c, fail, relTime, say, wrap } from '../ui.ts'

type State = 'on' | 'off' | 'stored' | null

const stateOf = (e: Entry): State => (e.stored ? 'stored' : e.enabled === null ? null : e.enabled ? 'on' : 'off')

/** One item of `--json`: no path, no command line and no address, which may carry a secret. */
export interface ListedItem {
  id: string
  name: string
  kind: string
  ai: Ai | null
  alsoIn: Ai[]
  catalog: string | null
  version: string | null
  commit: string | null
  state: State
  status: StatusInfo['status'] | 'unchecked'
  latest: string | null
  ignored: string | null
  checkedAt: string | null
}

export const listed = (e: Entry, s: StatusInfo | undefined): ListedItem => ({
  id: typedId(e),
  name: e.name,
  kind: e.kind,
  ai: e.ai ?? null,
  alsoIn: e.alsoIn ?? [],
  catalog: e.itemId,
  version: e.version ?? null,
  commit: e.commit ?? null,
  state: stateOf(e),
  status: s?.status ?? 'unchecked',
  latest: s?.latest ?? null,
  ignored: s?.ignored ?? null,
  checkedAt: s?.checkedAt ?? null,
})

export async function cmdList(rest: string[], flags: Flags): Promise<number> {
  if (rest.length) throw new UsageError(tx(`O comando list não recebe "${rest[0]}". Use --ai, --check e --json.`, `The list command does not take "${rest[0]}". Use --ai, --check and --json.`))
  const ai = readAi(flagText(flags, 'ai'))
  const json = !!flags.json
  // With --json only the JSON goes to the output.
  if (flags.check && !process.env.SA_NO_NET) await getCatalog({ update: true }, json ? (line) => console.error(line) : say)
  const engine = await openEngine({ changes: false })
  if (!engine) return 1
  const { c: ctl } = engine
  const entries = ctl.entries.filter(ofAi(ai))
  if (flags.check && entries.length) {
    if (!json) say(c.dim(tx('  Verificando atualizações...', '  Checking for updates...')))
    await ctl.checkUpdates({ keys: entries.map((e) => e.key) })
  }
  const { statuses } = ctl.stateForWindow()
  const items = entries.map((e) => listed(e, statuses[e.key]))
  const checkedAt = items.flatMap((i) => i.checkedAt ?? []).sort().pop() ?? null
  if (json) {
    say(JSON.stringify({ version: 1, checkedAt, items }, null, 2))
    return 0
  }
  if (!entries.length) {
    fail(wrap(ai && ai !== 'all' ? tx(`Nada instalado no ${AI_NAME[ai]}.`, `Nothing installed in ${AI_NAME[ai]}.`) : tx('Nada instalado.', 'Nothing installed.'), 2))
    return 0
  }
  const groups: [string, Entry[]][] = [...AIS.map((x): [string, Entry[]] => [AI_NAME[x], entries.filter((e) => e.ai === x)]), [tx('Programas e pastas', 'Programs and folders'), entries.filter((e) => !e.ai)]]
  for (const [title, list] of groups) {
    if (!list.length) continue
    say()
    say(`  ${c.bold(title)} ${c.dim(`(${list.length})`)}`)
    for (const e of list) {
      const s = statuses[e.key]
      const state = stateOf(e)
      const facts = [kindOf(e), versionOf(e), state === 'off' ? tx('desligado', 'off') : state === 'stored' ? tx('guardado na biblioteca', 'stored in the library') : null, e.alsoIn?.length ? tx(`também no ${e.alsoIn.map((x) => AI_NAME[x]).join(', ')}`, `also in ${e.alsoIn.map((x) => AI_NAME[x]).join(', ')}`) : null].filter(Boolean)
      const status = statusText(s)
      say(wrap(`${e.name}  ${c.dim(facts.join(' · '))}  ${s?.status === 'update' ? c.yellow(status) : c.dim(status)}  ${c.dim(typedId(e))}`, 4))
    }
  }
  const updates = items.filter((i) => i.status === 'update').length
  say()
  say(c.dim(checkedAt ? tx(`  Última verificação: ${relTime(checkedAt)}.`, `  Last check: ${relTime(checkedAt)}.`) : tx(`  Ainda não verifiquei as versões: ${CLI} list --check`, `  The versions were not checked yet: ${CLI} list --check`)))
  if (updates) say(wrap(tx(`${updates} com versão nova. Veja o que muda: ${CLI} update --all --dry-run`, `${updates} with a newer version. See what changes: ${CLI} update --all --dry-run`), 2))
  return 0
}
