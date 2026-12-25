// specialist-agent skill create [folder], skill validate <path> and skill publish <path> (spec core/create-skill.md R8
// to R17): asks a few questions in the user's own terminal (or reads them from --from), shows the SKILL.md with the
// format check and the catalog's security read, and only after a yes writes <folder>/<name>/SKILL.md, or the same in
// each AI's skills folder with --ai, never over anything that exists. validate runs the same checks on a skill that
// exists and writes nothing; publish adds the steps to the catalog and the form's address, and sends nothing.
// The rules live in @specialist-agent/core/node/skill-draft, skill-targets and skill-validate, and core/skill-text.
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  EXAMPLES_MAX,
  ITEM_MAX,
  NAME_MAX,
  STEPS_MAX,
  SkillDraftError,
  checkAnswers,
  descriptionErrors,
  itemErrors,
  nameErrors,
  normalizeDescription,
  prepareSkill,
  readAnswersFile,
  saveSkillTo,
  type AnswerErrorId,
  type AnswersFileErrorId,
  type FormatCheck,
  type SecurityRead,
  type SkillAnswers,
  type SkillDraft,
  type SkillTarget,
} from '@specialist-agent/core/node/skill-draft'
import { skillTargets } from '@specialist-agent/core/node/skill-targets'
import { validateSkill, type FolderRead, type SkillValidation, type ValidateErrorId } from '@specialist-agent/core/node/skill-validate'
import { PRODUCT_REPO } from '@specialist-agent/core/github-repo'
import { PUBLISH_STEPS, shownText, suggestProjectUrl } from '@specialist-agent/core/skill-text'
import type { OS } from '@specialist-agent/core/types'
import { AI_NAME, type Env } from 'specialist-context'
import { UsageError, flagText, lookUp, type Flags } from '../args.ts'
import { aiNames, readAi } from '../context-controller.ts'
import { Aborted, readLine, type TtyInput, type TtyOutput } from '../geo/secret.ts'
import { CLI, isYes, tilde } from '../ui.ts'
import { say as tx } from '../lang.ts'

export const SKILL_ACTIONS: Readonly<Record<string, 'create' | 'validate' | 'publish'>> = { create: 'create', validate: 'validate', publish: 'publish' }
/** Refused answers to one question before the run gives up. */
export const MAX_TRIES = 3

export interface SkillDeps {
  input: TtyInput
  output: TtyOutput
  errors: TtyOutput
  cwd: string
  /** The home folder and environment the AIs' skills folders come from (`--ai`); the tests pass a temporary one. */
  home: string
  env: Env
  os: OS
}

const ANSWER_TEXT: Record<AnswerErrorId, string> = {
  get 'name-invalid'() { return tx('Use só letras minúsculas, números e hífens entre eles, como revisar-pdf.', 'Use only lowercase letters, numbers and hyphens between them, like review-pdf.') },
  get 'name-long'() { return tx(`Use até ${NAME_MAX} caracteres.`, `Use up to ${NAME_MAX} characters.`) },
  get 'name-reserved'() { return tx('Esse nome é reservado: não pode ter "claude" nem "anthropic", nem ser specialist-router.', 'This name is reserved: it cannot contain "claude" or "anthropic", or be specialist-router.') },
  get 'description-short'() { return tx(`Escreva pelo menos ${DESCRIPTION_MIN} caracteres: o que a skill faz e quando a IA deve usar.`, `Write at least ${DESCRIPTION_MIN} characters: what the skill does and when the AI should use it.`) },
  get 'description-long'() { return tx(`Use até ${DESCRIPTION_MAX} caracteres.`, `Use up to ${DESCRIPTION_MAX} characters.`) },
  get 'description-tag'() { return tx('Tire as tags como <b> ou <exemplo>: o formato das skills não aceita tags na descrição.', 'Remove tags like <b> or <example>: the skill format does not accept tags in the description.') },
  get 'steps-missing'() { return tx('Escreva pelo menos um passo.', 'Write at least one step.') },
  get 'steps-too-many'() { return tx(`Use até ${STEPS_MAX} passos.`, `Use up to ${STEPS_MAX} steps.`) },
  get 'examples-too-many'() { return tx(`Use até ${EXAMPLES_MAX} exemplos.`, `Use up to ${EXAMPLES_MAX} examples.`) },
  get 'item-empty'() { return tx('O item está vazio.', 'The item is empty.') },
  get 'item-long'() { return tx(`Cada item vai até ${ITEM_MAX} caracteres.`, `Each item takes up to ${ITEM_MAX} characters.`) },
  get control() { return tx('Tem um caractere de controle: escreva só texto.', 'It has a control character: write only text.') },
}

const FORMAT_TEXT: Record<string, string> = {
  get 'no-front-matter'() { return tx('falta o cabeçalho entre linhas ---', 'the header between --- lines is missing') },
  get 'name-missing'() { return tx('falta o name', 'the name is missing') },
  get 'description-missing'() { return tx('falta a description', 'the description is missing') },
  get 'body-empty'() { return tx('não tem nada depois do cabeçalho', 'there is nothing after the header') },
  get 'file-too-large'() { return tx('passa de 300 KB', 'it is over 300 KB') },
  get 'name-differs-from-folder'() { return tx('o name é diferente do nome da pasta', 'the name is different from the folder name') },
  get 'sem-licenca'() { return tx('a pasta não tem arquivo de licença (LICENSE): sem ele, quem recebe a skill não sabe se pode usar e copiar', 'the folder has no license file (LICENSE): without it, whoever gets the skill does not know if they can use and copy it') },
}

/** Why the --from file was refused; `field` is a name from the file, already made safe to show. */
const FROM_TEXT: Record<AnswersFileErrorId, (field: string) => string> = {
  unreadable: () => tx('não consegui abrir o arquivo', 'the file could not be opened'),
  'too-large': () => tx('o arquivo passa de 64 KB', 'the file is over 64 KB'),
  'not-utf8': () => tx('o arquivo não está em UTF-8', 'the file is not in UTF-8'),
  json: () => tx('não é um JSON válido', 'it is not valid JSON'),
  'not-object': () => tx('o JSON precisa ser um objeto { ... }', 'the JSON must be an object { ... }'),
  'unknown-field': (f) => tx(`o campo "${f}" não existe (use name, description, steps, examples e manual)`, `the field "${f}" does not exist (use name, description, steps, examples and manual)`),
  'missing-field': (f) => tx(`falta o campo "${f}"`, `the field "${f}" is missing`),
  'wrong-type': (f) => tx(`o campo "${f}" tem o tipo errado (name e description são texto, steps e examples são listas de texto, manual é true ou false)`, `the field "${f}" has the wrong type (name and description are text, steps and examples are lists of text, manual is true or false)`),
}

const VALIDATE_TEXT: Record<ValidateErrorId, string> = {
  get missing() { return tx('não existe', 'does not exist') },
  get 'no-skill-file'() { return tx('é uma pasta sem SKILL.md', 'is a folder without SKILL.md') },
  get unreadable() { return tx('não deu para ler', 'could not be read') },
}

/** One sentence per finding of an instruction file (`scripts/security-rules.mjs`); any other id gets the last one. */
export const FINDING_TEXT: Record<string, string> = {
  get injecao() { return tx('Tem frases que tentam mudar as instruções da IA.', "It has sentences that try to change the AI's instructions.") },
  get 'texto-oculto'() { return tx('Tem texto invisível, que só a IA lê.', 'It has invisible text that only the AI reads.') },
  get 'instrucao-escondida'() { return tx('Tem uma ordem para a IA escondida num comentário.', 'It has an order to the AI hidden in a comment.') },
  get credenciais() { return tx('Manda ler arquivos de senha ou de chaves (como ~/.ssh).', 'It tells the AI to read password or key files (like ~/.ssh).') },
  get 'comando-ao-carregar'() { return tx('Roda um comando no terminal assim que a IA carrega a skill.', 'It runs a terminal command as soon as the AI loads the skill.') },
  get 'baixa-e-executa'() { return tx('Manda baixar um script da internet e rodar na hora.', 'It tells the AI to download a script from the internet and run it right away.') },
}
const otherFinding = () => tx('Achado da leitura de segurança.', 'Finding of the security reading.')

/** Control and text direction characters become `?`: what is shown never moves the cursor or flips the line. */
const shown = shownText

class TooManyTries extends Error {
  constructor() {
    super('too many tries')
    this.name = 'TooManyTries'
  }
}

function terminal(deps: SkillDeps) {
  const out = (line = '') => void deps.output.write(line + '\n')
  const err = (line: string) => void deps.errors.write(line + '\n')
  // The echo of what is typed goes out without C1 and text direction characters; the reader never echoes C0 (ESC
  // sequences are dropped) and backspace's "\b \b" stays.
  const echo: TtyOutput = { isTTY: deps.output.isTTY, write: (s: string) => deps.output.write(s.replace(/[\u0080-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '?')) }
  const line = (question: string) => readLine(question, deps.input, echo, { hidden: false })
  /** Asks until the answer has no error, up to MAX_TRIES. */
  const one = async (question: string, check: (v: string) => AnswerErrorId[]) => {
    for (let tries = 0; tries < MAX_TRIES; tries++) {
      const v = await line(question)
      const errors = check(v)
      if (!errors.length) return v
      err('    ' + ANSWER_TEXT[errors[0]!])
    }
    throw new TooManyTries()
  }
  /** One item per line; an empty line ends the list once it has `min` items. */
  const many = async (max: number, min: number) => {
    const items: string[] = []
    let refused = 0
    while (items.length < max) {
      const v = await line(`    ${items.length + 1}. `)
      const errors: AnswerErrorId[] = v ? itemErrors(v) : items.length >= min ? [] : ['steps-missing']
      if (!v && !errors.length) break
      if (!errors.length) {
        items.push(v)
        continue
      }
      err('    ' + ANSWER_TEXT[errors[0]!])
      if (++refused >= MAX_TRIES) throw new TooManyTries()
    }
    return items
  }
  return { out, err, line, one, many }
}

type Terminal = ReturnType<typeof terminal>

async function askAnswers(t: Terminal): Promise<SkillAnswers> {
  t.out()
  t.out(tx('  Criar uma skill: responda, confira a prévia e só então ela é gravada. Ctrl+C cancela.', '  Create a skill: answer, check the preview and only then it is written. Ctrl+C cancels.'))
  t.out()
  const name = await t.one(tx(`  Nome (letras minúsculas, números e hífens, até ${NAME_MAX}): `, `  Name (lowercase letters, numbers and hyphens, up to ${NAME_MAX}): `), nameErrors)
  const description = await t.one(tx(`  O que ela faz e quando a IA deve usar (${DESCRIPTION_MIN} a ${DESCRIPTION_MAX} caracteres): `, `  What it does and when the AI should use it (${DESCRIPTION_MIN} to ${DESCRIPTION_MAX} characters): `), (v) => descriptionErrors(normalizeDescription(v)))
  t.out(tx(`  Passos que a IA segue, um por linha (até ${STEPS_MAX}; Enter numa linha vazia termina):`, `  Steps the AI follows, one per line (up to ${STEPS_MAX}; Enter on an empty line ends):`))
  const steps = await t.many(STEPS_MAX, 1)
  t.out(tx(`  Exemplos de pedidos que usam a skill, um por linha (até ${EXAMPLES_MAX}; Enter vazio pula ou termina):`, `  Examples of requests that use the skill, one per line (up to ${EXAMPLES_MAX}; empty Enter skips or ends):`))
  const examples = await t.many(EXAMPLES_MAX, 0)
  const manual = isYes(await t.line(tx('  Só você chama a skill (com /nome), sem a IA decidir sozinha? [s/N] ', '  Only you call the skill (with /name), without the AI deciding by itself? [y/N] ')))
  return { name, description, steps, examples, manual }
}

const levelText = (level: SecurityRead['level'], any: boolean) => (level === 'ok' ? (any ? tx('só informação', 'only information') : tx('nada achado', 'nothing found')) : level === 'risk' ? tx('risco', 'risk') : tx('atenção', 'warning'))

function showFindings(t: Terminal, findings: readonly (SecurityRead['findings'][number] & { file?: string | null })[]): void {
  for (const f of findings) {
    const where = [f.file ? shown(f.file.slice(0, 160)) : '', f.line ? `${tx('linha', 'line')} ${f.line}` : ''].filter(Boolean).join(', ')
    t.out(`    - ${f.id} (${f.level === 'warning' ? tx('atenção', 'warning') : f.level === 'risk' ? tx('risco', 'risk') : f.level}${where ? `, ${where}` : ''}): ${FINDING_TEXT[f.id] ?? otherFinding()}`)
    if (f.excerpt) t.out(`      ${shown(f.excerpt.slice(0, 160))}`)
  }
}

/** Each counter above zero of what the folder read left out (R16), with what it means. */
const LEFT_OUT: [keyof Omit<FolderRead['read'], 'lidos' | 'maisLidos' | 'parcial' | 'agentes'>, (n: number) => string][] = [
  ['grandes', (n) => tx(`${n} passam de 300 KB e não foram lidos`, `${n} are over 300 KB and were not read`)],
  ['limite', (n) => tx(`${n} além dos 1.500 primeiros não foram lidos`, `${n} beyond the first 1,500 were not read`)],
  ['binarios', (n) => tx(`${n} são programas compilados, que não dá para ler`, `${n} are compiled programs, which cannot be read`)],
  ['fonte', (n) => tx(`${n} são código numa linguagem que a leitura não cobre`, `${n} are code in a language the reading does not cover`)],
  ['ignorados', (n) => tx(`${n} são código em pasta de teste, exemplo ou build, que a leitura pula`, `${n} are code in a test, example or build folder, which the reading skips`)],
  ['links', (n) => tx(`${n} atalhos (links) ou guardados no Git LFS não foram seguidos`, `${n} shortcuts (links) or files kept in Git LFS were not followed`)],
]

/** The rest of the skill's folder (R16): what was read, what was left out, the packages not checked and the findings. */
function showFolder(t: Terminal, folder: FolderRead): void {
  const { read, level, findings, packages } = folder
  const total = read.lidos.length + read.maisLidos
  t.out(tx(`  Resto da pasta: li ${total} ${total === 1 ? 'arquivo' : 'arquivos'} (o SKILL.md incluído), sem internet.`, `  Rest of the folder: read ${total} ${total === 1 ? 'file' : 'files'} (SKILL.md included), without internet.`))
  for (const p of read.lidos) t.out(`    - ${shown(p.slice(0, 160))}`)
  if (read.maisLidos) t.out(tx(`    e mais ${read.maisLidos}`, `    and ${read.maisLidos} more`))
  for (const [key, text] of LEFT_OUT) if (read[key]) t.out(tx(`    Ficou de fora: ${text(read[key])}.`, `    Left out: ${text(read[key])}.`))
  if (read.parcial) t.out(tx('    A pasta passa de 20.000 itens: a leitura parou no meio.', '    The folder has more than 20,000 items: the reading stopped halfway.'))
  if (packages.length) t.out(tx(`    Pacotes citados, não conferidos (sem internet): ${packages.map((p) => shown(`${p.eco} ${p.nome}`.slice(0, 80))).join(', ')}.`, `    Packages mentioned, not checked (no internet): ${packages.map((p) => shown(`${p.eco} ${p.nome}`.slice(0, 80))).join(', ')}.`))
  t.out(tx(`  Leitura de segurança do resto da pasta: ${levelText(level, findings.length > 0)}.`, `  Security reading of the rest of the folder: ${levelText(level, findings.length > 0)}.`))
  showFindings(t, findings)
}

/** The R4 result and the security read with each finding (R10); `security` null: the file was not read. */
function showChecks(t: Terminal, format: FormatCheck, security: SecurityRead | null, folder?: FolderRead): void {
  const { errors, warnings } = format
  t.out(errors.length ? tx(`  Formato: ${errors.map((e) => FORMAT_TEXT[e.id] ?? e.id).join('; ')}.`, `  Format: ${errors.map((e) => FORMAT_TEXT[e.id] ?? e.id).join('; ')}.`) : tx('  Formato: ok.', '  Format: ok.'))
  for (const w of warnings) t.out(tx(`  Aviso: ${FORMAT_TEXT[w.id] ?? w.id}.`, `  Warning: ${FORMAT_TEXT[w.id] ?? w.id}.`))
  if (!security) t.out(tx('  Leitura de segurança: não feita, o arquivo passa do limite de leitura.', '  Security reading: not done, the file is over the reading limit.'))
  else {
    t.out(tx(`  Leitura de segurança: ${levelText(security.level, security.findings.length > 0)}.`, `  Security reading: ${levelText(security.level, security.findings.length > 0)}.`))
    showFindings(t, security.findings)
  }
  if (folder) showFolder(t, folder)
  if (security || folder) t.out(tx('  Lido por padrões neste computador; não é veredito.', '  Read by patterns on this computer; it is not a verdict.'))
}

function showDraft(t: Terminal, draft: SkillDraft, files: readonly string[], manual: boolean): void {
  t.out()
  t.out(files.length === 1 ? tx(`  Prévia de ${tilde(files[0]!)}`, `  Preview of ${tilde(files[0]!)}`) : tx(`  Prévia do SKILL.md, que vai para ${files.length} pastas:`, `  Preview of the SKILL.md, which goes to ${files.length} folders:`))
  if (files.length > 1) for (const f of files) t.out(`    - ${tilde(f)}`)
  t.out('  ' + '-'.repeat(60))
  for (const l of (draft.text ?? '').replace(/\n$/, '').split('\n')) t.out('    ' + shown(l))
  t.out('  ' + '-'.repeat(60))
  t.out(manual ? tx('  Na lista da IA: 0 tokens (só carrega quando você chama).', "  In the AI's list: 0 tokens (it only loads when you call it).") : tx(`  Na lista da IA: ~${draft.tokens} tokens em toda conversa.`, `  In the AI's list: ~${draft.tokens} tokens in every conversation.`))
  showChecks(t, draft.format, draft.security)
}

/** A name from a file, safe to show: no control or direction character, at most 40 characters. */
const fieldShown = (f = '') => shown(f.slice(0, 40))

/** The answers of --from (R13), or null after saying why they were refused. */
function answersFromFile(t: Terminal, file: string): SkillAnswers | null {
  const read = readAnswersFile(file)
  if (!read.ok) {
    t.err(tx(`  Não usei ${tilde(file)}: ${FROM_TEXT[read.id](fieldShown(read.field))}. Nada foi gravado.`, `  ${tilde(file)} was not used: ${FROM_TEXT[read.id](fieldShown(read.field))}. Nothing was written.`))
    return null
  }
  const errors = checkAnswers(read.answers)
  if (!errors.length) return read.answers
  for (const e of errors) t.err(`    ${e.field}: ${ANSWER_TEXT[e.id]}`)
  t.err(tx(`  As respostas de ${tilde(file)} têm erros. Nada foi gravado.`, `  The answers in ${tilde(file)} have errors. Nothing was written.`))
  return null
}

/** The folders of --ai (R12), or null after saying which AI is missing. */
function aiTargets(t: Terminal, flags: Flags, deps: SkillDeps, asked: NonNullable<ReturnType<typeof readAi>>): SkillTarget[] | null {
  const { destinations, absent } = skillTargets(asked, { home: deps.home, project: deps.cwd, env: deps.env, os: deps.os }, { project: !!flags.project })
  if (absent.length) {
    t.err(tx(`  Não achei o ${AI_NAME[absent[0]!]} neste computador (a pasta de configuração dele não existe). Nada foi gravado.`, `  Could not find ${AI_NAME[absent[0]!]} on this computer (its settings folder does not exist). Nothing was written.`))
    return null
  }
  if (!destinations.length) {
    t.err(tx(`  Não achei ${aiNames('nem')} neste computador. Nada foi gravado.`, `  Could not find ${aiNames('nem')} on this computer. Nothing was written.`))
    return null
  }
  return destinations
}

async function create(rest: readonly string[], flags: Flags, deps: SkillDeps): Promise<number> {
  if (rest.length > 1) throw new UsageError(tx(`O skill create recebe no máximo uma pasta. Use: ${CLI} skill create [pasta]`, `skill create takes at most one folder. Use: ${CLI} skill create [folder]`))
  const asked = readAi(flagText(flags, 'ai'))
  if (asked && rest.length) throw new UsageError(tx(`Use uma pasta ou --ai, não os dois: ${CLI} skill create [pasta] ou ${CLI} skill create --ai <ia>.`, `Use a folder or --ai, not both: ${CLI} skill create [folder] or ${CLI} skill create --ai <ai>.`))
  if (flags.project && !asked) throw new UsageError(tx(`A opção --project só serve com --ai: ${CLI} skill create --ai claude --project.`, `The --project option only works with --ai: ${CLI} skill create --ai claude --project.`))
  const from = flagText(flags, 'from')
  const t = terminal(deps)
  const tty = !!deps.input.isTTY && !!deps.output.isTTY && typeof deps.input.setRawMode === 'function'
  if (from === undefined && !tty) {
    t.err(tx(`  O skill create faz perguntas e só roda numa janela de terminal aberta por você (ou com --from <respostas.json>). Nada foi gravado.`, '  skill create asks questions and only runs in a terminal window that you opened (or with --from <answers.json>). Nothing was written.'))
    return 1
  }
  // The AIs are looked up before any question: a missing one stops the run before the person types anything.
  let targets = asked ? aiTargets(t, flags, deps, asked) : null
  if (asked && !targets) return 1
  try {
    const answers = from === undefined ? await askAnswers(t) : answersFromFile(t, resolve(deps.cwd, from))
    if (!answers) return 1
    if (!targets) {
      const typed = rest[0] ?? (from === undefined ? await t.line(tx('  Pasta onde criar a skill (Enter: a pasta atual): ', '  Folder to create the skill in (Enter: the current folder): ')) : '')
      targets = [{ folder: resolve(deps.cwd, typed || '.') }]
    }
    const draft = prepareSkill(answers)
    showDraft(t, draft, targets.map((d) => join(d.folder, answers.name.trim(), 'SKILL.md')), answers.manual === true)
    t.out()
    if (draft.blocked) {
      t.err(draft.format.errors.length ? tx('  Não gravei: o formato tem erros.', '  Not written: the format has errors.') : tx('  Não gravei: a leitura de segurança achou o que está acima. Mude esse texto e rode de novo.', '  Not written: the security reading found what is above. Change that text and run again.'))
      return 1
    }
    if (flags.dryRun) {
      t.out(tx('  --dry-run: nada foi gravado.', '  --dry-run: nothing was written.'))
      return 0
    }
    if (!flags.yes) {
      if (!tty) {
        t.err(tx('  Sem uma janela de terminal não dá para perguntar: rode de novo com --yes para gravar. Nada foi gravado.', '  Without a terminal window there is no way to ask: run again with --yes to write. Nothing was written.'))
        return 1
      }
      if (!isYes(await t.line(tx('  Criar a skill agora? [s/N] ', '  Create the skill now? [y/N] ')))) {
        t.out(tx('  Nada foi gravado.', '  Nothing was written.'))
        return 0
      }
    }
    const saved = saveSkillTo(targets, answers)
    for (const f of saved) t.out(tx(`  Skill criada: ${tilde(f)}`, `  Skill created: ${tilde(f)}`))
    t.out(
      asked
        ? tx('  A IA vê a skill numa conversa nova.', '  The AI sees the skill in a new conversation.')
        : tx(`  Para o Claude Code usar, a pasta ${answers.name.trim()} precisa estar em ~/.claude/skills (todos os projetos) ou em .claude/skills do projeto.`, `  For Claude Code to use it, the folder ${answers.name.trim()} must be in ~/.claude/skills (every project) or in the project's .claude/skills.`),
    )
    return 0
  } catch (e) {
    if (e instanceof Aborted) {
      t.out(tx('  Cancelado. Nada foi gravado.', '  Canceled. Nothing was written.'))
      return 130
    }
    if (e instanceof TooManyTries) {
      t.err(tx(`  ${MAX_TRIES} respostas recusadas seguidas. Nada foi gravado.`, `  ${MAX_TRIES} refused answers in a row. Nothing was written.`))
      return 1
    }
    if (e instanceof SkillDraftError) {
      t.err(
        e.code === 'exists'
          ? tx(`  Já existe ${e.paths.map(tilde).join(', ')}: nada foi trocado. Escolha outro nome ou outra pasta.`, `  ${e.paths.map(tilde).join(', ')} already exists: nothing was replaced. Choose another name or another folder.`)
          : e.code === 'no-folder'
            ? tx(`  A pasta ${tilde(e.paths[0] ?? deps.cwd)} não existe. Nada foi gravado.`, `  The folder ${tilde(e.paths[0] ?? deps.cwd)} does not exist. Nothing was written.`)
            : tx('  Não consegui gravar a skill. Nada ficou no lugar.', '  Could not write the skill. Nothing was left in place.'),
      )
      return 1
    }
    throw e
  }
}

/** The checks of an existing SKILL.md or skill folder (R14), printed; null when it could not be read. Reads only. */
function checked(rest: readonly string[], flags: Flags, deps: SkillDeps, action: 'validate' | 'publish'): SkillValidation | null {
  if (rest.length !== 1) throw new UsageError(tx(`Diga qual skill ${action === 'validate' ? 'conferir' : 'publicar'}: ${CLI} skill ${action} <pasta ou SKILL.md>`, `Say which skill to ${action}: ${CLI} skill ${action} <folder or SKILL.md>`))
  if (flags.ai || flags.project || flags.from || flags.yes || flags.dryRun) throw new UsageError(tx(`O skill ${action} só lê: não recebe --ai, --project, --from, --yes nem --dry-run.`, `skill ${action} only reads: it does not take --ai, --project, --from, --yes or --dry-run.`))
  const t = terminal(deps)
  const path = resolve(deps.cwd, rest[0]!)
  const r = validateSkill(path)
  if ('error' in r) {
    t.err(tx(`  ${tilde(path)} ${VALIDATE_TEXT[r.error]}. Nada foi conferido.`, `  ${tilde(path)} ${VALIDATE_TEXT[r.error]}. Nothing was checked.`))
    return null
  }
  t.out()
  t.out(tx(`  Conferi ${tilde(r.file)}`, `  Checked ${tilde(r.file)}`))
  showChecks(t, r.format, r.security, r.folder)
  t.out()
  t.out(r.ok ? tx('  Passou no formato e na leitura de segurança.', '  It passed the format check and the security reading.') : tx('  Não passou: veja o que está acima.', '  It did not pass: see what is above.'))
  return r
}

/** `skill validate <path>` (R14): exit 0 when it passes. */
const validate = (rest: readonly string[], flags: Flags, deps: SkillDeps): number => (checked(rest, flags, deps, 'validate')?.ok ? 0 : 1)

/** Each fixed step of R17, in the terminal's words. */
const PUBLISH_TEXT: Record<(typeof PUBLISH_STEPS)[number], string> = {
  get repository() { return tx('Ponha a pasta da skill num repositório público do GitHub (skills/<nome>/SKILL.md, ou o SKILL.md na raiz).', "Put the skill's folder in a public GitHub repository (skills/<name>/SKILL.md, or SKILL.md at the root).") },
  get license() { return tx('Deixe uma licença clara no repositório (um arquivo LICENSE): sem ela, o projeto só entra com aviso.', 'Leave a clear license in the repository (a LICENSE file): without it, the project only gets in with a warning.') },
  get suggest() { return tx('Abra o formulário "Sugerir um projeto" abaixo, cole o endereço do repositório e envie você mesmo. Um robô lê o projeto, sem rodar nada, e comenta um rascunho de ficha.', 'Open the "Suggest a project" form below, paste the repository address and send it yourself. A robot reads the project, without running anything, and comments a draft entry.') },
  get curation() { return tx('Quem decide é a curadoria. A vitrine pede 500 estrelas ou mais; mods novos do Claude Code podem entrar antes.', 'Curation decides. The showcase asks for 500 stars or more; new Claude Code mods can get in earlier.') },
}

/**
 * `skill publish <path>` (R17): runs `skill validate` and, only when it passes, prints the fixed steps and the "Suggest a
 * project" form with the skill's name and description filled in. It sends nothing and needs no account or token.
 */
function publish(rest: readonly string[], flags: Flags, deps: SkillDeps): number {
  const r = checked(rest, flags, deps, 'publish')
  const t = terminal(deps)
  if (!r?.ok) {
    if (r) t.err(tx('  Não preparei a proposta: a skill precisa passar na conferência acima.', '  The proposal was not prepared: the skill must pass the check above.'))
    return 1
  }
  t.out()
  t.out(tx('  Para entrar no catálogo:', '  To get into the catalog:'))
  PUBLISH_STEPS.forEach((step, i) => t.out(`    ${i + 1}. ${PUBLISH_TEXT[step]}`))
  t.out()
  t.out(`  ${suggestProjectUrl(PRODUCT_REPO, r.header)}`)
  t.out(tx('  Nada foi enviado: o endereço só abre o formulário no GitHub, e quem envia é você.', '  Nothing was sent: the address only opens the form on GitHub, and you are the one who sends it.'))
  return 0
}

/** `skill [create|validate|publish]`: with no action, lists the actions and exits with 0. */
export async function skill(rest: readonly string[], flags: Flags, deps: SkillDeps): Promise<number> {
  const [first, ...more] = rest
  if (first === undefined) {
    deps.output.write(
      tx(`\n  ${CLI} skill create [pasta]     cria uma skill nova respondendo algumas perguntas`, `\n  ${CLI} skill create [folder]     creates a new skill by answering a few questions`) +
        tx(`\n  ${CLI} skill validate <pasta>   confere o formato e a segurança de uma skill que já existe`, `\n  ${CLI} skill validate <folder>   checks the format and security of a skill that already exists`) +
        tx(`\n  ${CLI} skill publish <pasta>    confere e mostra como pôr a skill no catálogo, sem enviar nada`, `\n  ${CLI} skill publish <folder>    checks it and shows how to get the skill into the catalog, without sending anything`) +
        tx(`\n  Veja a ajuda: ${CLI} help skill\n\n`, `\n  See the help: ${CLI} help skill\n\n`),
    )
    return 0
  }
  const action = lookUp(SKILL_ACTIONS, first)
  if (!action) throw new UsageError(tx(`Ação desconhecida: skill ${first}. Use: ${CLI} skill create [pasta], ${CLI} skill validate <pasta> ou ${CLI} skill publish <pasta>`, `Unknown action: skill ${first}. Use: ${CLI} skill create [folder], ${CLI} skill validate <folder> or ${CLI} skill publish <folder>`))
  if (action === 'publish') return publish(more, flags, deps)
  return action === 'validate' ? validate(more, flags, deps) : create(more, flags, deps)
}

export const cmdSkill = (rest: readonly string[], flags: Flags): Promise<number> =>
  skill(rest, flags, { input: process.stdin, output: process.stdout, errors: process.stderr, cwd: process.cwd(), home: homedir(), env: process.env, os: currentOS(process.platform) })
