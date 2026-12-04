// specialist-agent pro [install] [name...]
import { homedir } from 'node:os'
import { join } from 'node:path'
import { currentOS } from '@specialist-agent/core/hardware'
import { commandExists } from '@specialist-agent/core/node/prereqs'
import { lookUp, type Flags } from '../args.ts'
import { LEGACY_PRO_ACTIONS } from '../legacy-names.ts'
import { SUPPORT_URL, buyUrl, copyPackFiles, listPacks, planPackCopy, proRepo, PRO_DIR, syncProRepo, type CopyFile, type Decision, type ProPack } from '../pro/repo.ts'
import { BRAND, CLI, ask, c, fail, isInteractive, isYes, norm, say, tilde, wrap } from '../ui.ts'

type Env = Record<string, string | undefined>

/** The English subcommand and the hidden Portuguese one. */
export const PRO_ACTIONS: Readonly<Record<string, 'install'>> = { ...LEGACY_PRO_ACTIONS, install: 'install' }

function printProInfo(env: Env) {
  const buy = buyUrl(env)
  say()
  say('  ' + c.bold(`${BRAND} Pro`) + c.dim(' · ainda não disponível'))
  say(wrap(`O ${BRAND} Pro, com pacotes feitos pela casa, ainda não abriu. Tudo o que o ${BRAND} faz hoje continua grátis.`, 2))
  say()
  say('  ' + c.bold('Para apoiar o projeto'))
  say(`    ${SUPPORT_URL}`)
  if (buy) say(`    Pro  ${buy}`)
  say()
  say('  ' + c.bold('Quem já tem acesso ao repositório do Pro'))
  say(`    ${CLI} pro install           ${c.dim('baixa o Pro e instala no projeto aberto')}`)
  say(`    ${CLI} pro install <nome>    ${c.dim('instala um pacote direto')}`)
  say()
}

function explainAccess(env: Env, error?: string) {
  const buy = buyUrl(env)
  fail(`  Não consegui baixar o ${BRAND} Pro.`)
  say(wrap(`O ${BRAND} Pro ainda não abriu, e o repositório dele é privado. Se você já recebeu acesso:`, 2))
  say(wrap('1. Aceite o convite que chegou no e-mail da sua conta do GitHub.', 4))
  say(wrap('2. Entre no GitHub neste computador. O jeito mais fácil é instalar o GitHub CLI e rodar gh auth login e depois gh auth setup-git.', 4))
  say(wrap(`3. Rode de novo: ${CLI} pro install`, 4))
  say(`  Para apoiar o projeto: ${SUPPORT_URL}`)
  if (buy) say(`  Pro: ${buy}`)
  const last = String(error || '').trim().split(/\r?\n/).filter(Boolean).pop()
  if (last) say(c.dim(`  Mensagem do git: ${last}`))
}

async function choosePacks(packs: ProPack[], names: string[]): Promise<ProPack[] | null> {
  if (names.length) {
    const chosen: ProPack[] = []
    for (const n of names) {
      const p = packs.find((x) => norm(x.name) === norm(n))
      if (!p) {
        fail(`  Não achei o pacote "${n}". Pacotes disponíveis: ${packs.map((x) => x.name).join(', ')}`)
        return null
      }
      if (!chosen.includes(p)) chosen.push(p)
    }
    return chosen
  }
  say()
  say('  ' + c.bold('Pacotes do Pro'))
  packs.forEach((p, n) => say(`    ${n + 1}. ${p.name}${p.description ? c.dim(' · ' + p.description) : ''}`))
  if (!isInteractive()) {
    say()
    say(`  Diga qual instalar: ${CLI} pro install <nome>`)
    return null
  }
  const a = norm(await ask('  Quais instalar? Digite os números separados por vírgula, ou todos: '))
  if (!a) return []
  if (a === 'todos' || a === 'all' || a === 't') return packs
  const picked: ProPack[] = []
  for (const part of a.split(/[\s,;]+/).filter(Boolean)) {
    const p = packs[Number(part) - 1]
    if (!p) {
      fail(`  Número inválido: ${part}`)
      return null
    }
    if (!picked.includes(p)) picked.push(p)
  }
  return picked
}

async function askOverwrite(f: CopyFile): Promise<Decision> {
  const a = norm(await ask(`  Já existe ${f.rel} com outro conteúdo. Substituir? [s]im, [n]ão, [t]odos, [p]ular todos: `))
  if (a === 't' || a === 'todos') return 'all'
  if (a === 'p' || a.startsWith('pular')) return 'none'
  return isYes(a) ? 'yes' : 'no'
}

function printCopyPlan(chosen: ProPack[], files: CopyFile[], project: string) {
  const count = (s: CopyFile['state']) => files.filter((f) => f.state === s).length
  const n = (k: CopyFile['state'], one: string, many: string) => `${count(k)} ${count(k) === 1 ? one : many}`
  say()
  say('  ' + c.bold(`Instalar ${chosen.map((p) => p.name).join(', ')} em ${tilde(join(project, '.claude'))}`))
  if (project === homedir()) say(c.yellow(wrap('Você está na sua pasta pessoal: os pacotes vão valer para todos os projetos.', 2)))
  say(`    ${n('new', 'arquivo novo', 'arquivos novos')} · ${n('same', 'igual ao que já existe', 'iguais aos que já existem')} · ${n('conflict', 'já existe com outro conteúdo', 'já existem com outro conteúdo')}`)
  if (count('conflict')) say(c.dim(wrap(isInteractive() ? 'Para cada arquivo que já existe, vou perguntar antes de substituir.' : 'Sem terminal para perguntar: arquivos que já existem não serão substituídos.', 4)))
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
    fail('  Preciso do Git para baixar o Pro.')
    say('  Instale em https://git-scm.com e rode de novo.')
    return 1
  }
  const sync = syncProRepo(repo, PRO_DIR, env)
  if (!sync.ok) {
    if (sync.reason === 'notgit') fail(`  A pasta ${tilde(PRO_DIR)} existe, mas não é um repositório git. Apague essa pasta e rode de novo.`)
    else explainAccess(env, sync.error)
    return 1
  }
  if (sync.stale) say(c.yellow(wrap('Não consegui atualizar o Pro (sem internet ou sem acesso). Vou usar a cópia que já está no seu computador.', 2)))
  const packs = listPacks(PRO_DIR)
  if (!packs.length) {
    fail(`  Não achei pacotes em ${tilde(join(PRO_DIR, 'packs'))}.`)
    return 1
  }
  const chosen = await choosePacks(packs, names)
  if (chosen === null) return 1
  if (!chosen.length) {
    say('  Nada foi instalado.')
    return 0
  }
  const project = process.cwd()
  const files = planPackCopy(chosen, project)
  printCopyPlan(chosen, files, project)
  if (!flags.yes && isInteractive() && !isYes(await ask('  Continuar? [s/N] '))) {
    say('  Cancelado. Nada foi copiado.')
    return 0
  }
  const res = await copyPackFiles(files, isInteractive() ? askOverwrite : async () => 'no')
  say()
  say(c.green(`  ✓ ${res.copied.length === 1 ? '1 arquivo copiado' : res.copied.length + ' arquivos copiados'}.`))
  if (res.same.length) say(c.dim(`    ${res.same.length === 1 ? '1 já estava igual' : res.same.length + ' já estavam iguais'}.`))
  if (res.kept.length) say(c.yellow(wrap(`Mantidos como estavam: ${res.kept.map((f) => f.rel).join(', ')}`, 4)))
  res.failed.forEach((f) => fail(`    Não consegui copiar ${f.rel}: ${f.error}`))
  say(`  Abra o Claude Code nesta pasta para usar: ${c.bold('claude')}`)
  return res.failed.length ? 1 : 0
}

export async function runPro(sub: string | undefined, names: string[], flags: Flags, env: Env = process.env): Promise<number> {
  if (!sub) {
    printProInfo(env)
    return 0
  }
  if (lookUp(PRO_ACTIONS, norm(sub)) !== 'install') {
    fail(`  Não conheço "pro ${sub}". Use ${CLI} pro ou ${CLI} pro install.`)
    return 1
  }
  return proInstall(names, flags, env)
}
