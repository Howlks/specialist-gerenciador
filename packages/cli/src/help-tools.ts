// The help of rules, overlap and backup, in Portuguese and English. help.ts prints it with the other commands.
import type { Command } from './args.ts'
import { aiValues } from './context-controller.ts'
import { say } from './lang.ts'
import { CLI, c, say as print } from './ui.ts'

type Row = (cmd: string, desc: string, alias?: string) => void

/** The lines of the general help. */
export function newToolsRows(row: Row): void {
  row('rules', say('CLAUDE.md, AGENTS.md e regras: o que cada IA lê e quanto custa', 'CLAUDE.md, AGENTS.md and rules: what each AI reads and its cost'))
  row('overlap', say('Itens repetidos ou parecidos entre os seus projetos', 'Repeated or similar items across your projects'))
  row('backup <ação>', say('Cópia da biblioteca e dos perfis num repositório Git seu', 'Backup of the library and profiles to a Git repository of yours'))
}

const lines = (pt: string[], en: string[]) => pt.forEach((line, i) => print(`  ${say(line, en[i]!)}`))
const title = (pt: string, en: string) => {
  print()
  print('  ' + c.bold(say(pt, en)))
}

export const newToolsHelp = (row: Row): Partial<Record<Command, () => void>> => ({
  rules() {
    print(`  ${c.bold(`${CLI} rules [list | unify] [--ai <ia>] [--yes] [--dry-run]`)}`)
    lines(
      ['Mostra os arquivos de instruções e as regras que cada IA lê (CLAUDE.md, AGENTS.md, .cursorrules, .claude/rules,', '.cursor/rules), com os arquivos que eles importam e o custo em tokens por conversa. Só lê.', 'As suas regras em ~/.claude/rules podem sair do contexto com library store e voltar com library return.'],
      ['Shows the instruction files and rules each AI reads (CLAUDE.md, AGENTS.md, .cursorrules, .claude/rules,', '.cursor/rules), with the files they import and their cost in tokens per conversation. It only reads.', 'Your rules in ~/.claude/rules can leave the context with library store and come back with library return.'],
    )
    title('Ações', 'Actions')
    row('list', say('a lista (o mesmo que sem ação)', 'the list (the same as with no action)'))
    row('unify', say('cria um CLAUDE.md que lê o AGENTS.md do projeto; nunca muda um que já existe', "creates a CLAUDE.md that reads the project's AGENTS.md; never changes one that exists"))
    title('Opções', 'Options')
    row('--ai <ia>', `${aiValues()} ${say('(só na lista)', '(list only)')}`)
    row('--dry-run', say('no unify, só mostra o que faria', 'with unify, only shows what it would do'))
    row('--yes', say('no unify, cria sem perguntar', 'with unify, creates without asking'), '-y')
  },
  overlap() {
    print(`  ${c.bold(`${CLI} overlap [--ai <ia>] [--folder <pasta>]`)}`)
    lines(
      ['Compara a pasta global de cada IA com os seus projetos e mostra skills, agentes, comandos e conectores copiados', 'em vários lugares, versões diferentes do mesmo item e itens de nomes diferentes que fazem a mesma coisa, com os', 'tokens que sobram por conversa e uma sugestão. Só lê: nada é mudado.'],
      ["Compares each AI's global folder with your projects and shows skills, agents, commands and connectors copied to", 'several places, different versions of the same item and items with different names that do the same thing, with', 'the tokens left over per conversation and a suggestion. It only reads: nothing is changed.'],
    )
    title('Opções', 'Options')
    row('--ai <ia>', `${aiValues()} ${say('(padrão: as que estão no computador)', '(default: the ones on this computer)')}`)
    row('--folder <pasta>', say('olha essa pasta e as pastas dentro dela, em vez dos projetos do Claude Code', "looks at that folder and the folders in it, instead of Claude Code's projects"))
  },
  backup() {
    print(`  ${c.bold(`${CLI} backup <push | pull | history> [url] [--dry-run] [--yes] [--all]`)}`)
    lines(
      ['Guarda a sua biblioteca e os seus perfis num repositório Git seu, que precisa ser privado, e traz de volta em outro', 'computador. Usa o git instalado e o seu login dele. Chaves, senhas e arquivos .env nunca vão: o item sai da cópia', 'ou vai sem o valor, e o plano mostra tudo antes de perguntar.'],
      ['Keeps your library and profiles in a Git repository of yours, which must be private, and brings them back on another', 'computer. It uses the git you have installed and its login. Keys, passwords and .env files never go: the item stays', 'out or goes without the value, and the plan shows everything before asking.'],
    )
    title('Ações', 'Actions')
    row('push [url]', say('envia (o endereço só na primeira vez)', 'sends (the address only the first time)'))
    row('pull [url]', say('traz para a biblioteca; nunca troca nem apaga o que já está aqui', 'brings into the library; never replaces or deletes what is already here'))
    row('history', say('mostra os envios (20, ou todos com --all)', 'shows what was sent (20, or everything with --all)'))
    title('Opções', 'Options')
    row('--dry-run', say('só mostra o plano', 'only shows the plan'))
    row('--yes', say('faz sem perguntar', 'does it without asking'), '-y')
    title('Exemplo', 'Example')
    print(`    ${CLI} backup push git@github.com:${say('voce/minha-copia', 'you/my-backup')}.git`)
  },
})