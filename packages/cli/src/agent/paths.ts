// Where the agent is installed on the computer. Everything in the home folder, without asking for administrator.
//
//   ~/.specialist-agent/
//     agent/start.mjs           stable loader (the shortcuts point to it)
//     agent/current.json        the version in use (an update swaps only this)
//     agent/versions/x.y.z/     the package of each version (the same .tgz as npm)
//     agent/icon.*              shortcut icon
//     agent.json                port, process and the session secret code (only the user reads it)
//     node/                     official Node.js the installer downloads (always, except on musl)
//     bin/specialist-agent.cmd  terminal command (Windows; on Mac and Linux it lives in ~/.local/bin)
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OS } from '@specialist-agent/core/types'
import { BR } from '../lang.ts'

export interface AgentPaths {
  home: string
  root: string
  agent: string
  launcher: string
  current: string
  versions: string
  state: string
  logs: string
  node: string
  bin: string
  command: string
}

export function agentPaths(os: OS, home: string = process.env.SA_HOME || homedir()): AgentPaths {
  const root = join(home, '.specialist-agent')
  const agent = join(root, 'agent')
  const bin = os === 'win' ? join(root, 'bin') : join(home, '.local', 'bin')
  return {
    home,
    root,
    agent,
    launcher: join(agent, 'start.mjs'),
    current: join(agent, 'current.json'),
    versions: join(agent, 'versions'),
    state: join(root, 'agent.json'),
    logs: join(root, 'logs'),
    node: join(root, 'node'),
    bin,
    command: join(bin, os === 'win' ? 'specialist-agent.cmd' : 'specialist-agent'),
  }
}

/**
 * The loader: opens the version marked in current.json. If it does not even load, goes back to the previous one. If current.json
 * cannot be read, uses the last version that started (or, without that hint, the newest installed one) and rewrites the file.
 */
export const LOADER = `// The Specialist Agent loader: opens the version marked in current.json.
// An update swaps only current.json; the shortcuts keep pointing to this file.
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// The messages follow the same language rule as src/lang.ts: SA_LANG, the locale variables, the system, a Brazilian zone.
const pt = (() => {
  const e = process.env
  const asked = e.SA_LANG || e.LC_ALL || e.LC_MESSAGES || e.LANG
  if (asked) return /^pt/i.test(asked)
  const here = Intl.DateTimeFormat().resolvedOptions()
  return /^pt/i.test(here.locale) || ${String(BR)}.test(here.timeZone)
})()
const say = (inPt, inEn) => (pt ? inPt : inEn)
const aqui = dirname(fileURLToPath(import.meta.url))
const arquivo = join(aqui, 'current.json')
const pacote = (v) => join(aqui, 'versions', v, 'dist', 'specialist-agent.mjs')
const entrada = (v) => pathToFileURL(pacote(v)).href
// Grava num temporário, manda para o disco (fsync) e troca de nome: o current.json nunca fica pela metade, nem numa
// queda de energia.
const gravar = (dados) => {
  const tmp = arquivo + '.' + process.pid + '.sa-tmp'
  try {
    const fd = openSync(tmp, 'w')
    try {
      writeFileSync(fd, JSON.stringify(dados) + '\\n')
      fsyncSync(fd)
    } finally {
      closeSync(fd)
    }
    renameSync(tmp, arquivo)
  } catch (erro) {
    rmSync(tmp, { force: true })
    throw erro
  }
  // On Mac and Linux the folder goes to disk too, so the rename survives a power cut. Windows cannot fsync a folder,
  // and a file system that refuses it is ignored: the file is already written.
  if (process.platform !== 'win32') {
    try {
      const pasta = openSync(aqui, 'r')
      try {
        fsyncSync(pasta)
      } finally {
        closeSync(pasta)
      }
    } catch {
      // EINVAL, EISDIR, EPERM...: nothing else to do
    }
  }
}
const ler = () => {
  try {
    const dados = JSON.parse(readFileSync(arquivo, 'utf8'))
    return dados && typeof dados.version === 'string' ? dados : null
  } catch {
    return null
  }
}
// current.json ausente, cortado (queda de energia, disco cheio) ou sem a versão: vale a última versão que subiu (o
// agente anota a sua em ../agent.json ao ligar), se ela ainda está instalada. Uma versão baixada que espera o
// clique de instalar não é aberta por conta própria. Sem essa pista, vale a versão instalada mais nova. A anterior
// é a instalada mais nova abaixo da escolhida, e o arquivo é regravado.
const consertar = () => {
  const partes = (v) => v.split('.').map(Number)
  // Negativo quando a é mais nova que b: ordena da mais nova para a mais velha.
  const ordem = (a, b) => partes(b)[0] - partes(a)[0] || partes(b)[1] - partes(a)[1] || partes(b)[2] - partes(a)[2]
  let instaladas = []
  try {
    instaladas = readdirSync(join(aqui, 'versions')).filter((v) => /^\\d+\\.\\d+\\.\\d+$/.test(v) && existsSync(pacote(v)))
  } catch {
    // sem a pasta das versões: nada instalado
  }
  instaladas.sort(ordem)
  if (!instaladas.length) {
    console.error(say('Não consegui ler ' + arquivo + ' e não achei nenhuma versão instalada. Instale de novo: npx specialist-agent open', 'Could not read ' + arquivo + ' and found no installed version. Install again: npx specialist-agent open'))
    process.exit(1)
  }
  let subiu = null
  try {
    subiu = JSON.parse(readFileSync(join(aqui, '..', 'agent.json'), 'utf8')).version
  } catch {
    // sem o arquivo do agente: ele nunca ligou ou o arquivo não dá para ler
  }
  const versao = instaladas.includes(subiu) ? subiu : instaladas[0]
  const anterior = instaladas.find((v) => ordem(versao, v) < 0)
  const dados = anterior ? { version: versao, previous: anterior } : { version: versao }
  const qual = (versao === subiu ? say('a última versão que subiu', 'the last version that started') : say('a versão instalada mais nova', 'the newest installed version')) + say(', a ', ', ') + versao + '.'
  // Se nem regravar dá (disco ainda cheio, arquivo só de leitura), a versão escolhida abre assim mesmo.
  try {
    gravar(dados)
    console.error(say('Não consegui ler ' + arquivo + '. Regravei o arquivo com ', 'Could not read ' + arquivo + '. Wrote the file again with ') + qual)
  } catch (erro) {
    console.error(say('Não consegui ler ' + arquivo + ' nem regravar (', 'Could not read ' + arquivo + ' or write it again (') + (erro.code || erro.message) + say('). Abri ', '). Opened ') + qual)
  }
  return dados
}
const atual = ler() || consertar()
// Volta para a anterior e anota a versão que não subiu: ela não é reinstalada sozinha.
const voltar = (motivo) => {
  const failed = [...(Array.isArray(atual.failed) ? atual.failed : []), atual.version]
  gravar({ version: atual.previous, failed })
  console.error(say('A versão ' + atual.version + ' não abriu' + motivo + '. Voltei para a ', 'Version ' + atual.version + ' did not open' + motivo + '. Went back to ') + atual.previous + '.')
  return import(entrada(atual.previous))
}
const voltavel = atual.previous && atual.previous !== atual.version
// "proof" só existe numa versão recém-trocada, até o agente confirmar que subiu. Só a partida do reinício da
// atualização (SA_PROOF=1) conta como a primeira tentativa: comando, MCP e link que passam por aqui nesse meio
// tempo não gastam a prova. Se a tentativa não confirmou em 2 minutos (travou ou saiu com erro depois de
// carregar), qualquer partida seguinte volta para a anterior.
const provaVelha = typeof atual.proof === 'number' && atual.proof >= 1 && Date.now() - (Number(atual.proofAt) || 0) > 120000
if (voltavel && provaVelha) {
  await voltar(say(' (não confirmou que subiu)', ' (it did not confirm that it started)'))
} else {
  if (voltavel && atual.proof === 0 && process.env.SA_PROOF === '1') gravar({ ...atual, proof: 1, proofAt: Date.now() })
  try {
    await import(entrada(atual.version))
  } catch (erro) {
    if (!voltavel) throw erro
    await voltar('')
  }
}
`
