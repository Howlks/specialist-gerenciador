// specialist-agent backup: the library and the profiles in a Git repository of the person's own. The rules are in the
// core (`@specialist-agent/core/node/git-backup`); here are the plan, the question and the messages.
import { GitBackupError, applyPull, applyPush, gitBackupHistory, planPull, planPush, type GitKept, type GitLeftOut, type GitRunner, type PullPlan, type PushPlan } from '@specialist-agent/core/node/git-backup'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { blockedNote } from '@specialist-agent/core/filters'
import { planWarnings } from '@specialist-agent/core/plan'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { privateUnread } from '@specialist-agent/core/node/private-catalog'
import { showHidden } from '@specialist-agent/core/private-catalog'
import type { PolicySource } from '@specialist-agent/core/policy'
import type { Catalog } from '@specialist-agent/core/types'
import type { RestoreStatus } from '@specialist-agent/core/node/drive-backup'
import { UsageError, flagName, type Flags } from '../args.ts'
import { USER_DIR, loadCliCatalog } from '../context.ts'
import { openController } from '../context-controller.ts'
import { langOf, say as tx } from '../lang.ts'
import { cliPolicy, refusalLine } from '../policy.ts'
import { CLI, ask, c, fail, isInteractive, isYes, say, tilde, wrap } from '../ui.ts'

/** Text of the repository, which a stranger may have written: a terminal code in it shows as text. */
const shown = (text: string) => showHidden(text, { exact: true })

const nothing = () => tx('Nada mudou.', 'Nothing changed.')

const LEFT_OUT: Record<GitLeftOut['reason'], () => string> = {
  private: () => tx('é de um catálogo privado', 'is from a private catalog'),
  unknown: () => tx('não está no catálogo deste computador, então pode ser privado', "is not in this computer's catalog, so it may be private"),
  inPlace: () => tx('fica no arquivo da IA, não na biblioteca', "stays in the AI's file, not in the library"),
  outsideHome: () => tx('aponta para fora da pasta do usuário', 'points outside the home folder'),
  missing: () => tx('a cópia sumiu da biblioteca', 'its copy is gone from the library'),
  secretFile: () => tx('tem um arquivo de senha (.env, chave)', 'has a secret file (.env, key)'),
  secretText: () => tx('tem uma chave ou senha escrita', 'has a key or password written in it'),
  link: () => tx('tem um atalho para outra pasta', 'has a link to another folder'),
  unreadable: () => tx('não deu para ler', 'could not be read'),
}

const KEPT: Record<GitKept['reason'], (k: GitKept) => string> = {
  leftOut: (k) => {
    const why = k.why ? LEFT_OUT[k.why]() : ''
    return tx(`mantida a cópia enviada antes, porque a daqui não vai: ${why}`, `kept: the copy sent before, because the one here does not go: ${why}`)
  },
  inAi: () => tx('mantido: voltou para a IA e continua nela', 'kept: it went back to the AI and is still there'),
  policy: () => tx('mantido: a política do seu time não permite este item aqui', "kept: your team's policy does not allow it here"),
  blocked: () => tx('mantido: a curadoria do Specialist Agent bloqueou este item', 'kept: Specialist Agent curation blocked it'),
  notHere: () => tx('mantido: não entrou na biblioteca deste computador', "kept: it did not come into this computer's library"),
}

function showKept(kept: readonly GitKept[]): void {
  if (!kept.length) return
  say()
  say(`  ${tx('Continua no repositório', 'Stays in the repository')} (${kept.length})`)
  for (const k of kept) say(`    ${shown(k.id)}: ${KEPT[k.reason](k)}`)
}

const STATUS: Record<RestoreStatus, () => string> = {
  imported: () => c.green(tx('entra', 'comes in')),
  exists: () => c.dim(tx('já tem aqui', 'already here')),
  different: () => c.yellow(tx('já há outra versão aqui: a da cópia fica de fora', 'another version is already here: the one in the copy stays out')),
  aiMissing: () => c.dim(tx('esta IA não está no computador', 'this AI is not on this computer')),
  refused: () => c.yellow(tx('recusado', 'refused')),
  failed: () => c.red(tx('falhou', 'failed')),
}

function problem(e: GitBackupError): string[] {
  const more = e.message
  switch (e.code) {
    case 'noGit':
      return [tx('Não achei o git neste computador. Instale em https://git-scm.com e tente de novo.', 'git was not found on this computer. Install it from https://git-scm.com and try again.')]
    case 'noIdentity':
      return [tx(`Falta ${more} no git. Configure com: git config --global ${more} "..."`, `git has no ${more}. Set it with: git config --global ${more} "..."`)]
    case 'noUrl':
      return [tx(`Diga o endereço do seu repositório na primeira vez: ${CLI} backup push <url>`, `Give the address of your repository the first time: ${CLI} backup push <url>`)]
    case 'url':
      return [tx(`Endereço não aceito: ${more}`, `Address not accepted: ${more}`), tx('Use https:// sem usuário nem senha, ssh://, git@host:caminho ou uma pasta com o caminho completo.', 'Use https:// without user or password, ssh://, git@host:path or a folder with its full path.')]
    case 'otherUrl':
      return [tx(`A cópia deste computador já usa outro repositório: ${more}`, `This computer's backup already uses another repository: ${more}`)]
    case 'config':
      return [tx(`Não deu para ler ${tilde(more)}. Corrija ou apague esse arquivo.`, `Could not read ${tilde(more)}. Fix or delete that file.`)]
    case 'public':
      return [tx(`Este repositório é público: qualquer pessoa pode ler. Deixe-o privado e tente de novo. (${more})`, `This repository is public: anyone can read it. Make it private and try again. (${more})`)]
    case 'notOurs':
      return [tx(`Este repositório já guarda outra coisa. Use um repositório vazio, só para a cópia. (${more})`, `This repository already holds something else. Use an empty one, only for the backup. (${more})`)]
    case 'behind':
      return [tx(`O repositório tem algo que este computador ainda não trouxe. Rode antes: ${CLI} backup pull`, `The repository has something this computer has not brought yet. Run first: ${CLI} backup pull`)]
    case 'empty':
      return [tx('O repositório está vazio: nada para trazer.', 'The repository is empty: nothing to bring.')]
    case 'library':
      return [tx(`Não deu para ler a biblioteca deste computador (${more}).`, `Could not read this computer's library (${more}).`)]
    case 'invalid':
      return [tx(`A cópia do repositório está estragada (${more}).`, `The copy in the repository is damaged (${more}).`)]
    case 'too-big':
      return [tx('A cópia passa de 20 MB. Tire da biblioteca o que não precisa.', 'The backup is over 20 MB. Take what you do not need out of the library.')]
    case 'too-many':
      return [tx('A cópia tem mais de 3.000 itens, e nada mudou. Tire o que não precisa da biblioteca do computador que envia.', 'The backup has more than 3,000 items, and nothing changed. Take what you do not need out of the library of the computer that sends it.')]
    case 'files':
      return [tx(`Não deu para ler ou gravar um arquivo (${more}).`, `Could not read or write a file (${more}).`)]
    case 'partial':
      return [tx(`Parou no meio: parte dos itens já entrou na biblioteca (${more}). Rode de novo.`, `It stopped halfway: some items are already in the library (${more}). Run it again.`)]
    case 'private':
      return [tx(`O catálogo privado deste computador está com problema, então não dá para saber o que é privado. Corrija com ${CLI} private update ou tire com ${CLI} private remove.`, `The private catalog of this computer has a problem, so what is private is not known. Fix it with ${CLI} private update or take it out with ${CLI} private remove.`)]
    case 'git':
      return [tx('O git recusou:', 'git refused:'), ...more.split(/\r?\n/)]
  }
}

const size = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

function showPush(p: PushPlan): void {
  say()
  say(`  ${c.bold(tx('Cópia para', 'Backup to'))} ${p.remote} ${c.dim(`(${shown(p.branch)})`)}`)
  if (p.privacy === 'unknown') say(c.yellow(wrap(tx('Não deu para conferir se o repositório é privado. Confira antes de enviar.', 'Could not check whether the repository is private. Check it before sending.'), 2)))
  const list = (title: string, items: PushPlan['added'], paint: (s: string) => string, note = '') => {
    if (!items.length) return
    say()
    say(`  ${paint(title)} (${items.length})`)
    for (const i of items) say(`    ${shown(i.id)}${note}`)
  }
  list(tx('Entra', 'Goes in'), p.added, c.green)
  list(tx('Sai (o histórico do repositório guarda)', 'Goes out (the repository history keeps it)'), p.removed, c.yellow)
  list(tx('Muda', 'Changes'), p.changed, c.cyan, tx(': a versão deste computador substitui a do repositório, mesmo se outro computador a enviou', ": this computer's version replaces the one in the repository, even if another computer sent it"))
  if (p.leftOut.length) {
    say()
    say(`  ${c.yellow(tx('Fica de fora', 'Left out'))} (${p.leftOut.length})`)
    for (const l of p.leftOut) say(`    ${l.id}: ${LEFT_OUT[l.reason]()}`)
  }
  showKept(p.kept)
  if (p.profilesPrivate) {
    say()
    say(`  ${tx(`profiles.json vai sem ${p.profilesPrivate} ${p.profilesPrivate === 1 ? 'referência' : 'referências'} a itens privados`, `profiles.json goes without ${p.profilesPrivate} ${p.profilesPrivate === 1 ? 'reference' : 'references'} to private items`)}`)
  }
  if (p.stripped.length) {
    say()
    say(`  ${tx('Vai sem o valor destes campos', 'Goes without the value of these fields')}`)
    for (const s of p.stripped) say(`    ${s.id}: ${s.fields.join(', ')}`)
  }
  say()
  say(`  ${tx('Arquivos', 'Files')} (${p.files.length}, ${size(p.files.reduce((n, f) => n + f.size, 0))})`)
  for (const f of p.files) say(c.dim(`    ${size(f.size).padStart(9)}  ${f.path}`))
  say()
}

function showPull(p: PullPlan, catalog: Catalog): void {
  say()
  say(`  ${c.bold(tx('Trazer de', 'Bring from'))} ${p.remote} ${c.dim(`(${shown(p.branch)})`)}`)
  if (!p.result.items.length && !p.refused.length) say(c.dim(`    ${tx('Nenhum item.', 'No items.')}`))
  for (const i of p.result.items) say(`    ${shown(i.id) || '?'}: ${STATUS[i.status]()}${i.error ? ` (${shown(i.error)})` : ''}`)
  if (p.result.items.some((i) => i.status === 'different')) say(c.dim(wrap(tx(`Para trazer também a outra versão, como mais um item: ${CLI} backup pull ${flagName('different')}`, `To bring the other version too, as one more item: ${CLI} backup pull ${flagName('different')}`), 4)))
  if (p.result.profiles === 'written') say(`    profiles.json: ${STATUS.imported()}`)
  if (p.result.profiles === 'kept') say(`    profiles.json: ${tx('fica o deste computador', "this computer's stays")}`)
  if (p.result.profiles === 'invalid') say(`    profiles.json: ${STATUS.refused()}`)
  const index = indexCatalog(catalog)
  const byPolicy = p.refused.flatMap((r) => ('policy' in r ? [r] : []))
  if (byPolicy.length) {
    say()
    say(`  ${c.yellow(tx('Ficam de fora, recusados pela política', 'Left out, refused by the policy'))} (${byPolicy.length})`)
    for (const r of byPolicy) say(wrap(shown(`- ${r.id}: ${refusalLine(r.policy, index.byId)}`), 4))
  }
  const blocked = p.refused.flatMap((r) => ('blocked' in r ? [r] : []))
  if (blocked.length) {
    say()
    say(`  ${c.yellow(tx('Ficam de fora, bloqueados pela curadoria', 'Left out, blocked by curation'))} (${blocked.length})`)
    for (const r of blocked) say(wrap(`- ${[shown(r.id), blockedNote(r.blocked, langOf())].filter(Boolean).join(': ')}`, 4))
  }
  if (p.risk.length) {
    say()
    // The risk warning is always the first of a plan (core/install-plan.md R22): the same words as in `install`.
    say(c.yellow(wrap(planWarnings(p.risk.map((m) => ({ m, status: 'install' })), catalog, index, { pc: null, torch: 'cpu', lang: langOf() })[0]!, 2)))
  }
  if (p.connectors.length) {
    say()
    say(`  ${tx('Conectores que entram: confira o que eles rodam', 'Connectors coming in: check what they run')}`)
    for (const x of p.connectors) {
      say(`    ${shown(x.id) || '?'}${x.name === undefined ? '' : ` (${tx('nome na IA', 'name in the AI')}: ${x.name})`}: ${c.bold(x.runs)}`)
      if (x.fill.length) say(c.yellow(`      ${tx('preencha antes de devolver à IA', 'fill in before returning it to the AI')}: ${x.fill.join(', ')}`))
    }
  }
  if (p.changes) {
    say()
    say(c.dim(wrap(tx('Tudo entra na biblioteca, fora do contexto; nada daqui é trocado. O roteador e o conector do Specialist Agent são criados nas IAs que receberem itens.', "Everything goes into the library, out of the context; nothing here is replaced. The Specialist Agent router and connector are created in the AIs that get items."), 2)))
  }
  say()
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
    say(`  ${tx('Simulação.', 'Dry run.')} ${nothing()}`)
    return 0
  }
  if (flags.yes) return true
  if (!confirm) {
    fail(`  ${tx(`Sem um terminal para perguntar, use ${flagName('yes')}.`, `With no terminal to ask in, use ${flagName('yes')}.`)} ${nothing()}`)
    return 1
  }
  if (await confirm(`  ${question} ${tx('[s/N]', '[y/N]')} `)) return true
  say(`  ${tx('Cancelado.', 'Canceled.')} ${nothing()}`)
  return 0
}

async function push(ctl: ContextController, url: string | undefined, flags: Flags, deps: BackupDeps): Promise<number> {
  if (deps.privateUnread()) throw new GitBackupError('private')
  const policies = deps.policies()
  const plan = planPush(ctl, { catalog: deps.catalog(), policies, ...(url ? { url } : {}), ...(deps.git ? { git: deps.git } : {}) })
  if (plan.same) {
    for (const l of plan.leftOut) say(c.yellow(`  ${tx('Fica de fora', 'Left out')}: ${l.id}: ${LEFT_OUT[l.reason]()}`))
    showKept(plan.kept)
    // Only the note of what is in the library here: the next send compares with it.
    if (!flags.dryRun) applyPush(ctl, plan)
    say(`  ${tx('A cópia já está em dia: nada mudou desde o último envio.', 'The backup is up to date: nothing changed since the last send.')}`)
    return 0
  }
  showPush(plan)
  const go = await goAhead(flags, deps, tx('Enviar agora?', 'Send it now?'))
  if (go !== true) return go
  const { commit } = applyPush(ctl, plan)
  say(c.green(`  ✓ ${tx(`Enviado: ${plan.items} ${plan.items === 1 ? 'item' : 'itens'} e ${plan.profiles} ${plan.profiles === 1 ? 'perfil' : 'perfis'}`, `Sent: ${plan.items} ${plan.items === 1 ? 'item' : 'items'} and ${plan.profiles} ${plan.profiles === 1 ? 'profile' : 'profiles'}`)} (${commit.slice(0, 7)}).`))
  return 0
}

async function pull(ctl: ContextController, url: string | undefined, flags: Flags, deps: BackupDeps): Promise<number> {
  const policies = deps.policies()
  const catalog = deps.catalog()
  const plan = planPull(ctl, { catalog, policies, different: !!flags.different, ...(url ? { url } : {}), ...(deps.git ? { git: deps.git } : {}) })
  showPull(plan, catalog)
  const refused = plan.refused.length > 0 || plan.result.items.some((i) => i.status === 'refused') || plan.result.profiles === 'invalid'
  if (!plan.changes) {
    // Only the note of which commit was seen: the next send compares with it.
    if (!flags.dryRun) applyPull(ctl, plan)
    say(`  ${tx('Nada novo para trazer.', 'Nothing new to bring.')}`)
    return refused ? 1 : 0
  }
  const go = await goAhead(flags, deps, tx('Trazer agora?', 'Bring it now?'))
  if (go !== true) return go
  const r = applyPull(ctl, plan)
  const came = r.items.filter((i) => i.status === 'imported')
  for (const i of r.items) if (i.status === 'failed') fail(`  ${shown(`${i.id}: ${i.error ?? ''}`)}`)
  if (r.profilesError) fail(`  ${shown(r.profilesError)}`)
  if (r.routerError) fail(`  ${shown(r.routerError)}`)
  say(c.green(`  ✓ ${tx(`Entraram na biblioteca: ${came.length}`, `In the library now: ${came.length}`)}${r.profiles === 'written' ? tx(', mais os perfis', ', plus the profiles') : ''}.`))
  for (const x of r.router) say(c.dim(`    ${tx('roteador', 'router')}: ${tilde(x)}`))
  if (came.length) say(c.dim(`  ${tx('Para pôr um deles no contexto', 'To put one of them in the context')}: ${CLI} library return <id>`))
  return refused || r.routerError || r.profilesError || r.items.some((i) => i.status === 'failed') ? 1 : 0
}

function history(ctl: ContextController, flags: Flags, { git }: BackupDeps): number {
  const commits = gitBackupHistory(ctl, { ...(flags.all ? { limit: Infinity } : {}), ...(git ? { git } : {}) })
  if (!commits?.length) {
    say(`  ${tx(`Ainda não há cópia. Comece com: ${CLI} backup push <url>`, `There is no backup yet. Start with: ${CLI} backup push <url>`)}`)
    return 0
  }
  for (const x of commits) {
    say()
    say(`  ${x.at.slice(0, 16).replace('T', ' ')}  ${c.dim(x.hash)}  ${x.subject}`)
    for (const l of x.lines) say(c.dim(`    ${l}`))
  }
  say()
  return 0
}

const ACTIONS = ['push', 'pull', 'history'] as const

export async function backup(ctl: () => ContextController, rest: string[], flags: Flags, deps: BackupDeps): Promise<number> {
  const [first, url, ...more] = rest
  const action = ACTIONS.find((a) => a === first?.toLowerCase())
  if (!action) throw new UsageError(first ? tx(`Ação desconhecida: ${first}. Use push, pull ou history.`, `Unknown action: ${first}. Use push, pull or history.`) : tx(`Diga a ação: ${CLI} backup push, pull ou history.`, `Give the action: ${CLI} backup push, pull or history.`))
  const extra = action === 'history' ? url : more[0]
  if (extra !== undefined) throw new UsageError(tx(`O comando backup ${action} não recebe "${extra}".`, `The command backup ${action} does not take "${extra}".`))
  const wrong = (action === 'history' ? (['yes', 'dryRun', 'different'] as const) : action === 'push' ? (['all', 'different'] as const) : (['all'] as const)).find((f) => flags[f] !== undefined)
  if (wrong) throw new UsageError(tx(`A opção ${flagName(wrong)} não serve para backup ${action}.`, `The option ${flagName(wrong)} does not work with backup ${action}.`))
  try {
    if (action === 'history') return history(ctl(), flags, deps)
    return await (action === 'push' ? push : pull)(ctl(), url, flags, deps)
  } catch (e) {
    if (!(e instanceof GitBackupError)) throw e
    for (const line of problem(e)) fail(`  ${shown(line)}`)
    return 1
  }
}

export function cmdBackup(rest: string[], flags: Flags): Promise<number> {
  const found = loadCliCatalog()
  return backup(() => openController(found.catalog), rest, flags, {
    catalog: () => found.catalog,
    privateUnread: () => privateUnread(found.privateCatalog, USER_DIR),
    policies: cliPolicy,
    confirm: isInteractive() ? async (q) => isYes(await ask(q)) : null,
  })
}