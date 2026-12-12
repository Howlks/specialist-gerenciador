// specialist-agent skill create [folder] (spec core/create-skill.md R8 to R11): asks a few questions in the user's own
// terminal, shows the SKILL.md with the format check and the catalog's security read, and only after a yes writes
// <folder>/<name>/SKILL.md, never over anything that exists. The rules live in @specialist-agent/core/node/skill-draft.
import { join, resolve } from 'node:path'
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  EXAMPLES_MAX,
  ITEM_MAX,
  NAME_MAX,
  STEPS_MAX,
  SkillDraftError,
  descriptionErrors,
  itemErrors,
  nameErrors,
  normalizeDescription,
  prepareSkill,
  saveSkill,
  type AnswerErrorId,
  type SkillAnswers,
  type SkillDraft,
} from '@specialist-agent/core/node/skill-draft'
import { UsageError, lookUp, type Flags } from '../args.ts'
import { Aborted, readLine, type TtyInput, type TtyOutput } from '../geo/secret.ts'
import { CLI, isYes, tilde } from '../ui.ts'

export const SKILL_ACTIONS: Readonly<Record<string, 'create'>> = { create: 'create' }
/** Refused answers to one question before the run gives up. */
export const MAX_TRIES = 3

export interface SkillDeps {
  input: TtyInput
  output: TtyOutput
  errors: TtyOutput
  cwd: string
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
const shown = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '?')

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

function showDraft(t: Terminal, draft: SkillDraft, file: string, manual: boolean): void {
  t.out()
  t.out(`  Prévia de ${tilde(file)}`)
  t.out('  ' + '-'.repeat(60))
  for (const l of (draft.text ?? '').replace(/\n$/, '').split('\n')) t.out('    ' + shown(l))
  t.out('  ' + '-'.repeat(60))
  t.out(manual ? '  Na lista da IA: 0 tokens (só carrega quando você chama).' : `  Na lista da IA: ~${draft.tokens} tokens em toda conversa.`)
  const { errors, warnings } = draft.format
  t.out(errors.length ? `  Formato: ${errors.map((e) => FORMAT_TEXT[e.id] ?? e.id).join('; ')}.` : '  Formato: ok.')
  for (const w of warnings) t.out(`  Aviso: ${FORMAT_TEXT[w.id] ?? w.id}.`)
  const { level, findings } = draft.security
  t.out(`  Leitura de segurança: ${level === 'ok' ? (findings.length ? 'só informação' : 'nada achado') : level === 'risco' ? 'risco' : 'atenção'}.`)
  for (const f of findings) {
    t.out(`    - ${f.id} (${f.level === 'atencao' ? 'atenção' : f.level}${f.line ? `, linha ${f.line}` : ''}): ${FINDING_TEXT[f.id] ?? OTHER_FINDING}`)
    if (f.excerpt) t.out(`      ${shown(f.excerpt.slice(0, 160))}`)
  }
  t.out('  Lido por padrões neste computador; não é veredito.')
}

async function create(rest: readonly string[], flags: Flags, deps: SkillDeps): Promise<number> {
  if (rest.length > 1) throw new UsageError(`O skill create recebe no máximo uma pasta. Use: ${CLI} skill create [pasta]`)
  const t = terminal(deps)
  if (!deps.input.isTTY || !deps.output.isTTY || typeof deps.input.setRawMode !== 'function') {
    t.err('  O skill create faz perguntas e só roda numa janela de terminal aberta por você. Nada foi gravado.')
    return 1
  }
  let folder = deps.cwd
  let name = ''
  try {
    const answers = await askAnswers(t)
    name = answers.name
    const typed = rest[0] ?? (await t.line('  Pasta onde criar a skill (Enter: a pasta atual): '))
    folder = resolve(deps.cwd, typed || '.')
    const file = join(folder, answers.name, 'SKILL.md')
    const draft = prepareSkill(answers)
    showDraft(t, draft, file, answers.manual === true)
    t.out()
    if (draft.blocked) {
      t.err(draft.format.errors.length ? '  Não gravei: o formato tem erros.' : '  Não gravei: a leitura de segurança achou o que está acima. Mude esse texto e rode de novo.')
      return 1
    }
    if (flags.dryRun) {
      t.out('  --dry-run: nada foi gravado.')
      return 0
    }
    if (!flags.yes && !isYes(await t.line('  Criar a skill agora? [s/N] '))) {
      t.out('  Nada foi gravado.')
      return 0
    }
    const saved = saveSkill(folder, answers)
    t.out(`  Skill criada: ${tilde(saved)}`)
    t.out(`  Para o Claude Code usar, a pasta ${answers.name} precisa estar em ~/.claude/skills (todos os projetos) ou em .claude/skills do projeto.`)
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
          ? `  Já existe ${tilde(join(folder, name))}: nada foi trocado. Escolha outro nome ou outra pasta.`
          : e.code === 'no-folder'
            ? `  A pasta ${tilde(folder)} não existe. Nada foi gravado.`
            : '  Não consegui gravar a skill. Nada ficou no lugar.',
      )
      return 1
    }
    throw e
  }
}

/** `skill [create]`: with no action, lists the actions and exits with 0. */
export async function skill(rest: readonly string[], flags: Flags, deps: SkillDeps): Promise<number> {
  const [first, ...more] = rest
  if (first === undefined) {
    deps.output.write(`\n  ${CLI} skill create [pasta]   cria uma skill nova respondendo algumas perguntas\n  Veja a ajuda: ${CLI} help skill\n\n`)
    return 0
  }
  const action = lookUp(SKILL_ACTIONS, first)
  if (!action) throw new UsageError(`Ação desconhecida: skill ${first}. Use: ${CLI} skill create [pasta]`)
  return create(more, flags, deps)
}

export const cmdSkill = (rest: readonly string[], flags: Flags): Promise<number> =>
  skill(rest, flags, { input: process.stdin, output: process.stdout, errors: process.stderr, cwd: process.cwd() })
