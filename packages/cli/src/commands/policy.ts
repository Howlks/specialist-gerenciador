// specialist-agent policy [--json]: which policies apply here and how this computer stands against them
// (core/team-policy.md R12, R13). It only reads: it installs, enables, disables and removes nothing.
import { homedir } from 'node:os'
import { indexCatalog } from '@specialist-agent/core/catalog'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { loadPolicy } from '@specialist-agent/core/node/policy'
import { auditPolicy, requiredItems, type PolicyAudit, type PolicySubject } from '@specialist-agent/core/policy'
import type { Catalog, CatalogItem } from '@specialist-agent/core/types'
import { UsageError, type Flags } from '../args.ts'
import { USER_DIR, getCatalog } from '../context.ts'
import { openController } from '../context-controller.ts'
import { isBlockedItem } from '@specialist-agent/core/filters'
import { say } from '../lang.ts'
import { refusalLine } from '../policy.ts'
import { CLI, c, fail, say as print, tilde, wrap } from '../ui.ts'

type ById = Record<string, CatalogItem | undefined>

/** The audit with the paths of the home folder as `~`, so the output does not carry the user's name. */
export const auditForDisplay = (a: PolicyAudit): PolicyAudit => ({
  ...a,
  policies: a.policies.map((p) => ({ ...p, file: tilde(p.file) })),
  conflicts: a.conflicts.map((r) => ({ ...r, file: tilde(r.file) })),
  refused: a.refused.map((r) => ({ ...r, file: tilde(r.file) })),
  warnings: a.warnings.map((w) => ({ ...w, file: tilde(w.file) })),
})

/** The files that apply, then only the lists with something in them. */
export function printAudit(a: PolicyAudit, byId: ById): void {
  print()
  print('  ' + c.bold(say('Política', 'Policy')))
  for (const p of a.policies) {
    print(`    ${tilde(p.file)} ${c.dim(`${p.scope === 'project' ? say('do projeto', 'project') : say('desta máquina', 'this machine')}${p.sha256 ? ` · sha256 ${p.sha256}` : ''}`)}`)
    for (const x of p.problems) fail(wrap('✗ ' + say(x.pt, x.en), 6))
  }
  const list = (title: string, lines: readonly string[]) => {
    if (!lines.length) return
    print()
    print('  ' + c.bold(`${title} (${lines.length})`))
    for (const l of lines) print(wrap('- ' + l, 4))
  }
  const named = (id: string) => (byId[id] ? `${byId[id].name} (${id})${isBlockedItem(byId[id]) ? say(', bloqueado pela curadoria', ', blocked by curation') : ''}` : `${id}${say(', fora do catálogo', ', not in the catalog')}`)
  const machine = a.subject === 'machine'
  list(say('Obrigatório e recusado ao mesmo tempo', 'Required and refused at the same time'), a.conflicts.map((r) => refusalLine(r, byId)))
  list(machine ? say('Falta', 'Missing') : say('Obrigatório que falta no specialist.json', 'Required and missing from specialist.json'), a.missing.map(named))
  list(say('Desligado', 'Disabled'), a.disabled.map(named))
  list(machine ? say('Proibido instalado', 'Forbidden and installed') : say('Recusado no specialist.json', 'Refused in specialist.json'), a.refused.map((r) => refusalLine(r, byId)))
  for (const w of a.warnings) {
    const line = w.code === 'unknown'
      ? say(`"${w.id}" não está neste catálogo. Se ele é novo, rode com --update.`, `"${w.id}" is not in this catalog. If it is new, run with --update.`)
      : say(`"${w.id}" é obrigatório, mas é um programa: não dá para conferir se ele está em uso.`, `"${w.id}" is required, but it is a program: its use cannot be checked.`)
    print(c.yellow(wrap('! ' + line, 4)))
  }
  if (a.outsideCatalog) print(c.dim('    ' + say(`fora do catálogo: ${a.outsideCatalog} (a política não julga esses itens)`, `outside the catalog: ${a.outsideCatalog} (the policy does not judge them)`)))
}

/** What this computer has: the present AIs for the refused items, Claude Code for the required ones. */
export function machineSubject(ctl: ContextController, required: readonly string[], byId: ById): PolicySubject {
  const claude = ctl.items('claude')
  const all = [...new Map([...claude, ...ctl.present().flatMap((ai) => ctl.items(ai))].map((i) => [i.id, i])).values()]
  const known = required.filter((id) => byId[id])
  const absent = new Set(ctl.projectStatus({ items: known.map((id) => ({ id })) }).missing.map((e) => e.id))
  const off = (id: string) => {
    const mine = claude.filter((i) => i.catalogId === id)
    return mine.length > 0 && mine.every((i) => !i.enabled || i.inLibrary)
  }
  return {
    kind: 'machine',
    present: [...new Set(all.flatMap((i) => (i.catalogId ? [i.catalogId] : [])))].sort(),
    satisfied: known.filter((id) => !absent.has(id)),
    disabled: known.filter(off),
    outsideCatalog: all.filter((i) => !i.catalogId).length,
  }
}

export interface PolicyOptions {
  home?: string
  root?: string
  folder?: string
  catalog?: Catalog
  controller?: (catalog: Catalog) => ContextController
}

export async function policy(flags: Flags, o: PolicyOptions = {}): Promise<number> {
  const { files, sources } = loadPolicy({ home: o.home ?? homedir(), root: o.root ?? (o.home ? undefined : USER_DIR), project: o.folder ?? process.cwd() })
  const log = flags.json ? (line: string) => console.error(line) : print
  if (!files.length && !flags.json) {
    print('  ' + say('Sem política.', 'No policy.'))
    return 0
  }
  const catalog = o.catalog ?? (await getCatalog(flags, log)).catalog
  const { byId } = indexCatalog(catalog)
  // An invalid file cannot be judged: only its problems come out.
  const usable = files.length > 0 && files.every((f) => f.valid)
  const required = requiredItems(sources).map((r) => r.id)
  const subject: PolicySubject = usable ? machineSubject((o.controller ?? openController)(catalog), required, byId) : { kind: 'machine', present: [] }
  const audit = auditPolicy(files, usable ? sources : [], byId, subject)
  if (flags.json) {
    process.stdout.write(JSON.stringify(auditForDisplay(audit), null, 2) + '\n')
    return audit.ok ? 0 : 1
  }
  printAudit(audit, byId)
  print()
  if (audit.ok) {
    print(c.green('  ✓ ' + say('Este computador segue a política.', 'This computer follows the policy.')))
    return 0
  }
  const installable = audit.missing.filter((id) => byId[id] && !isBlockedItem(byId[id]) && !audit.conflicts.some((r) => r.id === id))
  if (installable.length) print('  ' + say('Para instalar o que falta:', 'To install what is missing:') + ` ${CLI} install ${installable.join(' ')}`)
  fail('  ' + say('Este computador não segue a política. Nada foi mudado.', 'This computer does not follow the policy. Nothing was changed.'))
  return 1
}

export function cmdPolicy(rest: readonly string[], flags: Flags): Promise<number> {
  if (rest.length) throw new UsageError(say(`O comando policy não recebe "${rest[0]}". Use --json e --update.`, `policy does not take "${rest[0]}". Use --json and --update.`))
  return policy(flags)
}
