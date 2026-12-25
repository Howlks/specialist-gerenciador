// specialist-agent backup: the library and the profiles in a Git repository of the person's own. The rules are in the
// core (`@specialist-agent/core/node/git-backup`); here are the plan, the question and the messages.
import { GitBackupError, applyPull, applyPush, gitBackupHistory, planPull, planPush, type GitLeftOut, type GitRunner, type PullPlan, type PushPlan } from '@specialist-agent/core/node/git-backup'
import { indexCatalog } from '@specialist-agent/core/catalog'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { hasPrivateFolder } from '@specialist-agent/core/node/private-catalog'
import type { PolicySource } from '@specialist-agent/core/policy'
import type { Catalog } from '@specialist-agent/core/types'
import type { ImportStatus } from 'specialist-context'
import { UsageError, flagName, type Flags } from '../args.ts'
import { USER_DIR, loadCliCatalog } from '../context.ts'
import { openController } from '../context-controller.ts'
import { say } from '../lang.ts'
import { cliPolicy, refusalLine } from '../policy.ts'
import { CLI, ask, c, fail, isInteractive, isYes, say as print, tilde, wrap } from '../ui.ts'

const nothing = () => say('Nada mudou.', 'Nothing changed.')

const LEFT_OUT: Record<GitLeftOut['reason'], () => string> = {
  private: () => say('é de um catálogo privado ou não está no catálogo público', 'is from a private catalog or is not in the public one'),
  inPlace: () => say('fica no arquivo da IA, não na biblioteca', "stays in the AI's file, not in the library"),
  outsideHome: () => say('aponta para fora da pasta do usuário', 'points outside the home folder'),
  missing: () => say('a cópia sumiu da biblioteca', 'its copy is gone from the library'),
  secretFile: () => say('tem um arquivo de senha (.env, chave)', 'has a secret file (.env, key)'),
  secretText: () => say('tem uma chave ou senha escrita', 'has a key or password written in it'),
  link: () => say('tem um atalho para outra pasta', 'has a link to another folder'),
  unreadable: () => say('não deu para ler', 'could not be read'),
}

const STATUS: Record<ImportStatus, () => string> = {
  imported: () => c.green(say('entra', 'comes in')),
  exists: () => c.dim(say('já tem aqui', 'already here')),
  aiMissing: () => c.dim(say('esta IA não está no computador', 'this AI is not on this computer')),
  refused: () => c.yellow(say('recusado', 'refused')),
  failed: () => c.red(say('falhou', 'failed')),
}

function problem(e: GitBackupError): string[] {
  const more = e.message
  switch (e.code) {
    case 'noGit':
      return [say('Não achei o git neste computador. Instale em https://git-scm.com e tente de novo.', 'git was not found on this computer. Install it from https://git-scm.com and try again.')]
    case 'noIdentity':
      return [say(`Falta ${more} no git. Configure com: git config --global ${more} "..."`, `git has no ${more}. Set it with: git config --global ${more} "..."`)]
    case 'noUrl':
      return [say(`Diga o endereço do seu repositório na primeira vez: ${CLI} backup push <url>`, `Give the address of your repository the first time: ${CLI} backup push <url>`)]
    case 'url':
      return [say(`Endereço não aceito: ${more}`, `Address not accepted: ${more}`), say('Use https:// sem usuário nem senha, ssh://, git@host:caminho ou uma pasta com o caminho completo.', 'Use https:// without user or password, ssh://, git@host:path or a folder with its full path.')]
    case 'otherUrl':
      return [say(`A cópia deste computador já usa outro repositório: ${more}`, `This computer's backup already uses another repository: ${more}`)]
    case 'config':
      return [say(`Não deu para ler ${tilde(more)}. Corrija ou apague esse arquivo.`, `Could not read ${tilde(more)}. Fix or delete that file.`)]
    case 'public':
      return [say(`Este repositório é público: qualquer pessoa pode ler. Deixe-o privado e tente de novo. (${more})`, `This repository is public: anyone can read it. Make it private and try again. (${more})`)]
    case 'notOurs':
      return [say(`Este repositório já guarda outra coisa. Use um repositório vazio, só para a cópia. (${more})`, `This repository already holds something else. Use an empty one, only for the backup. (${more})`)]
    case 'behind':
      return [say(`O repositório tem algo que este computador ainda não trouxe. Rode antes: ${CLI} backup pull`, `The repository has something this computer has not brought yet. Run first: ${CLI} backup pull`)]
    case 'empty':
      return [say('O repositório está vazio: nada para trazer.', 'The repository is empty: nothing to bring.')]
    case 'library':
      return [say(`Não deu para ler a biblioteca deste computador (${more}).`, `Could not read this computer's library (${more}).`)]
    case 'invalid':
      return [say(`A cópia do repositório está estragada (${more}).`, `The copy in the repository is damaged (${more}).`)]
    case 'too-big':
      return [say('A cópia passa de 20 MB. Tire da biblioteca o que não precisa.', 'The backup is over 20 MB. Take what you do not need out of the library.')]
    case 'files':
      return [say(`Não deu para ler ou gravar um arquivo (${more}).`, `Could not read or write a file (${more}).`)]
    case 'partial':
      return [say(`Parou no meio: parte dos itens já entrou na biblioteca (${more}). Rode de novo.`, `It stopped halfway: some items are already in the library (${more}). Run it again.`)]
    case 'private':
      return [say(`O catálogo privado deste computador está com problema, então não dá para saber o que é privado. Corrija com ${CLI} private update ou tire com ${CLI} private remove.`, `The private catalog of this computer has a problem, so what is private is not known. Fix it with ${CLI} private update or take it out with ${CLI} private remove.`)]
    case 'git':
      return [say('O git recusou:', 'git refused:'), ...more.split(/\r?\n/)]
  }
}

const size = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

function showPush(p: PushPlan): void {
  print()
  print(`  ${c.bold(say('Cópia para', 'Backup to'))} ${p.remote} ${c.dim(`(${p.branch})`)}`)
  if (p.privacy === 'unknown') print(c.yellow(wrap(say('Não deu para conferir se o repositório é privado. Confira antes de enviar.', 'Could not check whether the repository is private. Check it before sending.'), 2)))
  const list = (title: string, items: PushPlan['added'], paint: (s: string) => string) => {
    if (!items.length) return
    print()
    print(`  ${paint(title)} (${items.length})`)
    for (const i of items) print(`    ${i.id}`)
  }
  list(say('Entra', 'Goes in'), p.added, c.green)
  list(say('Sai (o histórico do repositório guarda)', 'Goes out (the repository history keeps it)'), p.removed, c.yellow)
  list(say('Muda', 'Changes'), p.changed, c.cyan)
  if (p.leftOut.length) {
    print()
    print(`  ${c.yellow(say('Fica de fora', 'Left out'))} (${p.leftOut.length})`)
    for (const l of p.leftOut) print(`    ${l.id}: ${LEFT_OUT[l.reason]()}`)
  }
  if (p.profilesPrivate) {
    print()
    print(`  ${say(`profiles.json vai sem ${p.profilesPrivate} ${p.profilesPrivate === 1 ? 'referência' : 'referências'} a itens privados`, `profiles.json goes without ${p.profilesPrivate} ${p.profilesPrivate === 1 ? 'reference' : 'references'} to private items`)}`)
  }
  if (p.stripped.length) {
    print()
    print(`  ${say('Vai sem o valor destes campos', 'Goes without the value of these fields')}`)
    for (const s of p.stripped) print(`    ${s.id}: ${s.fields.join(', ')}`)
  }
  print()
  print(`  ${say('Arquivos', 'Files')} (${p.files.length}, ${size(p.files.reduce((n, f) => n + f.size, 0))})`)
  for (const f of p.files) print(c.dim(`    ${size(f.size).padStart(9)}  ${f.path}`))
  print()
}

function showPull(p: PullPlan, catalog: Catalog): void {
  print()
  print(`  ${c.bold(say('Trazer de', 'Bring from'))} ${p.remote} ${c.dim(`(${p.branch})`)}`)
  if (!p.result.items.length && !p.refused.length) print(c.dim(`    ${say('Nenhum item.', 'No items.')}`))
  for (const i of p.result.items) print(`    ${i.id}: ${STATUS[i.status]()}${i.error ? ` (${i.error})` : ''}`)
  if (p.result.profiles === 'written') print(`    profiles.json: ${STATUS.imported()}`)
  if (p.result.profiles === 'kept') print(`    profiles.json: ${say('fica o deste computador', "this computer's stays")}`)
  if (p.result.profiles === 'invalid') print(`    profiles.json: ${STATUS.refused()}`)
  if (p.refused.length) {
    const { byId } = indexCatalog(catalog)
    print()
    print(`  ${c.yellow(say('Ficam de fora, recusados pela política', 'Left out, refused by the policy'))} (${p.refused.length})`)
    for (const r of p.refused) print(wrap(`- ${r.id}: ${refusalLine(r.policy, byId)}`, 4))
  }
  if (p.connectors.length) {
    print()
    print(`  ${say('Conectores que entram: confira o que eles rodam', 'Connectors coming in: check what they run')}`)
    for (const x of p.connectors) {
      print(`    ${x.id}: ${c.bold(x.runs)}`)
      if (x.fill.length) print(c.yellow(`      ${say('preencha antes de devolver à IA', 'fill in before returning it to the AI')}: ${x.fill.join(', ')}`))
    }
  }
  if (p.changes) {
    print()
    print(c.dim(wrap(say('Tudo entra na biblioteca, fora do contexto; nada daqui é trocado. O roteador e o conector do Specialist Agent são criados nas IAs que receberem itens.', "Everything goes into the library, out of the context; nothing here is replaced. The Specialist Agent router and connector are created in the AIs that get items."), 2)))
  }
  print()
}

export interface BackupDeps {
  git?: GitRunner
  /** The public catalog with the private one joined. */
  catalog: () => Catalog
  /** The private catalog is there and cannot be used. */
  privateUnread: () => boolean
  /** The policies that apply here; throws `PolicyError` for a file with a problem. */
  policies: () => PolicySource[]
  /** Asks for the confirmation; null when there is no terminal to ask in. */
  confirm: ((question: string) => Promise<boolean>) | null
}

/** Whether to go ahead; when not, the exit code. */
async function goAhead(flags: Flags, { confirm }: BackupDeps, question: string): Promise<true | number> {
  if (flags.dryRun) {
    print(`  ${say('Simulação.', 'Dry run.')} ${nothing()}`)
    return 0
  }
  if (flags.yes) return true
  if (!confirm) {
    fail(`  ${say(`Sem um terminal para perguntar, use ${flagName('yes')}.`, `With no terminal to ask in, use ${flagName('yes')}.`)} ${nothing()}`)
    return 1
  }
  if (await confirm(`  ${question} ${say('[s/N]', '[y/N]')} `)) return true
  print(`  ${say('Cancelado.', 'Canceled.')} ${nothing()}`)
  return 0
}

async function push(ctl: ContextController, url: string | undefined, flags: Flags, deps: BackupDeps): Promise<number> {
  if (deps.privateUnread()) throw new GitBackupError('private')
  const plan = planPush(ctl, { catalog: deps.catalog(), ...(url ? { url } : {}), ...(deps.git ? { git: deps.git } : {}) })
  if (plan.same) {
    for (const l of plan.leftOut) print(c.yellow(`  ${say('Fica de fora', 'Left out')}: ${l.id}: ${LEFT_OUT[l.reason]()}`))
    print(`  ${say('A cópia já está em dia: nada mudou desde o último envio.', 'The backup is up to date: nothing changed since the last send.')}`)
    return 0
  }
  showPush(plan)
  const go = await goAhead(flags, deps, say('Enviar agora?', 'Send it now?'))
  if (go !== true) return go
  const { commit } = applyPush(ctl, plan)
  print(c.green(`  ✓ ${say(`Enviado: ${plan.items} ${plan.items === 1 ? 'item' : 'itens'} e ${plan.profiles} ${plan.profiles === 1 ? 'perfil' : 'perfis'}`, `Sent: ${plan.items} ${plan.items === 1 ? 'item' : 'items'} and ${plan.profiles} ${plan.profiles === 1 ? 'profile' : 'profiles'}`)} (${commit.slice(0, 7)}).`))
  return 0
}

async function pull(ctl: ContextController, url: string | undefined, flags: Flags, deps: BackupDeps): Promise<number> {
  const policies = deps.policies()
  const catalog = deps.catalog()
  const plan = planPull(ctl, { catalog, policies, ...(url ? { url } : {}), ...(deps.git ? { git: deps.git } : {}) })
  showPull(plan, catalog)
  const refused = plan.refused.length > 0 || plan.result.items.some((i) => i.status === 'refused') || plan.result.profiles === 'invalid'
  if (!plan.changes) {
    // Only the note of which commit was seen: the next send compares with it.
    if (!flags.dryRun) applyPull(ctl, plan)
    print(`  ${say('Nada novo para trazer.', 'Nothing new to bring.')}`)
    return refused ? 1 : 0
  }
  const go = await goAhead(flags, deps, say('Trazer agora?', 'Bring it now?'))
  if (go !== true) return go
  const r = applyPull(ctl, plan)
  const came = r.items.filter((i) => i.status === 'imported')
  for (const i of r.items) if (i.status === 'failed') fail(`  ${i.id}: ${i.error ?? ''}`)
  if (r.profilesError) fail(`  ${r.profilesError}`)
  if (r.routerError) fail(`  ${r.routerError}`)
  print(c.green(`  ✓ ${say(`Entraram na biblioteca: ${came.length}`, `In the library now: ${came.length}`)}${r.profiles === 'written' ? say(', mais os perfis', ', plus the profiles') : ''}.`))
  for (const x of r.router) print(c.dim(`    ${say('roteador', 'router')}: ${tilde(x)}`))
  if (came.length) print(c.dim(`  ${say('Para pôr um deles no contexto', 'To put one of them in the context')}: ${CLI} library return <id>`))
  return refused || r.routerError || r.profilesError || r.items.some((i) => i.status === 'failed') ? 1 : 0
}

function history(ctl: ContextController, flags: Flags, { git }: BackupDeps): number {
  const commits = gitBackupHistory(ctl, { ...(flags.all ? { limit: Infinity } : {}), ...(git ? { git } : {}) })
  if (!commits?.length) {
    print(`  ${say(`Ainda não há cópia. Comece com: ${CLI} backup push <url>`, `There is no backup yet. Start with: ${CLI} backup push <url>`)}`)
    return 0
  }
  for (const x of commits) {
    print()
    print(`  ${x.at.slice(0, 16).replace('T', ' ')}  ${c.dim(x.hash)}  ${x.subject}`)
    for (const l of x.lines) print(c.dim(`    ${l}`))
  }
  print()
  return 0
}

const ACTIONS = ['push', 'pull', 'history'] as const

export async function backup(ctl: () => ContextController, rest: string[], flags: Flags, deps: BackupDeps): Promise<number> {
  const [first, url, ...more] = rest
  const action = ACTIONS.find((a) => a === first?.toLowerCase())
  if (!action) throw new UsageError(first ? say(`Ação desconhecida: ${first}. Use push, pull ou history.`, `Unknown action: ${first}. Use push, pull or history.`) : say(`Diga a ação: ${CLI} backup push, pull ou history.`, `Give the action: ${CLI} backup push, pull or history.`))
  const extra = action === 'history' ? url : more[0]
  if (extra !== undefined) throw new UsageError(say(`O comando backup ${action} não recebe "${extra}".`, `The command backup ${action} does not take "${extra}".`))
  const wrong = (action === 'history' ? (['yes', 'dryRun'] as const) : (['all'] as const)).find((f) => flags[f] !== undefined)
  if (wrong) throw new UsageError(say(`A opção ${flagName(wrong)} não serve para backup ${action}.`, `The option ${flagName(wrong)} does not work with backup ${action}.`))
  try {
    if (action === 'history') return history(ctl(), flags, deps)
    return await (action === 'push' ? push : pull)(ctl(), url, flags, deps)
  } catch (e) {
    if (!(e instanceof GitBackupError)) throw e
    for (const line of problem(e)) fail(`  ${line}`)
    return 1
  }
}

export function cmdBackup(rest: string[], flags: Flags): Promise<number> {
  const found = loadCliCatalog()
  return backup(() => openController(found.catalog), rest, flags, {
    catalog: () => found.catalog,
    privateUnread: () => hasPrivateFolder(USER_DIR) && (!found.privateCatalog || found.privateCatalog.problems.length > 0),
    policies: cliPolicy,
    confirm: isInteractive() ? async (q) => isYes(await ask(q)) : null,
  })
}