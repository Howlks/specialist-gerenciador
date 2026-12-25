// specialist-agent analyze <folder | agent file | https://github.com/owner/repo> (spec core/analyze-outside-item.md R1, R7, R13): the
// catalog's security checks on something from outside the catalog. It runs nothing of what it reads and writes nothing.
// Before anything leaves the computer it says what goes out and asks; --yes answers yes, --offline and SA_NO_NET=1 answer no.
import { realpathSync, statSync, type Stats } from 'node:fs'
import { resolve } from 'node:path'
import { cleanText, finishAnalysis, githubAddress, readAddress, readAgent, readFolder, type OutsideAnalysis, type OutsideFinding, type OutsideReading } from '@specialist-agent/core/node/analyze-outside'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { withNewer } from '@specialist-agent/core/newer-types'
import { blockedNote, isBlockedItem } from '@specialist-agent/core/filters'
import { PolicyError } from '@specialist-agent/core/node/policy'
import { itemsOfRepo, refusalText, repoRefusals, type PolicySource } from '@specialist-agent/core/policy'
import type { SecurityLayer } from '@specialist-agent/core/security-layers'
import type { Catalog } from '@specialist-agent/core/types'
import { UsageError, type Flags } from '../args.ts'
import { cliCatalogOrNull } from '../context-controller.ts'
import { langOf, say } from '../lang.ts'
import { cliPolicy, refusalLine } from '../policy.ts'
import { CLI, ask, c, fail, isInteractive, isYes, say as print, tilde, wrap } from '../ui.ts'

export interface AnalyzeDeps {
  cwd: string
  env: NodeJS.ProcessEnv
  interactive: boolean
  ask: (question: string) => Promise<string>
  out: (line?: string) => void
  err: (line: string) => void
  fetch: typeof fetch
  now?: () => number
  /** The policies that apply here; throws `PolicyError` for a file with a problem. */
  policies: () => PolicySource[]
  /** The public catalog with the private one joined; null when none can be read. */
  catalog: () => Catalog | null
  /** Replaces https://github.com in the tests. */
  base?: string
}

type Pair = { readonly pt: string; readonly en: string }

const tell = (t: Pair) => say(t.pt, t.en)

/** One sentence per finding of the security rules (`FINDING_LEVEL` in `scripts/security-rules.mjs`). */
export const FINDING_SENTENCE: Readonly<Record<string, Pair>> = {
  'script-internet': { pt: 'Baixa e roda um script de instalação da internet.', en: 'Downloads and runs an install script from the internet.' },
  sudo: { pt: 'Pede a senha de administrador.', en: 'Asks for the admin password.' },
  'apaga-arquivos': { pt: 'Tem um comando que apaga pastas inteiras.', en: 'Has a command that deletes whole folders.' },
  'envia-dados': { pt: 'Manda dados ou chaves para a internet.', en: 'Sends data or keys to the internet.' },
  credenciais: { pt: 'Lê arquivos de senha ou de chaves (como ~/.ssh).', en: 'Reads password or key files (such as ~/.ssh).' },
  injecao: { pt: 'Tem frases que tentam mudar as instruções da IA.', en: "Has phrases that try to change the AI's instructions." },
  ofuscado: { pt: 'Tem código escondido que é executado.', en: 'Has hidden code that gets executed.' },
  hooks: { pt: 'Roda sozinho a cada ação da IA (hooks).', en: 'Runs on its own at every AI action (hooks).' },
  telemetria: { pt: 'Envia estatísticas de uso para um serviço de fora.', en: 'Sends usage statistics to an outside service.' },
  'sem-licenca': { pt: 'Não tem licença aberta conhecida: o uso não é garantido.', en: 'Has no known open license: use is not guaranteed.' },
  'nao-comercial': { pt: 'Licença não comercial: não use em trabalho pago.', en: 'Non-commercial license: do not use it for paid work.' },
  arquivado: { pt: 'Foi arquivado pelos autores e não recebe mais atualizações.', en: 'Archived by its authors: it no longer gets updates.' },
  parado: { pt: 'Está sem mudanças há mais de um ano.', en: 'No changes in over a year.' },
  novo: { pt: 'Projeto novo ou com poucas estrelas.', en: 'New project, or one with few stars.' },
  'texto-oculto': { pt: 'Tem texto invisível nas instruções, que só a IA lê.', en: 'Has invisible text in the instructions, which only the AI reads.' },
  'instrucao-escondida': { pt: 'Tem uma ordem para a IA escondida num comentário.', en: 'Has an order for the AI hidden in a comment.' },
  'baixa-e-executa': { pt: 'As instruções mandam baixar um script da internet e rodar na hora.', en: 'The instructions say to download a script from the internet and run it right away.' },
  'comando-ao-carregar': { pt: 'Roda um comando no terminal assim que a IA carrega a skill.', en: 'Runs a terminal command as soon as the AI loads the skill.' },
  'pacote-malicioso': { pt: 'Roda um pacote que está na lista de pacotes maliciosos.', en: 'Runs a package that is on the list of malicious packages.' },
  'pacote-inexistente': { pt: 'Roda um pacote que não existe no registro: outra pessoa pode publicar esse nome.', en: 'Runs a package that is not in the registry: someone else could publish that name.' },
  'pacote-vulneravel': { pt: 'Roda um pacote com falha de segurança conhecida.', en: 'Runs a package with a known security flaw.' },
  'pacote-recente': { pt: 'Roda um pacote novo ou com versão recém-publicada.', en: 'Runs a new package, or one with a version just published.' },
  'pos-instalacao': { pt: 'Roda um script sozinho quando o pacote é instalado (npm install).', en: 'Runs a script on its own when the package is installed (npm install).' },
  binario: { pt: 'Traz programas já compilados, que a análise não lê.', en: 'Ships compiled programs, which the analysis does not read.' },
  'instrucao-nao-lida': { pt: 'Tem instruções ou configurações que a análise não conseguiu ler.', en: 'Has instructions or settings the analysis could not read.' },
}

const UNKNOWN_FINDING: Pair = { pt: 'Ponto para revisar.', en: 'Something to review.' }

const CHECK_TEXT: Readonly<Record<string, Pair>> = {
  origem: { pt: 'instala do repositório original', en: 'installs from the original repository' },
  licenca: { pt: 'licença aberta conhecida', en: 'known open license' },
  manutencao: { pt: 'mudou no último ano', en: 'changed in the last year' },
  popular: { pt: 'tem as estrelas que a vitrine pede', en: 'has the stars the catalog asks for' },
  comunidade: { pt: '3 contribuidores ou mais', en: '3 or more contributors' },
  oficial: { pt: 'feito pela empresa do produto', en: "made by the product's company" },
  comandos: { pt: 'comandos de instalação sem nada perigoso', en: 'nothing dangerous in the install commands' },
  conteudo: { pt: 'código e instruções sem avisos', en: 'no warnings in the code and instructions' },
}

const LAYER_TEXT: Record<SecurityLayer, Pair> = {
  instalacao: { pt: 'comandos de instalação', en: 'install commands' },
  instrucoes: { pt: 'instruções para a IA', en: 'instructions for the AI' },
  codigo: { pt: 'código', en: 'code' },
  pacotes: { pt: 'pacotes', en: 'packages' },
  reputacao: { pt: 'reputação do projeto', en: 'project reputation' },
}

const LEVEL_TEXT: Record<'ok' | 'warning' | 'risk' | 'info', Pair> = { ok: { pt: 'nenhum aviso', en: 'no warnings' }, warning: { pt: 'atenção', en: 'caution' }, risk: { pt: 'risco', en: 'risk' }, info: { pt: 'bom saber', en: 'good to know' } }
const LABEL_TEXT: Record<OutsideAnalysis['label'], Pair> = { risk: { pt: 'Risco', en: 'Risk' }, 'not-analyzed': { pt: 'Código não lido', en: 'Code not read' }, analyzed: { pt: 'Analisado', en: 'Analyzed' } }

const LEFT_OUT: readonly (readonly ['grandes' | 'limite' | 'binarios' | 'fonte' | 'ignorados' | 'links', Pair])[] = [
  ['grandes', { pt: 'com mais de 300 KB: não lidos', en: 'over 300 KB: not read' }],
  ['limite', { pt: 'além dos 1.500 primeiros: não lidos', en: 'past the first 1,500: not read' }],
  ['binarios', { pt: 'programas já compilados: não dá para ler', en: 'compiled programs: cannot be read' }],
  ['fonte', { pt: 'de código em linguagens que a análise não lê', en: 'code files in languages the analysis does not read' }],
  ['ignorados', { pt: 'de código em pastas de teste, exemplo, documentação ou build (dist, vendor): não lidos', en: 'code files in test, example, documentation or build folders (dist, vendor): not read' }],
  ['links', { pt: 'atalhos (links) ou guardados no Git LFS: não seguidos', en: 'links or kept in Git LFS: not followed' }],
]

const files = (n: number) => say(`${n} ${n === 1 ? 'arquivo' : 'arquivos'}`, `${n} ${n === 1 ? 'file' : 'files'}`)
const warnings = (n: number) => (n ? say(`${n} ${n === 1 ? 'aviso' : 'avisos'}`, `${n} ${n === 1 ? 'warning' : 'warnings'}`) : tell(LEVEL_TEXT.ok))
const packageName = (p: { eco: string; name: string; version: string | null }) => `${p.eco}:${p.name}${p.version ? `@${p.version}` : ''}`

function printFinding(f: OutsideFinding, out: AnalyzeDeps['out']) {
  const where = f.package ?? (f.file ? f.file.slice(0, 200) + (f.line ? `:${f.line}` : '') : '')
  const color = f.level === 'risk' ? c.red : f.level === 'warning' ? c.yellow : c.dim
  out(`    - ${f.id} (${color(tell(LEVEL_TEXT[f.level]))})${where ? ` ${say('em', 'in')} ${where}` : ''}`)
  out(wrap(tell(FINDING_SENTENCE[f.id] ?? UNKNOWN_FINDING), 6))
  if (f.advisories?.length) out(`      ${f.advisories.join(', ')}`)
  if (f.excerpt) out(c.dim(`      ${f.excerpt}`))
}

/** The result, in the R13 order. */
export function printAnalysis(r: OutsideAnalysis, target: string, out: AnalyzeDeps['out']): void {
  const heading = (title: string) => {
    out()
    out('  ' + c.bold(title))
  }
  const notChecked = say('não conferido', 'not checked')
  out()
  out(`  ${c.bold(target)}`)
  const level = r.label === 'risk' ? '' : `, ${tell(LEVEL_TEXT[r.level])}`
  const commit = r.commit?.slice(0, 7)
  out(
    `  ${c.bold(tell(LABEL_TEXT[r.label]))}${level}: ` +
      say(
        `${r.label === 'not-analyzed' ? 'conferido' : 'analisado'} aqui, em ${r.date}${commit ? `, no commit ${commit}` : ''}. A curadoria não revisou.`,
        `${r.label === 'not-analyzed' ? 'checked' : 'analyzed'} here, on ${r.date}${commit ? `, at commit ${commit}` : ''}. Curation did not review it.`,
      ),
  )

  heading(say('O que foi lido', 'What was read'))
  const { reading } = r
  const total = reading.lidos.length + reading.maisLidos
  out(`    ${total ? files(total) : say('nenhum arquivo que a análise lê', 'no file the analysis reads')}`)
  const agents = new Set(reading.agentes)
  for (const p of reading.lidos) out(`      ${p.slice(0, 200)}${agents.has(p) ? ` (${say('agente', 'agent')})` : ''}`)
  if (reading.maisLidos) out(`      ${say(`e mais ${reading.maisLidos}`, `and ${reading.maisLidos} more`)}`)
  if (agents.size)
    out(
      wrap(
        say(
          `${files(agents.size)} ${agents.size === 1 ? 'lido como agente' : 'lidos como agentes'} do Claude Code, porque o cabeçalho tem nome e descrição.`,
          `${files(agents.size)} read as ${agents.size === 1 ? 'a Claude Code agent' : 'Claude Code agents'}, because the front matter has a name and a description.`,
        ),
        4,
      ),
    )
  for (const [key, why] of LEFT_OUT) if (reading[key]) out(`    ${say('Ficou de fora', 'Left out')}: ${reading[key]} ${tell(why)}.`)
  if (reading.parcial) out(`    ${say('Passa de 20.000 arquivos: a leitura parou no meio.', 'Over 20,000 files: the reading stopped halfway.')}`)
  if (r.unchecked.length) out(wrap(`${say('Pacotes não conferidos', 'Packages not checked')}: ${r.unchecked.map(packageName).join(', ')}.`, 4))

  heading(say('Por camada', 'By layer'))
  for (const l of r.layers) out(`    ${tell(LAYER_TEXT[l.id]).padEnd(26)}${l.read ? warnings(l.findings) : notChecked + (l.findings ? `, ${warnings(l.findings)}` : '')}`)

  heading(say('As 8 verificações', 'The 8 checks'))
  for (const k of r.checks) out(`    ${(k.ok === true ? 'ok' : k.ok === false ? say('não', 'no') : notChecked).padEnd(15)}${CHECK_TEXT[k.id] ? tell(CHECK_TEXT[k.id]!) : k.id}`)

  // Without this line, "not checked" on a public repository looks like a failure of the repository.
  if (r.repo && !r.facts)
    out(wrap(say('O GitHub não informou licença, estrelas e datas agora (sem conta, ele responde 60 consultas por hora). Tente de novo mais tarde.', 'GitHub did not give the license, stars and dates now (without an account it answers 60 queries per hour). Try again later.'), 4))

  if (r.findings.length) {
    heading(say('O que pede atenção', 'What needs attention'))
    for (const f of r.findings) printFinding(f, out)
  }
  out()
  out('  ' + say('Lido por padrões neste computador; não é veredito.', 'Read by patterns on this computer; not a verdict.'))
  out()
}

/** What `install` would answer here for this repository: refused by a policy or blocked by curation. Nothing when neither. */
function printInstallAnswer(repo: string, catalog: Catalog | null, { policies, out }: AnalyzeDeps): void {
  const all = catalog && withNewer(catalog)
  const items = all?.items ?? []
  const { byId } = all ? indexCatalog(all) : { byId: {} }
  let refused: string[] = []
  try {
    refused = repoRefusals(repo, items, policies()).map((r) => {
      const why = refusalText(r)
      return r.id === repo ? `${repo}: ${say(why.pt, why.en)} [${tilde(r.file)}]` : refusalLine({ ...r, via: null }, byId)
    })
  } catch (e) {
    if (!(e instanceof PolicyError)) throw e
    out('  ' + c.red(say('A política tem problemas, e nada instala até ela ser corrigida:', 'The policy has problems, and nothing installs until it is fixed:')))
    for (const f of e.files) for (const p of f.problems) out(wrap(`- ${tilde(f.file)}: ${tell(p)}`, 4))
    out()
  }
  if (refused.length) {
    out('  ' + c.red(say('A política daqui não deixa instalar:', 'The policy here does not let it be installed:')))
    for (const line of refused) out(wrap(`- ${line}`, 4))
    out()
  }
  const blocked = itemsOfRepo(repo, items).filter(isBlockedItem)
  if (blocked.length) {
    out('  ' + c.red(say('A curadoria bloqueou no catálogo, e não instala:', 'Curation blocked it in the catalog, and it does not install:')))
    for (const m of blocked) out(wrap(`- ${[`${m.name} (${m.id})`, blockedNote(m, langOf())].filter(Boolean).join(': ')}`, 4))
    out()
  }
}

export async function analyze(rest: readonly string[], flags: Flags, deps: AnalyzeDeps): Promise<number> {
  const target = rest[0]
  if (rest.length !== 1 || !target)
    throw new UsageError(
      say(
        `Diga uma pasta ou um endereço do GitHub: ${CLI} analyze <pasta> ou ${CLI} analyze https://github.com/<dono>/<repositório>`,
        `Name a folder or a GitHub address: ${CLI} analyze <folder> or ${CLI} analyze https://github.com/<owner>/<repository>`,
      ),
    )
  const offline = !!flags.offline || !!deps.env.SA_NO_NET
  const { out, err } = deps
  const question = () => deps.ask(say('  Continuar? [s/N] ', '  Continue? [y/N] '))
  const nothing = say('Nada foi baixado.', 'Nothing was downloaded.')
  const catalog = deps.catalog()
  const starThreshold = typeof catalog?.starThreshold === 'number' ? catalog.starThreshold : undefined
  const finish = (read: OutsideReading, network: boolean) =>
    finishAnalysis(read, { network, fetch: deps.fetch, ...(deps.now ? { now: deps.now } : {}), ...(starThreshold === undefined ? {} : { starThreshold }) })

  if (/^[a-z][a-z0-9+.-]+:\/\//i.test(target)) {
    const address = githubAddress(target)
    if (!address) throw new UsageError(say('Endereço recusado: use https://github.com/<dono>/<repositório>, sem nada depois do nome.', 'Address refused: use https://github.com/<owner>/<repository>, with nothing after the name.'))
    if (offline) {
      err(`  ${say('Sem internet (--offline ou SA_NO_NET) não dá para ler um endereço.', 'Without the internet (--offline or SA_NO_NET) an address cannot be read.')} ${nothing}`)
      return 1
    }
    if (!flags.yes) {
      if (!deps.interactive) {
        err(`  ${say('Sem uma janela de terminal não dá para perguntar: rode de novo com --yes.', 'Without a terminal window there is no way to ask: run it again with --yes.')} ${nothing}`)
        return 1
      }
      out()
      out(say(`  Vou analisar ${address.repo}. Para isso, saem deste computador:`, `  About to analyze ${address.repo}. For that, this leaves your computer:`))
      out(
        say(
          '    - para o GitHub: o endereço do repositório, para baixar os arquivos numa pasta temporária (apagada no fim) e ver licença, estrelas e datas',
          '    - to GitHub: the repository address, to download the files to a temporary folder (deleted at the end) and see its license, stars and dates',
        ),
      )
      out(say('    - para o npm, o PyPI e o OSV: o nome e a versão dos pacotes que ele cita', '    - to npm, PyPI and OSV: the name and version of the packages it cites'))
      out(say('  Nada do repositório é executado.', '  Nothing in the repository is run.'))
      if (!isYes(await question())) {
        out(`  ${nothing}`)
        return 0
      }
    }
    out(say(`  Lendo ${address.repo}...`, `  Reading ${address.repo}...`))
    const read = await readAddress(address.repo, deps.base ? { base: deps.base } : {})
    if (!read) {
      err(
        say(
          '  Não deu para ler: confira o endereço e a internet. Um repositório privado, que não existe ou grande demais, ou um computador sem git, também dão isto.',
          '  Could not read it: check the address and the internet. A repository that is private, missing or too large, or a computer without git, also gives this.',
        ),
      )
      return 1
    }
    printAnalysis(await finish(read, true), `https://github.com/${address.repo}`, out)
    printInstallAnswer(address.repo, catalog, deps)
    return 0
  }

  const folder = resolve(deps.cwd, target)
  let what: Stats | null = null
  try {
    what = statSync(folder)
  } catch {
    // does not exist: the message below
  }
  // The link is the user's own, named on the command line: the file it points to is the one read.
  const agent = what?.isFile() ? readAgent(realpathSync(folder)) : null
  if (what?.isFile() && !agent)
    throw new UsageError(
      say(
        `${cleanText(target)} não é um arquivo de agente: precisa ser um .md de até 300 KB com nome e descrição no cabeçalho. Para o resto, use a pasta.`,
        `${cleanText(target)} is not an agent file: it must be a .md of up to 300 KB with a name and a description in its front matter. For anything else, use the folder.`,
      ),
    )
  if (!agent && !what?.isDirectory())
    throw new UsageError(
      say(
        `Não achei a pasta ${cleanText(target)}. Use uma pasta que existe ou https://github.com/<dono>/<repositório>.`,
        `No folder at ${cleanText(target)}. Use a folder that exists or https://github.com/<owner>/<repository>.`,
      ),
    )
  const read = agent ?? readFolder(folder)
  let network = false
  if (read.pacotes.length && !offline) {
    if (flags.yes) network = true
    else if (deps.interactive) {
      out()
      out(
        wrap(
          say(
            'Li tudo sem usar a internet. Para conferir os pacotes citados, saem deste computador só o nome e a versão deles, para o npm, o PyPI e o OSV:',
            'Everything was read without the internet. To check the packages cited, only their name and version leave your computer, to npm, PyPI and OSV:',
          ),
          2,
        ),
      )
      out(wrap(read.pacotes.map((p) => cleanText(packageName({ eco: p.eco, name: p.nome, version: p.versao }))).join(', '), 4))
      network = isYes(await question())
    }
  }
  printAnalysis(await finish(read, network), cleanText(tilde(folder)), out)
  return 0
}

export const cmdAnalyze = (rest: readonly string[], flags: Flags): Promise<number> =>
  analyze(rest, flags, { cwd: process.cwd(), env: process.env, interactive: isInteractive(), ask, out: print, err: fail, fetch: globalThis.fetch, policies: () => cliPolicy(), catalog: cliCatalogOrNull })
