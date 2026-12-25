// specialist-agent pro [install] [name...]
import { homedir } from 'node:os'
import { join } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import { commandExists } from '@specialist-agent/core/node/prereqs'
import { lookUp, type Flags } from '../args.ts'
import { SUPPORT_URL, buyUrl, copyPackFiles, listPacks, planPackCopy, proRepo, PRO_DIR, syncProRepo, type CopyFile, type Decision, type ProPack } from '../pro/repo.ts'
import { BRAND, CLI, ask, c, fail, isInteractive, isYes, norm, say, tilde, wrap } from '../ui.ts'
import { langOf, say as tx } from '../lang.ts'

type Env = Record<string, string | undefined>

/** The subcommands. */
export const PRO_ACTIONS: Readonly<Record<string, 'install'>> = { install: 'install' }

function printProInfo(env: Env) {
  const buy = buyUrl(env)
  say()
  say('  ' + c.bold(`${BRAND} Pro`) + c.dim(tx(' · ainda não disponível', ' · not available yet')))
  say(wrap(tx(`O ${BRAND} Pro, com pacotes feitos pela casa, ainda não abriu. Tudo o que o ${BRAND} faz hoje continua grátis.`, `${BRAND} Pro, with packs made in house, is not open yet. Everything ${BRAND} does today stays free.`), 2))
  say()
  say('  ' + c.bold(tx('Para apoiar o projeto', 'To support the project')))
  say(`    ${SUPPORT_URL}`)
  if (buy) say(`    Pro  ${buy}`)
  say()
  say('  ' + c.bold(tx('Quem já tem acesso ao repositório do Pro', 'If you already have access to the Pro repository')))
  say(tx(`    ${CLI} pro install           ${c.dim('baixa o Pro e instala no projeto aberto')}`, `    ${CLI} pro install           ${c.dim('downloads Pro and installs it in the open project')}`))
  say(tx(`    ${CLI} pro install <nome>    ${c.dim('instala um pacote direto')}`, `    ${CLI} pro install <name>    ${c.dim('installs one pack directly')}`))
  say()
}

function explainAccess(env: Env, error?: string) {
  const buy = buyUrl(env)
  fail(tx(`  Não consegui baixar o ${BRAND} Pro.`, `  Could not download ${BRAND} Pro.`))
  say(wrap(tx(`O ${BRAND} Pro ainda não abriu, e o repositório dele é privado. Se você já recebeu acesso:`, `${BRAND} Pro is not open yet, and its repository is private. If you already got access:`), 2))
  say(wrap(tx('1. Aceite o convite que chegou no e-mail da sua conta do GitHub.', '1. Accept the invitation sent to the email of your GitHub account.'), 4))
  say(wrap(tx('2. Entre no GitHub neste computador. O jeito mais fácil é instalar o GitHub CLI e rodar gh auth login e depois gh auth setup-git.', '2. Sign in to GitHub on this computer. The easiest way is to install the GitHub CLI and run gh auth login and then gh auth setup-git.'), 4))
  say(wrap(tx(`3. Rode de novo: ${CLI} pro install`, `3. Run again: ${CLI} pro install`), 4))
  say(tx(`  Para apoiar o projeto: ${SUPPORT_URL}`, `  To support the project: ${SUPPORT_URL}`))
  if (buy) say(`  Pro: ${buy}`)
  const last = String(error || '').trim().split(/\r?\n/).filter(Boolean).pop()
  if (last) say(c.dim(tx(`  Mensagem do git: ${last}`, `  Message from git: ${last}`)))
}

async function choosePacks(packs: ProPack[], names: string[]): Promise<ProPack[] | null> {
  if (names.length) {
    const chosen: ProPack[] = []
    for (const n of names) {
      const p = packs.find((x) => norm(x.name) === norm(n))
      if (!p) {
        fail(tx(`  Não achei o pacote "${n}". Pacotes disponíveis: ${packs.map((x) => x.name).join(', ')}`, `  Could not find the pack "${n}". Available packs: ${packs.map((x) => x.name).join(', ')}`))
        return null
      }
      if (!chosen.includes(p)) chosen.push(p)
    }
    return chosen
  }
  say()
  say('  ' + c.bold(tx('Pacotes do Pro', 'Pro packs')))
  packs.forEach((p, n) => say(`    ${n + 1}. ${p.name}${p.description ? c.dim(' · ' + p.description) : ''}`))
  if (!isInteractive()) {
    say()
    say(tx(`  Diga qual instalar: ${CLI} pro install <nome>`, `  Say which one to install: ${CLI} pro install <name>`))
    return null
  }
  const a = norm(await ask(tx('  Quais instalar? Digite os números separados por vírgula, ou todos: ', '  Which ones? Type the numbers separated by commas, or all: ')))
  if (!a) return []
  if (a === 'todos' || a === 'all' || a === 't') return packs
  const picked: ProPack[] = []
  for (const part of a.split(/[\s,;]+/).filter(Boolean)) {
    const p = packs[Number(part) - 1]
    if (!p) {
      fail(tx(`  Número inválido: ${part}`, `  Invalid number: ${part}`))
      return null
    }
    if (!picked.includes(p)) picked.push(p)
  }
  return picked
}

async function askOverwrite(f: CopyFile): Promise<Decision> {
  const a = norm(await ask(tx(`  Já existe ${f.rel} com outro conteúdo. Substituir? [s]im, [n]ão, [t]odos, [p]ular todos: `, `  ${f.rel} already exists with other content. Replace it? [y]es, [n]o, [a]ll, [s]kip all: `)))
  return overwriteAnswer(a)
}

/** What the answer (already lowercase, without accents) means. Anything unknown replaces nothing. */
export function overwriteAnswer(a: string): Decision {
  // In English "s" is the first letter of "skip", not a yes.
  if (langOf() === 'en') {
    if (a === 's' || a.startsWith('skip')) return 'none'
    if (a === 'a') return 'all'
  }
  if (a === 't' || a === 'todos' || a === 'all') return 'all'
  if (a === 'p' || a.startsWith('pular')) return 'none'
  return isYes(a) ? 'yes' : 'no'
}

function printCopyPlan(chosen: ProPack[], files: CopyFile[], project: string) {
  const count = (s: CopyFile['state']) => files.filter((f) => f.state === s).length
  const n = (k: CopyFile['state'], one: string, many: string) => `${count(k)} ${count(k) === 1 ? one : many}`
  say()
  say('  ' + c.bold(tx(`Instalar ${chosen.map((p) => p.name).join(', ')} em ${tilde(join(project, '.claude'))}`, `Install ${chosen.map((p) => p.name).join(', ')} in ${tilde(join(project, '.claude'))}`)))
  if (project === homedir()) say(c.yellow(wrap(tx('Você está na sua pasta pessoal: os pacotes vão valer para todos os projetos.', 'You are in your home folder: the packs will apply to every project.'), 2)))
  say(`    ${n('new', tx('arquivo novo', 'new file'), tx('arquivos novos', 'new files'))} · ${n('same', tx('igual ao que já existe', 'same as the existing one'), tx('iguais aos que já existem', 'same as the existing ones'))} · ${n('conflict', tx('já existe com outro conteúdo', 'already exists with other content'), tx('já existem com outro conteúdo', 'already exist with other content'))}`)
  if (count('conflict')) say(c.dim(wrap(isInteractive() ? tx('Para cada arquivo que já existe, vou perguntar antes de substituir.', 'For each file that already exists, you will be asked before it is replaced.') : tx('Sem terminal para perguntar: arquivos que já existem não serão substituídos.', 'No terminal to ask in: files that already exist will not be replaced.'), 4)))
}

async function proInstall(names: string[], flags: Flags, env: Env): Promise<number> {
  let repo: string
  try {
    repo = proRepo(env)
  } catch (err) {
    fail('  ' + (err instanceof Error ? err.message : String(err)))
    return 1
  }
  if (!commandExists('git', currentOS(process.platform))) {
    fail(tx('  Preciso do Git para baixar o Pro.', '  Git is needed to download Pro.'))
    say(tx('  Instale em https://git-scm.com e rode de novo.', '  Install it from https://git-scm.com and run again.'))
    return 1
  }
  const sync = syncProRepo(repo, PRO_DIR, env)
  if (!sync.ok) {
    if (sync.reason === 'notgit') fail(tx(`  A pasta ${tilde(PRO_DIR)} existe, mas não é um repositório git. Apague essa pasta e rode de novo.`, `  The folder ${tilde(PRO_DIR)} exists but is not a git repository. Delete that folder and run again.`))
    else explainAccess(env, sync.error)
    return 1
  }
  if (sync.stale) say(c.yellow(wrap(tx('Não consegui atualizar o Pro (sem internet ou sem acesso). Vou usar a cópia que já está no seu computador.', 'Could not update Pro (no internet or no access). Using the copy already on your computer.'), 2)))
  const packs = listPacks(PRO_DIR)
  if (!packs.length) {
    fail(tx(`  Não achei pacotes em ${tilde(join(PRO_DIR, 'packs'))}.`, `  No packs found in ${tilde(join(PRO_DIR, 'packs'))}.`))
    return 1
  }
  const chosen = await choosePacks(packs, names)
  if (chosen === null) return 1
  if (!chosen.length) {
    say(tx('  Nada foi instalado.', '  Nothing was installed.'))
    return 0
  }
  const project = process.cwd()
  const files = planPackCopy(chosen, project)
  printCopyPlan(chosen, files, project)
  if (!flags.yes && isInteractive() && !isYes(await ask(tx('  Continuar? [s/N] ', '  Continue? [y/N] ')))) {
    say(tx('  Cancelado. Nada foi copiado.', '  Canceled. Nothing was copied.'))
    return 0
  }
  const res = await copyPackFiles(files, isInteractive() ? askOverwrite : async () => 'no')
  say()
  say(c.green(`  ✓ ${res.copied.length === 1 ? tx('1 arquivo copiado', '1 file copied') : res.copied.length + tx(' arquivos copiados', ' files copied')}.`))
  if (res.same.length) say(c.dim(`    ${res.same.length === 1 ? tx('1 já estava igual', '1 was already the same') : res.same.length + tx(' já estavam iguais', ' were already the same')}.`))
  if (res.kept.length) say(c.yellow(wrap(tx(`Mantidos como estavam: ${res.kept.map((f) => f.rel).join(', ')}`, `Kept as they were: ${res.kept.map((f) => f.rel).join(', ')}`), 4)))
  res.failed.forEach((f) => fail(tx(`    Não consegui copiar ${f.rel}: ${f.error}`, `    Could not copy ${f.rel}: ${f.error}`)))
  say(tx(`  Abra o Claude Code nesta pasta para usar: ${c.bold('claude')}`, `  Open Claude Code in this folder to use them: ${c.bold('claude')}`))
  return res.failed.length ? 1 : 0
}

export async function runPro(sub: string | undefined, names: string[], flags: Flags, env: Env = process.env): Promise<number> {
  if (!sub) {
    printProInfo(env)
    return 0
  }
  if (lookUp(PRO_ACTIONS, norm(sub)) !== 'install') {
    fail(tx(`  Não conheço "pro ${sub}". Use ${CLI} pro ou ${CLI} pro install.`, `  Unknown "pro ${sub}". Use ${CLI} pro or ${CLI} pro install.`))
    return 1
  }
  return proInstall(names, flags, env)
}
