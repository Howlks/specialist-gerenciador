// specialist-agent profile <id> --explain: what the profile is, how it works, what changes, the files it touches and the
// security of what it enables. It only reads: the change is the library's simulation (`explainProfile`).
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { say as tx } from '../lang.ts'
import { sealWord } from '../seal.ts'
import { CLI, c, say, tilde, wrap } from '../ui.ts'
import { showChange } from './library.ts'

const part = (title: string) => {
  say()
  say(`  ${c.bold(title)}`)
}

/** Prints the five parts of the explanation, in order (`core/item-guide.md` R19 to R21). */
export function showExplanation({ profile, change, files, security, catalogLoaded }: ReturnType<ContextController['explainProfile']>): void {
  part(tx('O que é', 'What it is'))
  say(wrap(`${profile.name}${profile.description ? `: ${profile.description}` : ''}`, 4))

  part(tx('Como funciona', 'How it works'))
  say(wrap(tx('Liga o que combina com o perfil e guarda o resto na biblioteca, sem apagar nada. Os itens fixos e os plugins com hooks ficam como estão.', 'It turns on what fits the profile and stores the rest in the library, without deleting anything. Pinned items and plugins with hooks stay as they are.'), 4))
  say(wrap(`${tx('Para voltar ao que era antes', 'To go back to how it was')}: ${CLI} profile --restore`, 4))

  part(tx('O que muda', 'What changes'))
  showChange(change)

  part(tx('Arquivos e pastas que mudam', 'Files and folders that change'))
  for (const f of files) say(`    ${tilde(f)}`)

  part(tx('Segurança do que ele liga', 'Security of what it turns on'))
  const n = security.counts
  say(`    ${(['ok', 'not-analyzed', 'warning', 'risk', 'none'] as const).map((mark) => `${sealWord(mark)} ${n[mark]}`).join(' · ')}`)
  const flagged = (seal: 'warning' | 'risk') => security.flagged.filter((f) => f.seal === seal).map((f) => (f.codeNotRead ? `${f.name} (${sealWord('not-analyzed').toLowerCase()})` : f.name))
  const risk = flagged('risk')
  const warning = flagged('warning')
  if (risk.length) say(wrap(c.yellow(tx(`Risco: ${risk.join(', ')}. Leia os alertas do item antes de ligar.`, `Risk: ${risk.join(', ')}. Read the alerts of the item before turning it on.`)), 4))
  if (warning.length) say(wrap(`${sealWord('warning')}: ${warning.join(', ')}.`, 4))
  if (!catalogLoaded) say(c.dim(`    ${tx('O catálogo não carregou: tudo conta como sem selo.', 'The catalog did not load: everything counts as having no seal.')}`))
  say(c.dim(`    ${tx('O que já está ligado não entra na conta.', 'What is already on is not counted.')}`))
}
