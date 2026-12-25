// The help of rules, overlap and backup, in Portuguese and English. help.ts prints it with the other commands.
import type { Command } from './args.ts'
import { aiValues } from './context-controller.ts'
import { say as tx } from './lang.ts'
import { CLI, c, say } from './ui.ts'

type Row = (cmd: string, desc: string, alias?: string) => void

/** The lines of the general help. */
export function newToolsRows(row: Row): void {
  row('rules', tx('CLAUDE.md, AGENTS.md e regras: o que cada IA lê e quanto custa; instala regras', 'CLAUDE.md, AGENTS.md and rules: what each AI reads and its cost; installs rules'))
  row('overlap', tx('Itens repetidos ou parecidos entre os seus projetos', 'Repeated or similar items across your projects'))
  row(tx('backup <ação>', 'backup <action>'), tx('Cópia da biblioteca e dos perfis num repositório Git seu', 'Backup of the library and profiles to a Git repository of yours'))
}

const title = (text: string) => {
  say()
  say('  ' + c.bold(text))
}

export const newToolsHelp = (row: Row): Partial<Record<Command, () => void>> => ({
  rules() {
    say(`  ${c.bold(`${CLI} rules [list | install ${tx('<arquivo.md | id>', '<file.md | id>')} | remove ${tx('<nome>', '<name>')} | unify] [--ai ${tx('<ia>', '<ai>')}] [--project] [--yes] [--dry-run] [--update] [--advanced]`)}`)
    say(tx('  Mostra os arquivos de instruções e as regras que cada IA lê (CLAUDE.md, AGENTS.md, .cursorrules, .claude/rules,', '  Shows the instruction files and rules each AI reads (CLAUDE.md, AGENTS.md, .cursorrules, .claude/rules,'))
    say(tx('  .cursor/rules), com os arquivos que eles importam e o custo em tokens por conversa.', '  .cursor/rules), with the files they import and their cost in tokens per conversation.'))
    say(tx('  As suas regras em ~/.claude/rules podem sair do contexto com library store e voltar com library return.', '  Your rules in ~/.claude/rules can leave the context with library store and come back with library return.'))
    title(tx('Ações', 'Actions'))
    row('list', tx('a lista (o mesmo que sem ação); só lê', 'the list (the same as with no action); it only reads'))
    row('install', tx('põe um arquivo Markdown seu, ou uma regra do catálogo pelo id, como regra da IA; mostra o texto antes', 'puts a Markdown file of yours, or a catalog rule by its id, as a rule of the AI; shows the text first'))
    row('remove', tx('tira uma regra que o install pôs; o seu texto fica como está', 'takes out a rule that install put there; your text stays as it is'))
    row('unify', tx('cria um CLAUDE.md que lê o AGENTS.md do projeto; nunca muda um que já existe', "creates a CLAUDE.md that reads the project's AGENTS.md; never changes one that exists"))
    title(tx('Opções', 'Options'))
    row(tx('--ai <ia>', '--ai <ai>'), `${aiValues()} ${tx('(list, install e remove; sem ela, install e remove usam claude)', '(list, install and remove; without it, install and remove use claude)')}`)
    row('--project', tx('install e remove: na pasta do projeto atual, não na sua', 'install and remove: in the current project folder, not in yours'))
    row('--dry-run', tx('só mostra o que faria', 'only shows what it would do'))
    row('--yes', tx('faz sem perguntar', 'does it without asking'), '-y')
    row('--update', tx('regra do catálogo: baixa o catálogo novo antes', 'catalog rule: downloads the new catalog first'))
    row('--advanced', tx('regra do catálogo de uso avançado: aceita o aviso junto com --yes', 'catalog rule for advanced use: accepts the warning together with --yes'))
  },
  overlap() {
    say(`  ${c.bold(`${CLI} overlap [--ai ${tx('<ia>', '<ai>')}] [--folder ${tx('<pasta>', '<folder>')}]`)}`)
    say(tx('  Compara a pasta global de cada IA com os seus projetos e mostra skills, agentes, comandos e conectores copiados', "  Compares each AI's global folder with your projects and shows skills, agents, commands and connectors copied to"))
    say(tx('  em vários lugares, versões diferentes do mesmo item e itens de nomes diferentes que fazem a mesma coisa, com os', '  several places, different versions of the same item and items with different names that do the same thing, with'))
    say(tx('  tokens que sobram por conversa e uma sugestão. Só lê: nada é mudado.', '  the tokens left over per conversation and a suggestion. It only reads: nothing is changed.'))
    title(tx('Opções', 'Options'))
    row(tx('--ai <ia>', '--ai <ai>'), `${aiValues()} ${tx('(padrão: as que estão no computador)', '(default: the ones on this computer)')}`)
    row(tx('--folder <pasta>', '--folder <folder>'), tx('olha essa pasta e as pastas dentro dela, em vez dos projetos do Claude Code', "looks at that folder and the folders in it, instead of Claude Code's projects"))
  },
  backup() {
    say(`  ${c.bold(`${CLI} backup <push | pull | history> [url] [--dry-run] [--yes] [--different] [--all]`)}`)
    say(tx('  Guarda a sua biblioteca e os seus perfis num repositório Git seu, que precisa ser privado, e traz de volta em outro', '  Keeps your library and profiles in a Git repository of yours, which must be private, and brings them back on another'))
    say(tx('  computador. Usa o git instalado e o seu login dele. Chaves, senhas e arquivos .env nunca vão: o item sai da cópia', '  computer. It uses the git you have installed and its login. Keys, passwords and .env files never go: the item stays'))
    say(tx('  ou vai sem o valor, e o plano mostra tudo antes de perguntar.', '  out or goes without the value, and the plan shows everything before asking.'))
    title(tx('Ações', 'Actions'))
    row('push [url]', tx('envia (o endereço só na primeira vez)', 'sends (the address only the first time)'))
    row('pull [url]', tx('traz para a biblioteca; nunca troca nem apaga o que já está aqui', 'brings into the library; never replaces or deletes what is already here'))
    row('history', tx('mostra os envios (20, ou todos com --all)', 'shows what was sent (20, or everything with --all)'))
    title(tx('Opções', 'Options'))
    row('--dry-run', tx('só mostra o plano', 'only shows the plan'))
    row('--yes', tx('faz sem perguntar', 'does it without asking'), '-y')
    row('--different', tx('no pull, traz também a outra versão do que já está aqui, como mais um item', 'in a pull, also brings the other version of what is already here, as one more item'))
    title(tx('Exemplo', 'Example'))
    say(`    ${CLI} backup push git@github.com:${tx('voce/minha-copia', 'you/my-backup')}.git`)
  },
})