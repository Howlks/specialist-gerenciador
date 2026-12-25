// The sentences of the item guide, in Portuguese and English, once for every screen: the site, the manager, the connector
// and the terminal. They are for someone who never installed a developer tool, so each technical word comes with what it is.
// They say only what `guide.ts` found in the catalog and in the plan: when the data does not know, the sentence says so.
// The seal is an analysis, never a promise of safety (`core/item-guide.md` R13).
import { AI_LABEL } from './ai-recipe.ts'
import type { Lang } from './filter-texts.ts'
import type { Effect, GuideLayer, GuideRead, ItemGuide, NotReadReason, ProgramTool } from './guide.ts'
import { OS_NAMES } from './hardware.ts'
import { PRE_LABELS } from './prereqs.ts'

type Pair = readonly [pt: string, en: string]
const pick = (p: Pair, lang: Lang) => (lang === 'en' ? p[1] : p[0])

/** What each kind of item is and how it works. True for every item of the kind: what varies says "can" or "usually". */
export const KIND_GUIDE: Record<string, { what: Pair; how: Pair }> = {
  plugin: {
    what: ['Um plugin: um pacote que acrescenta recursos ao Claude Code.', 'A plugin: a package that adds features to Claude Code.'],
    how: [
      'Depois de instalado, o Claude Code passa a contar com o que vem no pacote, como comandos, instruções e agentes prontos. Um plugin também pode trazer comandos que rodam sozinhos em certos momentos, chamados de hooks.',
      'Once installed, Claude Code can use what comes in the package, such as commands, instructions and ready-made agents. A plugin can also bring commands that run on their own at certain moments, called hooks.',
    ],
  },
  mod: {
    what: ['Um mod: uma mudança no próprio Claude Code.', 'A mod: a change to Claude Code itself.'],
    how: [
      'Depois de ligado, ele muda como o Claude Code aparece ou se comporta, por exemplo com um painel, um tema ou um aviso.',
      'Once enabled, it changes how Claude Code looks or behaves, for example with a panel, a theme or a warning.',
    ],
  },
  skill: {
    what: ['Uma skill: instruções prontas que ensinam a IA a fazer um tipo de tarefa.', 'A skill: ready-made instructions that teach the AI how to do one kind of task.'],
    how: [
      'As instruções ficam numa pasta do seu computador. A IA lê quando a tarefa combina com elas ou quando você pede.',
      'The instructions stay in a folder on your computer. The AI reads them when the task matches or when you ask.',
    ],
  },
  agent: {
    what: ['Agentes prontos: ajudantes com um papel definido, que a IA chama para uma parte do trabalho.', 'Ready-made agents: helpers with a set role, which the AI calls for part of the work.'],
    how: [
      'Cada agente é um arquivo de texto com instruções. O Claude Code chama o agente quando a tarefa combina com ele ou quando você pede. O arquivo também diz quais ferramentas o agente pode usar.',
      'Each agent is a text file with instructions. Claude Code calls the agent when the task matches or when you ask. The file also says which tools the agent can use.',
    ],
  },
  mcp: {
    what: ['Um conector: uma ponte entre a IA e outro programa ou serviço.', 'A connector: a bridge between the AI and another program or service.'],
    how: [
      'Com ele ligado, a IA ganha ferramentas novas e pode usar essas ferramentas durante a conversa. MCP é o nome do padrão que essa ponte segue.',
      'While it is on, the AI gets new tools and can use them during the conversation. MCP is the name of the standard this bridge follows.',
    ],
  },
  app: {
    what: ['Um programa para usar no seu computador.', 'A program to use on your computer.'],
    how: [
      'Você abre e usa como qualquer outro programa. Alguns abrem numa janela própria, outros numa página do navegador.',
      'You open and use it like any other program. Some open in their own window, others in a browser page.',
    ],
  },
  lib: {
    what: ['Um modelo ou ferramenta de IA que roda no seu computador.', 'An AI model or tool that runs on your computer.'],
    how: [
      'Nem sempre tem uma janela própria: costuma ser usado por comandos ou por dentro de outro programa.',
      'It does not always have its own window: it is usually used through commands or from inside another program.',
    ],
  },
  cli: {
    what: ['Uma ferramenta de terminal: você usa digitando comandos.', 'A terminal tool: you use it by typing commands.'],
    how: [
      'O terminal é a janela de texto do computador. Você digita o comando da ferramenta ali e ela responde na mesma janela.',
      "The terminal is the computer's text window. You type the tool's command there and it answers in the same window.",
    ],
  },
}

const TITLES = {
  heading: ['Entenda antes de instalar', 'Understand it before you install'],
  changes: ['O que muda no seu computador', 'What changes on your computer'],
  analysis: ['O que a análise leu', 'What the analysis read'],
  more: ['Ver o que foi lido e o que ficou de fora', 'See what was read and what was left out'],
  read: ['Foi lido', 'Was read'],
  notRead: ['Não foi lido neste item', 'Was not read in this item'],
  never: ['Esta análise não confere, em nenhum item', 'This analysis does not check, in any item'],
} as const satisfies Record<string, Pair>

/** The titles of the guide's parts on a screen. */
export const guideTitles = (lang: Lang): Record<keyof typeof TITLES, string> =>
  Object.fromEntries(Object.entries(TITLES).map(([k, p]) => [k, pick(p, lang)])) as Record<keyof typeof TITLES, string>

const TOOL_NAME: Record<ProgramTool, Pair> = {
  npm: ['npm, o instalador de pacotes do Node.js', 'npm, the Node.js package installer'],
  uv: ['uv, o instalador de pacotes do Python', 'uv, the Python package installer'],
  brew: ['Homebrew, um instalador de programas para Mac', 'Homebrew, a program installer for Mac'],
  winget: ['winget, o instalador de programas do Windows', 'winget, the Windows program installer'],
}

/** The address without `https://`, short enough to read. */
const host = (url: string) => url.replace(/^https?:\/\//, '').replace(/\.git$/, '')

/** One change, in one or two sentences. `detail` is the exact path, address or command behind it. */
export interface GuideChange {
  kind: Effect['kind']
  text: string
  detail: string | null
}

function changeOf(e: Effect, g: ItemGuide, lang: Lang): GuideChange {
  const ai = AI_LABEL[g.ai ?? 'claude']
  const say = (pt: string, en: string, detail: string | null = null): GuideChange => ({ kind: e.kind, text: lang === 'en' ? en : pt, detail })
  switch (e.kind) {
    case 'folder':
      return e.from
        ? say(`Cria uma pasta com os arquivos do projeto, baixados de ${host(e.from)}.`, `Creates a folder with the project files, downloaded from ${host(e.from)}.`, e.path)
        : say('Cria uma pasta para o programa.', 'Creates a folder for the program.', e.path)
    case 'marketplace':
      // A path starting with a dot is inside the folder the previous step downloaded.
      if (e.name.startsWith('.'))
        return say('Permite que o Claude Code instale plugins da pasta que foi baixada.', 'Lets Claude Code install plugins from the downloaded folder.', e.name)
      return say(
        `Adiciona ${e.name} à lista de lugares de onde o Claude Code pode instalar plugins.`,
        `Adds ${e.name} to the list of places Claude Code can install plugins from.`,
      )
    case 'plugin':
      return say(`Instala o plugin ${e.name.split('@')[0]} no Claude Code.`, `Installs the ${e.name.split('@')[0]} plugin in Claude Code.`, e.name)
    case 'skill':
      return say(`Copia as instruções prontas de ${host(e.from)} para as skills do ${ai}.`, `Copies the ready-made instructions from ${host(e.from)} into the ${ai} skills.`, e.cmd)
    case 'agents': {
      const all = e.agents.filter((a) => !a.tools).length
      const n = e.agents.length
      const access: Pair = !all
        ? ['Cada um só pode usar as ferramentas da lista.', 'Each one can only use the tools in the list.']
        : all === n
          ? ['Eles podem usar todas as ferramentas da conversa, inclusive o terminal.', 'They can use every tool of the conversation, the terminal included.']
          : ['Os que não têm lista de ferramentas podem usar todas, inclusive o terminal.', 'The ones without a list of tools can use all of them, the terminal included.']
      return say(`${n === 1 ? 'Copia 1 agente' : `Copia ${n} agentes`} para a pasta de agentes do Claude Code. ${access[0]}`, `Copies ${n === 1 ? '1 agent' : `${n} agents`} into the Claude Code agents folder. ${access[1]}`, e.agents.map((a) => (a.tools ? `${a.name} (${a.tools.join(', ')})` : a.name)).join('; '))
    }
    case 'connector': {
      const name = e.name ? ` ${e.name}` : ''
      const named = e.name ? `the ${e.name} connector` : 'the connector'
      if (e.remote)
        return say(
          `Registra o conector${name} no ${ai}. Quando a IA usa, o pedido vai pela internet para este endereço.`,
          `Registers ${named} in ${ai}. When the AI uses it, the request goes over the internet to this address.`,
          e.launch,
        )
      if (/^https?:/i.test(e.launch))
        return say(
          `Registra o conector${name} no ${ai}. Ele conversa com um programa aberto no seu próprio computador, neste endereço.`,
          `Registers ${named} in ${ai}. It talks to a program open on your own computer, at this address.`,
          e.launch,
        )
      return say(
        `Registra o conector${name} no ${ai}. O ${ai} roda este comando no seu computador para ligar o conector.`,
        `Registers ${named} in ${ai}. ${ai} runs this command on your computer to start the connector.`,
        e.launch,
      )
    }
    case 'program': {
      const tool = pick(TOOL_NAME[e.tool], lang)
      return e.inFolder
        ? say(`Baixa os pacotes que o programa usa com o ${tool}. Eles ficam dentro da pasta do programa.`, `Downloads the packages the program uses with ${tool}. They stay inside the program's folder.`, e.cmd)
        : say(`Instala um programa no seu computador com o ${tool}.`, `Installs a program on your computer with ${tool}.`, e.cmd)
    }
    case 'installer':
      return say(
        'Baixa o instalador do projeto pela internet e roda no seu computador. O que ele muda é decidido por quem fez o projeto, então pode haver mais mudanças que as desta lista.',
        "Downloads the project's installer from the internet and runs it on your computer. What it changes is up to the project's authors, so there can be more changes than this list shows.",
        e.cmd,
      )
    case 'page':
      return say(
        'Abre a página do projeto no navegador. Você baixa e instala por lá, e o que muda no computador depende do instalador que está nessa página.',
        "Opens the project's page in the browser. You download and install from there, and what changes on the computer depends on the installer on that page.",
        e.url,
      )
    case 'manual':
      return { kind: e.kind, text: pick(['Este passo é você quem faz:', 'You do this step yourself:'], lang), detail: e.text }
    case 'command':
      return say('Roda este comando no seu computador. O catálogo não descreve tudo o que ele muda.', 'Runs this command on your computer. The catalog does not describe everything it changes.', e.cmd)
  }
}

const list = (words: string[], lang: Lang) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${lang === 'en' ? 'and' : 'e'} ${words[words.length - 1]}`)

function notesOf(g: ItemGuide, lang: Lang): string[] {
  const notes: string[] = []
  const say = (pt: string, en: string) => notes.push(lang === 'en' ? en : pt)
  if (g.needs.length) {
    const names = list(g.needs.map((id) => PRE_LABELS[id] || id), lang)
    say(`Precisa ter antes no computador: ${names}. O plano de instalação mostra o que falta.`, `Needs these on the computer first: ${names}. The install plan shows what is missing.`)
  }
  if (g.disk) say(`Pede cerca de ${g.disk} GB livres no disco.`, `Asks for about ${g.disk} GB of free disk space.`)
  if (g.models) say('Baixa modelos de IA de vários GB na primeira vez que você usa.', 'Downloads AI models of several GB the first time you use it.')
  if (g.access === 'account') say('Pede uma conta no serviço que ele usa.', 'Asks for an account on the service it uses.')
  if (g.access === 'key') say('Pede uma chave de API: um código que você cria no site do serviço. O serviço pode cobrar pelo uso.', "Asks for an API key: a code you create on the service's website. The service may charge for use.")
  if (g.access === 'paid') say('Precisa de um programa ou serviço pago.', 'Needs a paid program or service.')
  return notes
}

const LAYER_TEXT: Record<GuideLayer, Pair> = {
  install: ['Os comandos que a instalação roda', 'The commands the install runs'],
  instructions: ['As instruções que o projeto entrega à IA', 'The instructions the project gives the AI'],
  code: ['O código do projeto', "The project's code"],
  packages: ['Os pacotes que os comandos baixam: se existem alertas públicos sobre eles', 'The packages the commands download: whether public alerts exist about them'],
  reputation: ['Os sinais públicos do projeto: licença, manutenção e estrelas', "The project's public signals: license, maintenance and stars"],
}

const SKIPPED_TEXT: Record<NotReadReason, (n: number) => Pair> = {
  large: (n) => (n === 1 ? ['1 arquivo grande demais', '1 file that is too large'] : [`${n} arquivos grandes demais`, `${n} files that are too large`]),
  overLimit: (n) => (n === 1 ? ['1 arquivo acima do limite da leitura', '1 file over the reading limit'] : [`${n} arquivos acima do limite da leitura`, `${n} files over the reading limit`]),
  binaries: (n) => (n === 1 ? ['1 arquivo binário, que não é texto', '1 binary file, which is not text'] : [`${n} arquivos binários, que não são texto`, `${n} binary files, which are not text`]),
  otherSource: (n) =>
    n === 1 ? ['1 arquivo de código numa linguagem que a análise não lê', '1 code file in a language the analysis does not read'] : [`${n} arquivos de código em linguagens que a análise não lê`, `${n} code files in languages the analysis does not read`],
}

/** What no analysis of this catalog checks, whatever the item (`operations/catalog-security.md`). */
const NEVER_CHECKED: readonly Pair[] = [
  ['Um pedido enganoso para a IA escrito em linguagem comum, sem nenhum sinal que o robô conheça', 'A trick request to the AI written in everyday language, with no sign the bot knows'],
  ['O que um comando automático (hook) faz além dos padrões perigosos conhecidos', 'What an automatic command (hook) does beyond the known dangerous patterns'],
  ['Senhas e chaves esquecidas no código', 'Passwords and keys left in the code'],
  ['O conteúdo de arquivos binários', 'What is inside binary files'],
]
export const neverChecked = (lang: Lang): string[] => NEVER_CHECKED.map((p) => pick(p, lang))

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/
const dateText = (date: string, lang: Lang) => {
  const d = DATE_RE.exec(date)
  return d && lang === 'pt' ? `${d[3]}/${d[2]}/${d[1]}` : d ? d[0] : date
}

export interface GuideSecurityText {
  summary: string
  read: string[]
  notRead: string[]
  /** Which version the install takes, next to the analyzed one; null when the data does not say. */
  version: string | null
  /** Empty without an analysis: nothing was checked, so there is no list of what was left out. */
  neverChecked: string[]
}

/** The state of the analysis in one line; a code that was not read is always said out loud. */
function summaryOf(r: GuideRead, lang: Lang): string {
  const line = verdictOf(r, lang)
  if (r.layers.some((l) => l.layer === 'code' && l.read)) return line
  return `${line} ${lang === 'en' ? 'The code was not read.' : 'O código não foi lido.'}`
}

function verdictOf(r: GuideRead, lang: Lang): string {
  const say = (pt: string, en: string) => (lang === 'en' ? en : pt)
  const when = r.date ? say(`Analisado em ${dateText(r.date, 'pt')}`, `Analyzed on ${dateText(r.date, 'en')}`) : say('Analisado', 'Analyzed')
  if (r.label === 'blocked') return say(`${when}. A curadoria bloqueou este item: ele não instala.`, `${when}. Curation blocked this item: it does not install.`)
  const n = r.findings
  const alerts = n === 0 ? null : say(n === 1 ? '1 alerta' : `${n} alertas`, n === 1 ? '1 alert' : `${n} alerts`)
  if (r.level === 'risk') return say(`${when}: a análise achou risco${alerts ? `, com ${alerts}` : ''}. Leia antes de instalar.`, `${when}: the analysis found a risk${alerts ? `, with ${alerts}` : ''}. Read it before installing.`)
  if (alerts) return say(`${when}, com ${alerts} para você ler antes.`, `${when}, with ${alerts} for you to read first.`)
  if (r.level === 'warning') return say(`${when}: há um ponto de atenção para você ler antes.`, `${when}: there is a point of attention for you to read first.`)
  return say(`${when}, sem alertas no que foi lido.`, `${when}, with no alerts in what was read.`)
}

function securityText(g: ItemGuide, lang: Lang): GuideSecurityText {
  const r = g.read
  const say = (pt: string, en: string) => (lang === 'en' ? en : pt)
  if (!r) return { summary: say('Este item ainda não passou pela análise do catálogo. Ninguém leu o código por você.', "This item has not gone through the catalog's analysis yet. Nobody read the code for you."), read: [], notRead: [], version: null, neverChecked: [] }
  const line = (layer: GuideLayer) => {
    const t = pick(LAYER_TEXT[layer], lang)
    return layer === 'code' && r.files ? `${t} (${say(r.files === 1 ? '1 arquivo lido' : `${r.files} arquivos lidos`, r.files === 1 ? '1 file read' : `${r.files} files read`)})` : t
  }
  const skipped = (Object.keys(r.skipped) as NotReadReason[]).map((k) => pick(SKIPPED_TEXT[k](r.skipped[k]!), lang))
  return {
    summary: summaryOf(r, lang),
    read: r.layers.filter((l) => l.read).map((l) => line(l.layer)),
    notRead: [...r.layers.filter((l) => !l.read).map((l) => pick(LAYER_TEXT[l.layer], lang)), ...skipped],
    version:
      g.status === 'skip'
        ? null
        : r.version === 'commit'
          ? say('A instalação baixa a mesma versão que foi analisada.', 'The install downloads the same version that was analyzed.')
          : r.version === 'exact'
            ? say('A instalação usa uma versão exata, escrita no comando.', 'The install uses an exact version, written in the command.')
            : r.version === 'latest'
              ? say('A instalação pega a versão mais recente do autor, que pode ser mais nova que a analisada.', "The install takes the author's latest version, which can be newer than the analyzed one.")
              : null,
    neverChecked: neverChecked(lang),
  }
}

export interface GuideText {
  whatItIs: string | null
  howItWorks: string | null
  /** One sentence before the list of changes: who does it and that nothing happens before a yes. */
  intro: string
  changes: GuideChange[]
  notes: string[]
  security: GuideSecurityText
}

function introOf(g: ItemGuide, lang: Lang): string {
  const os = OS_NAMES[g.os]
  const say = (pt: string, en: string) => (lang === 'en' ? en : pt)
  if (g.skipped === 'blocked') return say('A curadoria bloqueou este item: ele não instala.', 'Curation blocked this item: it does not install.')
  if (g.skipped === 'os') return say(`Este item não tem versão para ${os}: nada muda no seu computador.`, `This item has no version for ${os}: nothing changes on your computer.`)
  if (g.skipped) {
    const where = g.ai && g.ai !== 'claude' ? AI_LABEL[g.ai] : os
    return say(`Não há uma instalação pronta deste item para ${where}: nada muda no seu computador.`, `There is no ready-made install of this item for ${where}: nothing changes on your computer.`)
  }
  if (g.status === 'manual') return say('Você faz a instalação, seguindo os passos do projeto. O que está previsto:', "You do the install, following the project's steps. What to expect:")
  return say('Nada muda antes de você confirmar. Se você instalar:', 'Nothing changes before you confirm. If you install it:')
}

/** The guide in plain sentences, in one language. A kind the catalog adds later has no text here, and the block hides. */
export function guideText(g: ItemGuide, lang: Lang): GuideText {
  const kind = Object.hasOwn(KIND_GUIDE, g.kind) ? KIND_GUIDE[g.kind]! : null
  return {
    whatItIs: kind && pick(kind.what, lang),
    howItWorks: kind && pick(kind.how, lang),
    intro: introOf(g, lang),
    changes: g.effects.map((e) => changeOf(e, g, lang)),
    notes: notesOf(g, lang),
    security: securityText(g, lang),
  }
}
