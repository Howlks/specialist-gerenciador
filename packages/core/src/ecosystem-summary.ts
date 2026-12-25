// The written summary of an ecosystem report (operations/ecosystem-report.md R5), made from its numbers: a recount
// writes it again, so the text never says a number the report does not have. A sentence whose number is zero is left out
// or says there was none. No item is named.
import type { EcosystemReport } from './ecosystem-report.ts'

type Lang = 'pt' | 'en'
export type Counted = Omit<EcosystemReport, 'summary' | 'summaryEn'>

/** "1 projeto", "3 projetos". */
const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** The parts whose number is above zero, as one list: "a", "a e b", "a, b e c". */
function listed(parts: [number, string][], and: string): string {
  const texts = parts.filter(([n]) => n > 0).map(([, text]) => text)
  return texts.length < 2 ? texts.join('') : `${texts.slice(0, -1).join(', ')} ${and} ${texts.at(-1)}`
}

/** The reasons for `total` items: the number of each one, except when a single reason covers them all. */
const reasons = (total: number, parts: [number, string][], and: string) => listed(parts.map(([n, text]) => [n, n === total ? text : `${n} ${text}`]), and)

/** How many items have a finding that exists at one level only. */
const having = (r: Counted, id: string) => r.findings.find((f) => f.id === id)?.items ?? 0

function portuguese(r: Counted): string[][] {
  const { full, partial, none } = r.coverage
  const u = r.unread
  const scripts = having(r, 'pos-instalacao')
  const programs = having(r, 'binario')
  const fresh = having(r, 'novo')
  const lowered = r.loweredFromRisk
  return [
    [
      r.changes ? '' : 'Este é o primeiro relatório.',
      `O catálogo tem ${some(r.items, 'projeto', 'projetos')}, e a leitura automática leu o código de ${full + partial}: ${full} por inteiro e ${partial} em parte.`,
      none
        ? `${some(none, 'conta como não lido', 'contam como não lidos')}: ${reasons(none, [
            [u.size, 'por passar do tamanho que a análise baixa'],
            [u.clone, 'porque não deu para baixar'],
            [u.files, 'por não ter nenhum arquivo que a análise leia'],
            [u.never, 'ainda sem nenhuma leitura'],
          ], 'e')}.`
        : '',
    ],
    lowered
      ? [
          `A leitura marcou com risco ${some(lowered, 'projeto que a revisão da curadoria passou', 'projetos que a revisão da curadoria passou')} para um nível menor.`,
          r.loweredOwn ? `${some(r.loweredOwn, 'deles é skill', 'deles são skills')} deste mesmo projeto: o alerta vem de outros arquivos do repositório, que a instalação não copia.` : '',
          'O motivo de cada revisão está na página do projeto.',
        ]
      : [],
    [
      `Com a revisão, ${some(r.levels.ok, 'projeto ficou', 'projetos ficaram')} sem alerta, ${r.levels.warning} com pontos de atenção e ${r.levels.risk || 'nenhum'} no nível de risco.`,
      r.okUnread ? `Sem alerta não quer dizer que o código foi lido: ${some(r.okUnread, 'deles está', 'deles estão')} entre os não lidos.` : '',
    ],
    scripts || programs || fresh
      ? [
          `A leitura também achou ${listed([
            [scripts, `${some(scripts, 'projeto', 'projetos')} com um script que o npm roda sozinho ao instalar um pacote do repositório`],
            [programs, `${some(programs, 'projeto', 'projetos')} com programas já compilados (que ela não consegue ler)`],
            [fresh, `${some(fresh, 'projeto novo', 'projetos novos')} com poucas estrelas`],
          ], 'e')}.`,
          'Isso não quer dizer que sejam perigosos: é o que vale olhar antes de instalar.',
        ]
      : [],
  ]
}

function english(r: Counted): string[][] {
  const { full, partial, none } = r.coverage
  const u = r.unread
  const scripts = having(r, 'pos-instalacao')
  const programs = having(r, 'binario')
  const fresh = having(r, 'novo')
  const lowered = r.loweredFromRisk
  return [
    [
      r.changes ? '' : 'This is the first report.',
      `The catalog has ${some(r.items, 'project', 'projects')}, and the automatic reading read the code of ${full + partial}: ${full} in full and ${partial} in part.`,
      none
        ? `${some(none, 'counts as not read', 'count as not read')}: ${reasons(none, [
            [u.size, 'over the size the analysis downloads'],
            [u.clone, 'that could not be downloaded'],
            [u.files, 'with no file that the analysis reads'],
            [u.never, 'with no reading yet'],
          ], 'and')}.`
        : '',
    ],
    lowered
      ? [
          `The reading put ${some(lowered, 'project', 'projects')} at the risk level that the curation's review moved to a lower one.`,
          r.loweredOwn ? `${some(r.loweredOwn, 'of them is a skill', 'of them are skills')} of this same project: the alert comes from other files of the repository, which the install does not copy.` : '',
          'The reason for each review is on the page of the project.',
        ]
      : [],
    [
      `With the review, ${some(r.levels.ok, 'project', 'projects')} had no alert, ${r.levels.warning} had points to check and ${r.levels.risk || 'none'} stayed at the risk level.`,
      r.okUnread ? `No alert does not mean the code was read: ${some(r.okUnread, 'of them is', 'of them are')} among those not read.` : '',
    ],
    scripts || programs || fresh
      ? [
          `The reading also found ${listed([
            [scripts, `${some(scripts, 'project', 'projects')} with a script that npm runs on its own when it installs a package of the repository`],
            [programs, `${some(programs, 'project', 'projects')} with compiled programs (which it cannot read)`],
            [fresh, `${some(fresh, 'new project', 'new projects')} with few stars`],
          ], 'and')}.`,
          'That does not mean they are dangerous: it is what to look at before installing.',
        ]
      : [],
  ]
}

/** The summary of a report in one language: paragraphs with a blank line between them. */
export const reportSummary = (r: Counted, lang: Lang): string =>
  (lang === 'pt' ? portuguese(r) : english(r))
    .map((sentences) => sentences.filter(Boolean).join(' '))
    .filter(Boolean)
    .join('\n\n')
