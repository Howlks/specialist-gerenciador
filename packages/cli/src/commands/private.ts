// specialist-agent private [add <url> | update | remove]: the user's or the team's own catalog, next to the public one
// (core/private-catalog.md). Only `git` touches the network, with the user's own access.
import { fetchPrivateCatalog, hasPrivateFolder, loadPrivateCatalog, privatePaths, readPrivateConfig, removePrivateCatalog, savePrivateCatalog, type PrivateFetch, type PrivateGitOptions } from '@specialist-agent/core/node/private-catalog'
import { mergePrivateCatalog, privateUrlProblem, quoteUntrusted, type Bilingual } from '@specialist-agent/core/private-catalog'
import type { Catalog } from '@specialist-agent/core/types'
import { UsageError, lookUp, type Flags } from '../args.ts'
import { USER_DIR, loadCliCatalog } from '../context.ts'
import { say as tx } from '../lang.ts'
import { CLI, ask as askTerminal, c, fail, isInteractive, isYes, say, tilde, wrap } from '../ui.ts'

export const PRIVATE_ACTIONS: Readonly<Record<string, 'add' | 'update' | 'remove'>> = { add: 'add', update: 'update', remove: 'remove' }

export interface PrivateOptions {
  root?: string
  catalog?: Catalog
  git?: PrivateGitOptions
  ask?: (question: string) => Promise<string>
  interactive?: boolean
}

const counts = (items: number, packs: number) => tx(`${items} ${items === 1 ? 'item' : 'itens'} e ${packs} ${packs === 1 ? 'pack' : 'packs'}`, `${items} ${items === 1 ? 'item' : 'items'} and ${packs} ${packs === 1 ? 'pack' : 'packs'}`)

function printProblems(problems: readonly Bilingual[]): void {
  for (const p of problems.slice(0, 5)) say(wrap('- ' + tx(p.pt, p.en), 4))
  if (problems.length > 5) say(c.dim('    ' + tx(`e mais ${problems.length - 5}`, `and ${problems.length - 5} more`)))
}

function printFetchError(r: Extract<PrivateFetch, { ok: false }>): void {
  switch (r.reason) {
    case 'no-git':
      fail('  ' + tx('Preciso do Git para baixar o catálogo privado. Instale em https://git-scm.com e rode de novo.', 'Git is needed to download the private catalog. Install it from https://git-scm.com and run again.'))
      return
    case 'access':
      fail('  ' + tx('Não consegui baixar o repositório: sem internet, sem acesso ou endereço errado.', 'Could not download the repository: no internet, no access or a wrong address.'))
      say(wrap(tx('O acesso é o do seu próprio Git. No GitHub, o jeito mais fácil é rodar gh auth login e depois gh auth setup-git.', "Access is your own Git's. On GitHub, the easiest way is to run gh auth login and then gh auth setup-git."), 2))
      if (r.error) say(c.dim('  ' + tx('Mensagem do git: ', 'Message from git: ') + quoteUntrusted(r.error, 300)))
      return
    case 'no-file':
      return fail('  ' + tx('O repositório não tem um catalog.json na raiz.', 'The repository has no catalog.json at its root.'))
    case 'not-file':
      return fail('  ' + tx('O catalog.json do repositório não é um arquivo comum.', "The repository's catalog.json is not a regular file."))
    case 'too-big':
      return fail('  ' + tx('O catalog.json passa de 5 MB.', 'catalog.json is larger than 5 MB.'))
    case 'encoding':
      return fail('  ' + tx('O catalog.json não está em UTF-8.', 'catalog.json is not UTF-8.'))
    case 'json':
      return fail('  ' + tx('O catalog.json não é um JSON válido.', 'catalog.json is not valid JSON.'))
    case 'address':
      return failAddress('address')
  }
}

function failAddress(problem: 'credentials' | 'address'): void {
  if (problem === 'credentials') {
    fail('  ' + tx('O endereço não pode ter usuário, senha nem token.', 'The address cannot have a user, a password or a token.'))
    say(wrap(tx('Use o acesso do seu Git: no GitHub, rode gh auth login e depois gh auth setup-git.', "Use your own Git's access: on GitHub, run gh auth login and then gh auth setup-git."), 2))
  } else fail('  ' + tx('O endereço precisa ser https://host/caminho, sem "?" nem "#".', 'The address must be https://host/path, with no "?" or "#".'))
}

const NOTHING = () => say('  ' + tx('Nada foi gravado.', 'Nothing was saved.'))

export async function privateCatalog(args: readonly string[], flags: Flags, o: PrivateOptions = {}): Promise<number> {
  const root = o.root ?? USER_DIR
  const cat = () => o.catalog ?? loadCliCatalog().publicCatalog
  const ask = o.ask ?? askTerminal
  const interactive = o.interactive ?? isInteractive()
  const [word, ...rest] = args
  const action = word === undefined ? undefined : lookUp(PRIVATE_ACTIONS, word)
  if (word !== undefined && !action) throw new UsageError(tx(`Não conheço "private ${word}". Use add <endereço>, update ou remove.`, `Unknown "private ${word}". Use add <address>, update or remove.`))
  if (flags.connector && action !== 'add') throw new UsageError(tx('A opção --connector só serve em private add.', '--connector only works with private add.'))
  if (flags.yes && action !== 'add' && action !== 'remove') throw new UsageError(tx('A opção --yes só serve em private add e private remove.', '--yes only works with private add and private remove.'))
  if (rest.length > (action === 'add' ? 1 : 0)) throw new UsageError(tx('Sobrou texto no comando private.', 'Too many arguments for private.'))
  /** Yes, no, or null when there is nobody to ask. */
  const confirm = async (): Promise<boolean | null> => (flags.yes ? true : interactive ? isYes(await ask('  ' + tx('Continuar? [s/N] ', 'Continue? [y/N] '))) : null)
  const noTerminal = () => {
    fail('  ' + tx('Sem terminal para perguntar: rode de novo com --yes.', 'No terminal to ask in: run again with --yes.'))
    NOTHING()
    return 1
  }

  if (action === 'add') {
    const url = rest[0]
    if (url === undefined) throw new UsageError(tx(`Diga o endereço: ${CLI} private add https://github.com/<dono>/<repositório>`, `Give the address: ${CLI} private add https://github.com/<owner>/<repository>`))
    const problem = privateUrlProblem(url)
    if (problem) {
      failAddress(problem)
      return 1
    }
    if (hasPrivateFolder(root)) {
      fail('  ' + tx(`Já existe um catálogo privado. Para trocar, rode antes: ${CLI} private remove`, `There is already a private catalog. To change it, first run: ${CLI} private remove`))
      return 1
    }
    say()
    say('  ' + c.bold(tx('Catálogo privado: ', 'Private catalog: ')) + url)
    say(wrap(tx('Instalar um item dele roda comandos desse repositório neste computador, e o Specialist Agent não verifica esses itens. O plano sempre mostra os comandos antes.', 'Installing one of its items runs commands from that repository on this computer, and Specialist Agent does not check those items. The plan always shows the commands first.'), 2))
    say(wrap(
      flags.connector
        ? tx('Com --connector, a IA ligada pelo conector MCP lê os nomes e resumos dos itens, e eles vão para a empresa dessa IA.', "With --connector, the AI linked through the MCP connector reads the items' names and summaries, and they go to that AI's company.")
        : tx('Os itens ficam só neste computador. O conector MCP não os mostra à IA (para mostrar: --connector).', 'The items stay on this computer. The MCP connector does not show them to the AI (to show them: --connector).'),
      2,
    ))
    const yes = await confirm()
    if (yes === null) return noTerminal()
    if (!yes) {
      NOTHING()
      return 0
    }
    const r = fetchPrivateCatalog(url, o.git)
    if (!r.ok) {
      printFetchError(r)
      NOTHING()
      return 1
    }
    const merged = mergePrivateCatalog(cat(), r.data)
    if (merged.problems.length) {
      fail('  ' + tx('O catálogo privado tem problemas:', 'The private catalog has problems:'))
      printProblems(merged.problems)
      NOTHING()
      return 1
    }
    savePrivateCatalog(root, { url, commit: r.commit, connector: !!flags.connector }, r.text)
    say(c.green(`  ✓ ${counts(merged.items, merged.packs)}.`) + c.dim(` ${tx('Veja com', 'See them with')}: ${CLI} catalog`))
    return 0
  }

  if (action === 'remove') {
    if (!hasPrivateFolder(root)) {
      say('  ' + tx('Nenhum catálogo privado.', 'No private catalog.'))
      return 0
    }
    say(wrap(tx(`Vou apagar ${tilde(privatePaths(root).dir)}. O que foi instalado a partir dele continua no computador.`, `This deletes ${tilde(privatePaths(root).dir)}. What was installed from it stays on the computer.`), 2))
    const yes = await confirm()
    if (yes === null) return noTerminal()
    if (!yes) {
      say('  ' + tx('Nada foi apagado.', 'Nothing was deleted.'))
      return 0
    }
    removePrivateCatalog(root)
    say(c.green('  ✓ ' + tx('Catálogo privado removido.', 'Private catalog removed.')))
    return 0
  }

  const config = readPrivateConfig(root)
  if (!config) {
    if (hasPrivateFolder(root)) {
      fail('  ' + tx(`Não consegui ler a configuração do catálogo privado. Rode ${CLI} private remove e adicione de novo.`, `Could not read the private catalog's configuration. Run ${CLI} private remove and add it again.`))
      return 1
    }
    say('  ' + tx('Nenhum catálogo privado.', 'No private catalog.'))
    if (action === 'update') return 1
    say(c.dim(`  ${CLI} private add https://github.com/<${tx('dono', 'owner')}>/<${tx('repositório', 'repository')}>`))
    return 0
  }

  if (action === 'update') {
    const r = fetchPrivateCatalog(config.url, o.git)
    if (!r.ok) {
      printFetchError(r)
      say(c.yellow('  ' + tx('Continuo com a cópia que já está no computador.', 'The copy already on this computer stays in use.')))
      // No access or no Git: the copy still works. A broken file in the repository is an error to fix there.
      return r.reason === 'access' || r.reason === 'no-git' ? 0 : 1
    }
    const merged = mergePrivateCatalog(cat(), r.data)
    if (merged.problems.length) {
      fail('  ' + tx('O catálogo baixado tem problemas; continuo com a cópia de antes:', 'The downloaded catalog has problems; the previous copy stays in use:'))
      printProblems(merged.problems)
      return 1
    }
    savePrivateCatalog(root, { url: config.url, commit: r.commit, connector: config.connector }, r.text)
    say(c.green(`  ✓ ${tx('Catálogo privado atualizado', 'Private catalog updated')}: ${counts(merged.items, merged.packs)}.`))
    return 0
  }

  const loaded = loadPrivateCatalog(cat(), root)!
  say()
  say('  ' + c.bold(tx('Catálogo privado: ', 'Private catalog: ')) + config.url)
  if (config.commit) say(c.dim(`    commit ${config.commit.slice(0, 7)}`))
  if (loaded.problems.length) {
    say(c.yellow('  ' + tx('Ficou de fora, com problemas:', 'Left out, with problems:')))
    printProblems(loaded.problems)
  } else say(`    ${counts(loaded.items, loaded.packs)}`)
  say(c.dim('    ' + (config.connector ? tx('o conector MCP mostra os itens à IA', 'the MCP connector shows the items to the AI') : tx('o conector MCP não mostra os itens à IA', 'the MCP connector does not show the items to the AI'))))
  say()
  return 0
}

export const cmdPrivate = (rest: readonly string[], flags: Flags) => privateCatalog(rest, flags)
