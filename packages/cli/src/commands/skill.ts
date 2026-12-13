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
  'name-invalid': 'Use só letras minúsculas, números e hífens entre eles, como revisar-pdf.',
  'name-long': `Use até ${NAME_MAX} caracteres.`,
  'name-reserved': 'Esse nome é reservado: não pode ter "claude" nem "anthropic", nem ser specialist-roteador.',
  'description-short': `Escreva pelo menos ${DESCRIPTION_MIN} caracteres: o que a skill faz e quando a IA deve usar.`,
  'description-long': `Use até ${DESCRIPTION_MAX} caracteres.`,
  'description-tag': 'Tire as tags como <b> ou <exemplo>: o formato das skills não aceita tags na descrição.',
  'steps-missing': 'Escreva pelo menos um passo.',
  'steps-too-many': `Use até ${STEPS_MAX} passos.`,
  'examples-too-many': `Use até ${EXAMPLES_MAX} exemplos.`,
  'item-empty': 'O item está vazio.',
  'item-long': `Cada item vai até ${ITEM_MAX} caracteres.`,
  control: 'Tem um caractere de controle: escreva só texto.',
}

const FORMAT_TEXT: Record<string, string> = {
  'no-front-matter': 'falta o cabeçalho entre linhas ---',
  'name-missing': 'falta o name',
  'description-missing': 'falta a description',
  'body-empty': 'não tem nada depois do cabeçalho',
  'file-too-large': 'passa de 300 KB',
  'name-differs-from-folder': 'o name é diferente do nome da pasta',
  'sem-licenca': 'a pasta não tem arquivo de licença (LICENSE): sem ele, quem recebe a skill não sabe se pode usar e copiar',
}

/** Why the --from file was refused; `field` is a name from the file, already made safe to show. */
const FROM_TEXT: Record<AnswersFileErrorId, (field: string) => string> = {
  unreadable: () => 'não consegui abrir o arquivo',
  'too-large': () => 'o arquivo passa de 64 KB',
  'not-utf8': () => 'o arquivo não está em UTF-8',
  json: () => 'não é um JSON válido',
  'not-object': () => 'o JSON precisa ser um objeto { ... }',
  'unknown-field': (f) => `o campo "${f}" não existe (use name, description, steps, examples e manual)`,
  'missing-field': (f) => `falta o campo "${f}"`,
  'wrong-type': (f) => `o campo "${f}" tem o tipo errado (name e description são texto, steps e examples são listas de texto, manual é true ou false)`,
}

const VALIDATE_TEXT: Record<ValidateErrorId, string> = {
  missing: 'não existe',
  'no-skill-file': 'é uma pasta sem SKILL.md',
  unreadable: 'não deu para ler',
}

/** One sentence per finding of an instruction file (`scripts/security-rules.mjs`); any other id gets the last one. */
export const FINDING_TEXT: Record<string, string> = {
  injecao: 'Tem frases que tentam mudar as instruções da IA.',
  'texto-oculto': 'Tem texto invisível, que só a IA lê.',
  'instrucao-escondida': 'Tem uma ordem para a IA escondida num comentário.',
  credenciais: 'Manda ler arquivos de senha ou de chaves (como ~/.ssh).',
  'comando-ao-carregar': 'Roda um comando no terminal assim que a IA carrega a skill.',
  'baixa-e-executa': 'Manda baixar um script da internet e rodar na hora.',
}
const OTHER_FINDING = 'Achado da leitura de segurança.'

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
  t.out('  Criar uma skill: responda, confira a prévia e só então ela é gravada. Ctrl+C cancela.')
  t.out()
  const name = await t.one(`  Nome (letras minúsculas, números e hífens, até ${NAME_MAX}): `, nameErrors)
  const description = await t.one(`  O que ela faz e quando a IA deve usar (${DESCRIPTION_MIN} a ${DESCRIPTION_MAX} caracteres): `, (v) => descriptionErrors(normalizeDescription(v)))
  t.out(`  Passos que a IA segue, um por linha (até ${STEPS_MAX}; Enter numa linha vazia termina):`)
  const steps = await t.many(STEPS_MAX, 1)
  t.out(`  Exemplos de pedidos que usam a skill, um por linha (até ${EXAMPLES_MAX}; Enter vazio pula ou termina):`)
  const examples = await t.many(EXAMPLES_MAX, 0)
  const manual = isYes(await t.line('  Só você chama a skill (com /nome), sem a IA decidir sozinha? [s/N] '))
  return { name, description, steps, examples, manual }
}

const levelText = (level: SecurityRead['level'], any: boolean) => (level === 'ok' ? (any ? 'só informação' : 'nada achado') : level === 'risk' ? 'risco' : 'atenção')

function showFindings(t: Terminal, findings: readonly (SecurityRead['findings'][number] & { file?: string | null })[]): void {
  for (const f of findings) {
    const where = [f.file ? shown(f.file.slice(0, 160)) : '', f.line ? `linha ${f.line}` : ''].filter(Boolean).join(', ')
    t.out(`    - ${f.id} (${f.level === 'warning' ? 'atenção' : f.level === 'risk' ? 'risco' : f.level}${where ? `, ${where}` : ''}): ${FINDING_TEXT[f.id] ?? OTHER_FINDING}`)
    if (f.excerpt) t.out(`      ${shown(f.excerpt.slice(0, 160))}`)
  }
}

/** Each counter above zero of what the folder read left out (R16), with what it means. */
const LEFT_OUT: [keyof Omit<FolderRead['read'], 'lidos' | 'maisLidos' | 'parcial'>, (n: number) => string][] = [
  ['grandes', (n) => `${n} passam de 300 KB e não foram lidos`],
  ['limite', (n) => `${n} além dos 1.500 primeiros não foram lidos`],
  ['binarios', (n) => `${n} são programas compilados, que não dá para ler`],
  ['fonte', (n) => `${n} são código numa linguagem que a leitura não cobre`],
  ['ignorados', (n) => `${n} são código em pasta de teste, exemplo ou build, que a leitura pula`],
  ['links', (n) => `${n} atalhos (links) não foram seguidos`],
]

/** The rest of the skill's folder (R16): what was read, what was left out, the packages not checked and the findings. */
function showFolder(t: Terminal, folder: FolderRead): void {
  const { read, level, findings, packages } = folder
  const total = read.lidos.length + read.maisLidos
  t.out(`  Resto da pasta: li ${total} ${total === 1 ? 'arquivo' : 'arquivos'} (o SKILL.md incluído), sem internet.`)
  for (const p of read.lidos) t.out(`    - ${shown(p.slice(0, 160))}`)
  if (read.maisLidos) t.out(`    e mais ${read.maisLidos}`)
  for (const [key, text] of LEFT_OUT) if (read[key]) t.out(`    Ficou de fora: ${text(read[key])}.`)
  if (read.parcial) t.out('    A pasta passa de 20.000 itens: a leitura parou no meio.')
  if (packages.length) t.out(`    Pacotes citados, não conferidos (sem internet): ${packages.map((p) => shown(`${p.eco} ${p.nome}`.slice(0, 80))).join(', ')}.`)
  t.out(`  Leitura de segurança do resto da pasta: ${levelText(level, findings.length > 0)}.`)
  showFindings(t, findings)
}

/** The R4 result and the security read with each finding (R10); `security` null: the file was not read. */
function showChecks(t: Terminal, format: FormatCheck, security: SecurityRead | null, folder?: FolderRead): void {
  const { errors, warnings } = format
  t.out(errors.length ? `  Formato: ${errors.map((e) => FORMAT_TEXT[e.id] ?? e.id).join('; ')}.` : '  Formato: ok.')
  for (const w of warnings) t.out(`  Aviso: ${FORMAT_TEXT[w.id] ?? w.id}.`)
  if (!security) t.out('  Leitura de segurança: não feita, o arquivo passa do limite de leitura.')
  else {
    t.out(`  Leitura de segurança: ${levelText(security.level, security.findings.length > 0)}.`)
    showFindings(t, security.findings)
  }
  if (folder) showFolder(t, folder)
  if (security || folder) t.out('  Lido por padrões neste computador; não é veredito.')
}

function showDraft(t: Terminal, draft: SkillDraft, files: readonly string[], manual: boolean): void {
  t.out()
  t.out(files.length === 1 ? `  Prévia de ${tilde(files[0]!)}` : `  Prévia do SKILL.md, que vai para ${files.length} pastas:`)
  if (files.length > 1) for (const f of files) t.out(`    - ${tilde(f)}`)
  t.out('  ' + '-'.repeat(60))
  for (const l of (draft.text ?? '').replace(/\n$/, '').split('\n')) t.out('    ' + shown(l))
  t.out('  ' + '-'.repeat(60))
  t.out(manual ? '  Na lista da IA: 0 tokens (só carrega quando você chama).' : `  Na lista da IA: ~${draft.tokens} tokens em toda conversa.`)
  showChecks(t, draft.format, draft.security)
}

/** A name from a file, safe to show: no control or direction character, at most 40 characters. */
const fieldShown = (f = '') => shown(f.slice(0, 40))

/** The answers of --from (R13), or null after saying why they were refused. */
function answersFromFile(t: Terminal, file: string): SkillAnswers | null {
  const read = readAnswersFile(file)
  if (!read.ok) {
    t.err(`  Não usei ${tilde(file)}: ${FROM_TEXT[read.id](fieldShown(read.field))}. Nada foi gravado.`)
    return null
  }
  const errors = checkAnswers(read.answers)
  if (!errors.length) return read.answers
  for (const e of errors) t.err(`    ${e.field}: ${ANSWER_TEXT[e.id]}`)
  t.err(`  As respostas de ${tilde(file)} têm erros. Nada foi gravado.`)
  return null
}

/** The folders of --ai (R12), or null after saying which AI is missing. */
function aiTargets(t: Terminal, flags: Flags, deps: SkillDeps, asked: NonNullable<ReturnType<typeof readAi>>): SkillTarget[] | null {
  const { destinations, absent } = skillTargets(asked, { home: deps.home, project: deps.cwd, env: deps.env, os: deps.os }, { project: !!flags.project })
  if (absent.length) {
    t.err(`  Não achei o ${AI_NAME[absent[0]!]} neste computador (a pasta de configuração dele não existe). Nada foi gravado.`)
    return null
  }
  if (!destinations.length) {
    t.err(`  Não achei ${aiNames('nem')} neste computador. Nada foi gravado.`)
    return null
  }
  return destinations
}

async function create(rest: readonly string[], flags: Flags, deps: SkillDeps): Promise<number> {
  if (rest.length > 1) throw new UsageError(`O skill create recebe no máximo uma pasta. Use: ${CLI} skill create [pasta]`)
  const asked = readAi(flagText(flags, 'ai'))
  if (asked && rest.length) throw new UsageError(`Use uma pasta ou --ai, não os dois: ${CLI} skill create [pasta] ou ${CLI} skill create --ai <ia>.`)
  if (flags.project && !asked) throw new UsageError(`A opção --project só serve com --ai: ${CLI} skill create --ai claude --project.`)
  const from = flagText(flags, 'from')
  const t = terminal(deps)
  const tty = !!deps.input.isTTY && !!deps.output.isTTY && typeof deps.input.setRawMode === 'function'
  if (from === undefined && !tty) {
    t.err(`  O skill create faz perguntas e só roda numa janela de terminal aberta por você (ou com --from <respostas.json>). Nada foi gravado.`)
    return 1
  }
  // The AIs are looked up before any question: a missing one stops the run before the person types anything.
  let targets = asked ? aiTargets(t, flags, deps, asked) : null
  if (asked && !targets) return 1
  try {
    const answers = from === undefined ? await askAnswers(t) : answersFromFile(t, resolve(deps.cwd, from))
    if (!answers) return 1
    if (!targets) {
      const typed = rest[0] ?? (from === undefined ? await t.line('  Pasta onde criar a skill (Enter: a pasta atual): ') : '')
      targets = [{ folder: resolve(deps.cwd, typed || '.') }]
    }
    const draft = prepareSkill(answers)
    showDraft(t, draft, targets.map((d) => join(d.folder, answers.name.trim(), 'SKILL.md')), answers.manual === true)
    t.out()
    if (draft.blocked) {
      t.err(draft.format.errors.length ? '  Não gravei: o formato tem erros.' : '  Não gravei: a leitura de segurança achou o que está acima. Mude esse texto e rode de novo.')
      return 1
    }
    if (flags.dryRun) {
      t.out('  --dry-run: nada foi gravado.')
      return 0
    }
    if (!flags.yes) {
      if (!tty) {
        t.err('  Sem uma janela de terminal não dá para perguntar: rode de novo com --yes para gravar. Nada foi gravado.')
        return 1
      }
      if (!isYes(await t.line('  Criar a skill agora? [s/N] '))) {
        t.out('  Nada foi gravado.')
        return 0
      }
    }
    const saved = saveSkillTo(targets, answers)
    for (const f of saved) t.out(`  Skill criada: ${tilde(f)}`)
    t.out(
      asked
        ? '  A IA vê a skill numa conversa nova.'
        : `  Para o Claude Code usar, a pasta ${answers.name.trim()} precisa estar em ~/.claude/skills (todos os projetos) ou em .claude/skills do projeto.`,
    )
    return 0
  } catch (e) {
    if (e instanceof Aborted) {
      t.out('  Cancelado. Nada foi gravado.')
      return 130
    }
    if (e instanceof TooManyTries) {
      t.err(`  ${MAX_TRIES} respostas recusadas seguidas. Nada foi gravado.`)
      return 1
    }
    if (e instanceof SkillDraftError) {
      t.err(
        e.code === 'exists'
          ? `  Já existe ${e.paths.map(tilde).join(', ')}: nada foi trocado. Escolha outro nome ou outra pasta.`
          : e.code === 'no-folder'
            ? `  A pasta ${tilde(e.paths[0] ?? deps.cwd)} não existe. Nada foi gravado.`
            : '  Não consegui gravar a skill. Nada ficou no lugar.',
      )
      return 1
    }
    throw e
  }
}

/** The checks of an existing SKILL.md or skill folder (R14), printed; null when it could not be read. Reads only. */
function checked(rest: readonly string[], flags: Flags, deps: SkillDeps, action: 'validate' | 'publish'): SkillValidation | null {
  if (rest.length !== 1) throw new UsageError(`Diga qual skill ${action === 'validate' ? 'conferir' : 'publicar'}: ${CLI} skill ${action} <pasta ou SKILL.md>`)
  if (flags.ai || flags.project || flags.from || flags.yes || flags.dryRun) throw new UsageError(`O skill ${action} só lê: não recebe --ai, --project, --from, --yes nem --dry-run.`)
  const t = terminal(deps)
  const path = resolve(deps.cwd, rest[0]!)
  const r = validateSkill(path)
  if ('error' in r) {
    t.err(`  ${tilde(path)} ${VALIDATE_TEXT[r.error]}. Nada foi conferido.`)
    return null
  }
  t.out()
  t.out(`  Conferi ${tilde(r.file)}`)
  showChecks(t, r.format, r.security, r.folder)
  t.out()
  t.out(r.ok ? '  Passou no formato e na leitura de segurança.' : '  Não passou: veja o que está acima.')
  return r
}

/** `skill validate <path>` (R14): exit 0 when it passes. */
const validate = (rest: readonly string[], flags: Flags, deps: SkillDeps): number => (checked(rest, flags, deps, 'validate')?.ok ? 0 : 1)

/** Each fixed step of R17, in the terminal's words. */
const PUBLISH_TEXT: Record<(typeof PUBLISH_STEPS)[number], string> = {
  repository: 'Ponha a pasta da skill num repositório público do GitHub (skills/<nome>/SKILL.md, ou o SKILL.md na raiz).',
  license: 'Deixe uma licença clara no repositório (um arquivo LICENSE): sem ela, o projeto só entra com aviso.',
  suggest: 'Abra o formulário "Sugerir um projeto" abaixo, cole o endereço do repositório e envie você mesmo. Um robô lê o projeto, sem rodar nada, e comenta um rascunho de ficha.',
  curation: 'Quem decide é a curadoria. A vitrine pede 500 estrelas ou mais; mods novos do Claude Code podem entrar antes.',
}

/**
 * `skill publish <path>` (R17): runs `skill validate` and, only when it passes, prints the fixed steps and the "Suggest a
 * project" form with the skill's name and description filled in. It sends nothing and needs no account or token.
 */
function publish(rest: readonly string[], flags: Flags, deps: SkillDeps): number {
  const r = checked(rest, flags, deps, 'publish')
  const t = terminal(deps)
  if (!r?.ok) {
    if (r) t.err('  Não preparei a proposta: a skill precisa passar na conferência acima.')
    return 1
  }
  t.out()
  t.out('  Para entrar no catálogo:')
  PUBLISH_STEPS.forEach((step, i) => t.out(`    ${i + 1}. ${PUBLISH_TEXT[step]}`))
  t.out()
  t.out(`  ${suggestProjectUrl(PRODUCT_REPO, r.header)}`)
  t.out('  Nada foi enviado: o endereço só abre o formulário no GitHub, e quem envia é você.')
  return 0
}

/** `skill [create|validate|publish]`: with no action, lists the actions and exits with 0. */
export async function skill(rest: readonly string[], flags: Flags, deps: SkillDeps): Promise<number> {
  const [first, ...more] = rest
  if (first === undefined) {
    deps.output.write(
      `\n  ${CLI} skill create [pasta]     cria uma skill nova respondendo algumas perguntas` +
        `\n  ${CLI} skill validate <pasta>   confere o formato e a segurança de uma skill que já existe` +
        `\n  ${CLI} skill publish <pasta>    confere e mostra como pôr a skill no catálogo, sem enviar nada` +
        `\n  Veja a ajuda: ${CLI} help skill\n\n`,
    )
    return 0
  }
  const action = lookUp(SKILL_ACTIONS, first)
  if (!action) throw new UsageError(`Ação desconhecida: skill ${first}. Use: ${CLI} skill create [pasta], ${CLI} skill validate <pasta> ou ${CLI} skill publish <pasta>`)
  if (action === 'publish') return publish(more, flags, deps)
  return action === 'validate' ? validate(more, flags, deps) : create(more, flags, deps)
}

export const cmdSkill = (rest: readonly string[], flags: Flags): Promise<number> =>
  skill(rest, flags, { input: process.stdin, output: process.stdout, errors: process.stderr, cwd: process.cwd(), home: homedir(), env: process.env, os: currentOS(process.platform) })
