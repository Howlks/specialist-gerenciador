// specialist-agent profile <id> --explain: what the profile is, how it works, what changes, the files it touches and the
// security of what it enables. It only reads: the change is the library's simulation (`explainProfile`).
import type { ProfileExplanation } from 'specialist-context'
import { say as tr } from '../lang.ts'
import { CLI, c, say, tilde, wrap } from '../ui.ts'
import { showChange } from './library.ts'

const part = (title: string) => {
  say()
  say(`  ${c.bold(title)}`)
}

/** Prints the five parts of the explanation, in order (`core/item-guide.md` R19 to R21). */
export function showExplanation({ profile, change, files, security, catalogLoaded }: ProfileExplanation): void {
  part(tr('O que é', 'What it is'))
  say(wrap(`${profile.name}${profile.description ? `: ${profile.description}` : ''}`, 4))

  part(tr('Como funciona', 'How it works'))
  say(wrap(tr('Liga o que combina com o perfil e guarda o resto na biblioteca, sem apagar nada. Os itens fixos e os plugins com hooks ficam como estão.', 'It turns on what fits the profile and stashes the rest in the library, without deleting anything. Pinned items and plugins with hooks stay as they are.'), 4))
  say(wrap(`${tr('Para voltar ao que era antes', 'To go back to how it was')}: ${CLI} profile --restore`, 4))

  part(tr('O que muda', 'What changes'))
  showChange(change)

  part(tr('Arquivos e pastas que mudam', 'Files and folders that change'))
  for (const f of files) say(`    ${tilde(f)}`)

  part(tr('Segurança do que ele liga', 'Security of what it turns on'))
  const n = security.counts
  say(`    ${tr('sem alertas', 'no alerts')} ${n.ok} · ${tr('atenção', 'warning')} ${n.warning} · ${tr('risco', 'risk')} ${n.risk} · ${tr('sem análise', 'not analyzed')} ${n.none}`)
  const flagged = (seal: 'warning' | 'risk') => security.flagged.filter((f) => f.seal === seal).map((f) => f.name)
  const risk = flagged('risk')
  const warning = flagged('warning')
  if (risk.length) say(wrap(c.yellow(tr(`Risco: ${risk.join(', ')}. Leia os alertas do item antes de ligar.`, `Risk: ${risk.join(', ')}. Read the alerts of the item before turning it on.`)), 4))
  if (warning.length) say(wrap(`${tr('Atenção', 'Warning')}: ${warning.join(', ')}.`, 4))
  if (!catalogLoaded) say(c.dim(`    ${tr('O catálogo não carregou: tudo conta como sem análise.', 'The catalog did not load: everything counts as not analyzed.')}`))
  say(c.dim(`    ${tr('O que já está ligado não entra na conta.', 'What is already on is not counted.')}`))
}
