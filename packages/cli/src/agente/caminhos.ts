// Onde o agente fica instalado no computador. Tudo na pasta do usuário, sem pedir administrador.
//
//   ~/.specialist-agent/
//     agente/iniciar.mjs        carregador estável (os atalhos apontam para ele)
//     agente/atual.json         a versão em uso (a atualização troca só isto)
//     agente/versoes/x.y.z/     o pacote de cada versão (o mesmo .tgz do npm)
//     agente/icone.*            ícone dos atalhos
//     agente.json               porta, processo e o código secreto da sessão (só o usuário lê)
//     node/                     Node.js oficial, quando o instalador precisou baixar
//     bin/specialist-gerenciador.cmd  comando no terminal (Windows; no Mac e no Linux fica em ~/.local/bin)
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OS } from '@specialist-agent/core/types'

export interface Caminhos {
  home: string
  raiz: string
  agente: string
  carregador: string
  atual: string
  versoes: string
  estado: string
  logs: string
  node: string
  bin: string
  comando: string
}

export function caminhos(os: OS, home: string = process.env.SA_HOME || homedir()): Caminhos {
  const raiz = join(home, '.specialist-agent')
  const agente = join(raiz, 'agente')
  const bin = os === 'win' ? join(raiz, 'bin') : join(home, '.local', 'bin')
  return {
    home,
    raiz,
    agente,
    carregador: join(agente, 'iniciar.mjs'),
    atual: join(agente, 'atual.json'),
    versoes: join(agente, 'versoes'),
    estado: join(raiz, 'agente.json'),
    logs: join(raiz, 'logs'),
    node: join(raiz, 'node'),
    bin,
    comando: join(bin, os === 'win' ? 'specialist-gerenciador.cmd' : 'specialist-gerenciador'),
  }
}

/** O carregador: abre a versão marcada em atual.json. Se ela nem carregar, volta para a anterior. */
export const CARREGADOR = `// Carregador do Specialist Agent: abre a versão marcada em atual.json.
// A atualização troca só o atual.json; os atalhos continuam apontando para este arquivo.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const arquivo = join(aqui, 'atual.json')
const atual = JSON.parse(readFileSync(arquivo, 'utf8'))
const entrada = (v) => pathToFileURL(join(aqui, 'versoes', v, 'dist', 'specialist-agent.mjs')).href
// Volta para a anterior e anota a versão que não subiu: ela não é reinstalada sozinha.
const voltar = (motivo) => {
  const ruins = [...(Array.isArray(atual.ruins) ? atual.ruins : []), atual.versao]
  writeFileSync(arquivo, JSON.stringify({ versao: atual.anterior, ruins }) + '\\n')
  console.error('A versão ' + atual.versao + ' não abriu' + motivo + '. Voltei para a ' + atual.anterior + '.')
  return import(entrada(atual.anterior))
}
const voltavel = atual.anterior && atual.anterior !== atual.versao
// "prova" só existe numa versão recém-trocada, até o agente confirmar que subiu. Só a partida do reinício da
// atualização (SA_PROVA=1) conta como a primeira tentativa: comando, MCP e link que passam por aqui nesse meio
// tempo não gastam a prova. Se a tentativa não confirmou em 2 minutos (travou ou saiu com erro depois de
// carregar), qualquer partida seguinte volta para a anterior.
const provaVelha = typeof atual.prova === 'number' && atual.prova >= 1 && Date.now() - (Number(atual.provaEm) || 0) > 120000
if (voltavel && provaVelha) {
  await voltar(' (não confirmou que subiu)')
} else {
  if (voltavel && atual.prova === 0 && process.env.SA_PROVA === '1') writeFileSync(arquivo, JSON.stringify({ ...atual, prova: 1, provaEm: Date.now() }) + '\\n')
  try {
    await import(entrada(atual.versao))
  } catch (erro) {
    if (!voltavel) throw erro
    await voltar('')
  }
}
`
