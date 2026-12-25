// What a new version changes, before updating, in the terminal: the summary the window shows (manager/rollback-skip-whats-new.md
// R25 to R31), with its sentences, in the same order. A test compares them with the window's.
import { ACCESS_KINDS, INSTRUCTION_TEXT_MAX, type AccessKind, type AccessReason } from '@specialist-agent/core/release-changes'
import { shownText } from '@specialist-agent/core/skill-text'
import type { Changelog, InstructionSide, InstructionWhy, ReleaseView } from '@specialist-agent/manager/shared/types'
import { FINDING_SENTENCE } from './commands/analyze.ts'
import { say as tx } from './lang.ts'
import { fmtDate, locale } from './ui.ts'

const NOTES_LINES = 12
const short = (commit: string | null | undefined) => (commit ? commit.slice(0, 7) : '')

const ASKS: Record<AccessKind, () => string> = {
  internet: () => tx('A nova versão passa a usar a internet.', 'The new version starts to use the internet.'),
  terminal: () => tx('A nova versão passa a rodar comandos no terminal.', 'The new version starts to run terminal commands.'),
  outside: () => tx('A nova versão passa a mexer em arquivos fora do projeto.', 'The new version starts to reach files outside the project.'),
}
const WHY: Record<InstructionWhy, () => string> = {
  'no-commit': () => tx('Não sei qual versão você tem, então não mostro o texto das instruções.', "I don't know which version you have, so I can't show the instruction text."),
  'no-git': () => tx('Sem o git neste computador, não mostro o texto das instruções.', "Without git on this computer, I can't show the instruction text."),
  'no-net': () => tx('No modo sem internet, não busquei o texto das instruções.', 'In offline mode, I did not fetch the instruction text.'),
  'fetch-failed': () => tx('Não consegui buscar as duas versões no GitHub para mostrar o texto das instruções.', "I couldn't fetch both versions from GitHub to show the instruction text."),
  'too-many-files': () => tx('A lista de arquivos deste projeto é grande demais para comparar aqui, então não mostro o texto das instruções.', "This project's file list is too large to compare here, so I don't show the instruction text."),
}

const finding = (id: string) => {
  const s = FINDING_SENTENCE[id]
  return s ? tx(s.pt, s.en) : shownText(id)
}
/** A finding inside a list of reasons: no final period and a lower-case first letter, but not in an acronym. */
const inList = (sentence: string) => {
  const text = sentence.trim().replace(/\.$/, '')
  return /^\p{Lu}\p{Ll}/u.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text
}
const reason = (r: AccessReason) => (r.kind === 'finding' ? inList(finding(r.value)) : r.kind === 'hook' ? tx(`roda sozinho no evento ${shownText(r.value)} do Claude Code`, `runs on its own at the Claude Code ${shownText(r.value)} event`) : shownText(r.value))

/** `warn`: what the new version starts to ask for; `line`: the rest; `text`: a line of an instruction file, as it is. */
export interface ReleaseLine {
  kind: 'warn' | 'line' | 'text'
  text: string
}

function side(label: string, s: InstructionSide | null, out: ReleaseLine[]): void {
  out.push({ kind: 'line', text: `${label}:` })
  if (s?.text == null) return void out.push({ kind: 'line', text: tx('Grande demais para mostrar aqui.', 'Too large to show here.') })
  for (const l of shownText(s.text).split(/\r?\n/)) out.push({ kind: 'text', text: l })
  const max = new Intl.NumberFormat(locale()).format(INSTRUCTION_TEXT_MAX)
  if (s.cut) out.push({ kind: 'line', text: tx(`Cortado em ${max} caracteres.`, `Cut at ${max} characters.`) })
}

/** The lines of a released commit. `explain` also brings the text of each instruction file, before and after. */
export function releaseLines(view: ReleaseView, { explain = false }: { explain?: boolean } = {}): ReleaseLine[] {
  const out: ReleaseLine[] = []
  const line = (text: string) => void out.push({ kind: 'line', text })
  const { summary, text } = view
  for (const k of ACCESS_KINDS) if (view.asks[k]?.length) out.push({ kind: 'warn', text: `${ASKS[k]()} ${tx('Por causa de:', 'Because of:')} ${view.asks[k].map(reason).join(', ')}` })
  if (summary) {
    line(tx(`Versão analisada ${short(view.commit)}, liberada em ${fmtDate(summary.at)}.`, `Analyzed version ${short(view.commit)}, released on ${fmtDate(summary.at)}.`))
    const [from, inUse] = [short(summary.from), short(view.from)]
    if (view.partial && inUse) line(tx(`Este resumo cobre só a última versão liberada, desde ${from}. A sua é ${inUse}: pode ter mudado mais coisa entre as duas.`, `This summary covers only the last released version, since ${from}. Yours is ${inUse}: more may have changed in between.`))
    else if (view.partial) line(tx(`Este resumo cobre só a última versão liberada, desde ${from}. Não sei qual versão você tem, então pode ter mudado mais coisa.`, `This summary covers only the last released version, since ${from}. I don't know which version you have, so more may have changed.`))
    const files = summary.instructions?.files.length ?? 0
    const lines = summary.instructions?.lines ?? 0
    if (files) line(tx(`${files === 1 ? '1 arquivo de instrução mudou' : `${files} arquivos de instrução mudaram`} (${lines === 1 ? '1 linha' : `${lines} linhas`}).`, `${files === 1 ? '1 instruction file changed' : `${files} instruction files changed`} (${lines === 1 ? '1 line' : `${lines} lines`}).`))
    const [added, removed] = [summary.added ?? 0, summary.removed ?? 0]
    if (summary.added != null || summary.removed != null) line(tx(`Arquivos: ${added} ${added === 1 ? 'novo' : 'novos'}, ${removed} ${removed === 1 ? 'removido' : 'removidos'}.`, `Files: ${added} added, ${removed} removed.`))
    const scripts = summary.scripts.map((x) => shownText(`${x.file}: ${x.name}`)).join(', ')
    if (scripts) line(tx(`Scripts do package.json novos ou mudados: ${scripts}.`, `New or changed package.json scripts: ${scripts}.`))
    if (summary.rulesChanged) line(tx('A análise mudou de regras entre as duas versões, então os achados não foram comparados.', 'The analysis changed its rules between the two versions, so the findings were not compared.'))
    if (summary.findings.length) {
      line(tx('A análise achou coisas novas nesta versão:', 'The analysis found new things in this version:'))
      for (const id of summary.findings) out.push({ kind: 'line', text: `- ${finding(id)}` })
    }
  }
  if ('why' in text) {
    line(WHY[text.why]())
    return out
  }
  if (!text.files.length) line(tx('Nenhum arquivo de instrução mudou.', 'No instruction file changed.'))
  else line(tx('Texto das instruções, antes e depois', 'Instruction text, before and after'))
  for (const f of text.files) {
    const state = { added: tx('novo', 'new'), removed: tx('removido', 'removed'), changed: tx('mudou', 'changed') }[f.status]
    out.push({ kind: 'line', text: `- ${shownText(f.path)} (${state})` })
    if (!explain) continue
    if (f.status !== 'added') side(tx('Antes', 'Before'), f.before, out)
    if (f.status !== 'removed') side(tx('Depois', 'After'), f.after, out)
  }
  if (text.more > 0) line(tx(text.more === 1 ? 'E mais 1 arquivo de instrução.' : `E mais ${text.more} arquivos de instrução.`, text.more === 1 ? 'And 1 more instruction file.' : `And ${text.more} more instruction files.`))
  return out
}

/** What's new of an update without a released commit: the start of the project's notes and where to read the rest. */
export function notesLines(log: Changelog): ReleaseLine[] {
  const out: ReleaseLine[] = []
  if (log.title) out.push({ kind: 'line', text: shownText(log.title) })
  const notes = shownText(log.notes ?? '').split('\n').filter((l) => l.trim())
  for (const l of notes.slice(0, NOTES_LINES)) out.push({ kind: 'line', text: l })
  if (notes.length > NOTES_LINES) out.push({ kind: 'line', text: '...' })
  if (log.compare) out.push({ kind: 'line', text: `${tx('Ver todas as mudanças no GitHub', 'See every change on GitHub')}: ${log.compare}` })
  if (log.url) out.push({ kind: 'line', text: `${tx('Ver a versão no GitHub', 'See the release on GitHub')}: ${log.url}` })
  return out
}
