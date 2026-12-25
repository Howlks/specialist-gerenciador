// The limits as the person types them, in `install --sandbox` and in `sandbox`, and the words that show them.
import { checkEnv, checkNetwork, splitList, type LimitProblem, type LimitProblemCode, type Limits } from '@specialist-agent/core/sandbox'
import { checkFolders } from '@specialist-agent/core/node/sandbox'
import { flagText, UsageError, type Flags } from '../args.ts'
import { say as tx } from '../lang.ts'
import { protectedPaths } from './ready.ts'

const WHY: Record<LimitProblemCode, () => string> = {
  network: () => tx('escreva host ou host:porta, sem https://, caminho, * ou número de IP', 'write host or host:port, with no https://, path, * or IP number'),
  port: () => tx('a porta vai de 1 a 65535', 'the port goes from 1 to 65535'),
  localhost: () => tx('localhost precisa da porta, como localhost:8188', 'localhost needs the port, like localhost:8188'),
  env: () => tx('não é um nome de variável', 'is not a variable name'),
  reserved: () => tx('essa variável é definida pelo isolamento', 'the sandbox sets this variable'),
  missing: () => tx('essa pasta não existe', 'this folder does not exist'),
  root: () => tx('a raiz do disco abriria tudo', 'the root of the disk would open everything'),
  home: () => tx('abriria a sua pasta de usuário inteira; escolha uma pasta dentro dela', 'would open your whole home folder; choose a folder inside it'),
  protected: () => tx('guarda ajustes ou programas que aplicam estes limites', 'holds settings or programs that apply these limits'),
  system: () => tx('é uma pasta do sistema, usada por outros programas', 'is a system folder, used by other programs'),
  link: () => tx('passa por um link; use o caminho real', 'goes through a link; use the real path'),
  comma: () => tx('o caminho tem vírgula', 'the path has a comma'),
  space: () => tx('o caminho termina com espaço', 'the path ends in a space'),
  socket: () => tx('um programa aberto recebe conexões por este arquivo, e a rede não ficaria fechada', 'a running program takes connections through this file, and the network would not be closed'),
}

export const problemText = (p: LimitProblem): string => `${p.value}: ${WHY[p.code]()}`

/** Reads the three lists and refuses with every problem at once (R5). `exact`: only real paths, for the launcher. */
export function readLimits(flags: Flags, { exact = false }: { exact?: boolean } = {}): Limits {
  const network = splitList(flagText(flags, 'network')).map((x) => x.toLowerCase())
  const env = splitList(flagText(flags, 'env'))
  const { folders, problems } = checkFolders(splitList(flagText(flags, 'folder')), { protect: protectedPaths(), exact })
  const all = [...checkNetwork(network), ...problems, ...checkEnv(env)]
  if (all.length) throw new UsageError([tx('Não dá para usar estes limites:', 'These limits cannot be used:'), ...all.map((p) => '    - ' + problemText(p))].join('\n'))
  return { network, folders, env }
}
