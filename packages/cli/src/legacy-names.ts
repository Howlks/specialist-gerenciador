// The Portuguese names of commands, subcommands and flags, kept only as hidden aliases of the English ones.
//
// Why they still exist: agents installed with version 3.2.0 have shortcuts, autostart entries and the Apps entry that
// run `abrir`, `agente iniciar --fundo` and `agente remover`; the installers published on the site on 2026-11-20 run
// `agente configurar --sem-inicio` and `abrir --sem-janela`; and people keep old commands in their notes.
//
// Hidden means: the parser accepts them and nothing else knows they exist. They never appear in the help, in an error
// message or suggestion, in the docs, on the site, in the manager window, or in anything that writes or runs a command
// (shortcuts, .desktop files, the LaunchAgent, the protocol handler, the installers, workflows and scripts).
// This file is the only place that lists them; packages/cli/test/legacy-names.test.ts checks each one.
import type { Command, Flag } from './args.ts'

/** Commands: Portuguese name → English command. */
export const LEGACY_COMMANDS: Readonly<Record<string, Command>> = {
  abrir: 'open',
  gerenciador: 'open',
  agente: 'agent',
  catalogo: 'catalog',
  'catálogo': 'catalog',
  pacotes: 'combos',
  instalar: 'install',
  voltar: 'rollback',
  conector: 'mcp',
  contexto: 'context',
  biblioteca: 'library',
  perfil: 'profile',
  perfis: 'profile',
  ajuda: 'help',
  versao: 'version',
  'versão': 'version',
}

/** `agent` actions. */
export const LEGACY_AGENT_ACTIONS = {
  iniciar: 'start',
  ligar: 'start',
  parar: 'stop',
  desligar: 'stop',
  estado: 'status',
  configurar: 'setup',
  remover: 'uninstall',
  desinstalar: 'uninstall',
} as const

/** `library` actions. */
export const LEGACY_LIBRARY_ACTIONS = {
  guardar: 'store',
  adicionar: 'store',
  devolver: 'return',
  roteador: 'router',
  listar: 'list',
} as const

/** `profile` subcommands. */
export const LEGACY_PROFILE_ACTIONS = {
  fixar: 'pin',
  soltar: 'unpin',
} as const

/** `pro` subcommands. */
export const LEGACY_PRO_ACTIONS = {
  instalar: 'install',
} as const

/** Flags, without the dashes: Portuguese name → English flag. */
export const LEGACY_FLAGS: Readonly<Record<string, Flag>> = {
  todos: 'all',
  atualizar: 'update',
  sim: 'yes',
  simular: 'dryRun',
  ajuda: 'help',
  versao: 'version',
  'versão': 'version',
  fundo: 'background',
  tudo: 'allData',
  'sem-inicio': 'noAutostart',
  'sem-início': 'noAutostart',
  'sem-janela': 'noWindow',
  'sem-atalho': 'noDesktop',
  'sem-protocolo': 'noProtocol',
  tipo: 'type',
  categoria: 'category',
  onde: 'where',
  placa: 'gpu',
  sistema: 'os',
  avancado: 'advanced',
  'avançado': 'advanced',
  ia: 'ai',
  medir: 'measure',
  restaurar: 'restore',
  compacto: 'compact',
  projeto: 'project',
}

/** Values of `--ai`. */
export const LEGACY_AI_VALUES = {
  todas: 'all',
} as const
