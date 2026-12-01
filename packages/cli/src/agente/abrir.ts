// Open the manager: installs the agent in the home folder if needed, starts the agent and opens the window.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { OS } from '@specialist-agent/core/types'
import { versaoAtual } from '@specialist-agent/gerenciador/agente/atualizacao'
import { lerEstado } from '@specialist-agent/gerenciador/agente/estado'
import { criarSistema } from '@specialist-agent/gerenciador/agente/sistema'
import { cmpVersion } from '@specialist-agent/gerenciador/agente/status'
import { type Caminhos } from './caminhos.ts'
import { PREFIXO_AVISO, type Run, configurar, copiarPacote, lerPreferencias, marcarVersao, pacoteDe, versaoDaPasta } from './instalacao.ts'
import { agenteDoEstado, chamarAgente, desligar, esperarAgente, ligarEmSegundoPlano } from './processo.ts'

export interface Abertura {
  os: OS
  c: Caminhos
  /** dist folder of the package in use (npx, installation or repository). */
  dist: string
  versao: string
  /** Where the window goes after entering (for example /?instalar=a,b). */
  ir: string
  janela: boolean
  /** Without installing (development and tests): runs the agent from this package. */
  semInstalar: boolean
  dizer: (linha: string) => void
  /** Runs the system programs (tests pass a fake one, so the real configuration is not touched). */
  run?: Run
}

export type Resultado = { ok: true; porta: number; instalou: boolean; url: string } | { ok: false; motivo: 'sem-janela' | 'nao-ligou' |'nao-desligou' }

/** Ensures the installation: the first time (or with a newer package via npx), copies this package to the agent folder. */
function garantirInstalacao(o: Abertura): { entrada: string; instalou: boolean; trocou: boolean } {
  const { c } = o
  if (o.semInstalar || versaoDaPasta(o.dist, o.c)) return { entrada: existsSync(c.carregador) && !o.semInstalar ? c.carregador : process.argv[1]!, instalou: false, trocou: false }
  const instalada = existsSync(c.carregador) ? versaoAtual(c.agente) : null
  if (instalada && cmpVersion(o.versao, instalada) <= 0) return { entrada: c.carregador, instalou: false, trocou: false }
  o.dizer(instalada ? `Atualizando o agente de ${instalada} para ${o.versao}...` : 'Instalando o Specialist Agent na sua pasta de usuário (sem administrador)...')
  copiarPacote(pacoteDe(o.dist), c, o.versao)
  marcarVersao(c, o.versao)
  // On a version change, what the user chose before applies (--sem-inicio, --sem-atalho, --sem-protocolo); on the first copy, the default.
  const pref = instalada ? lerPreferencias(c) : null
  const feito = configurar({ os: o.os, c, node: process.execPath, versao: o.versao, distDir: join(c.versoes, o.versao, 'dist'), inicioAutomatico: pref ? pref.inicioAutomatico : true, areaDeTrabalho: pref ? pref.areaDeTrabalho : o.os === 'win', protocolo: pref ? pref.protocolo : true, run: o.run })
  feito.forEach((f) => o.dizer(f.startsWith(PREFIXO_AVISO) ? `  ! ${f.slice(PREFIXO_AVISO.length)}` : `  ✓ ${f}`))
  return { entrada: c.carregador, instalou: !instalada, trocou: !!instalada }
}

export async function abrirGerenciador(o: Abertura): Promise<Resultado> {
  if (!existsSync(join(o.dist, 'interface', 'index.html')) && !versaoDaPasta(o.dist, o.c) && !existsSync(o.c.carregador)) return { ok: false, motivo: 'sem-janela' }
  const { entrada, instalou } = garantirInstalacao(o)
  // Only the process the state names is the agent: another program on the default port does not get the secret code.
  let noAr = await agenteDoEstado(o.c.estado)
  // The running version is older than the installed one (just installed or updated): restarts on the new one.
  if (noAr && !o.semInstalar && cmpVersion(noAr.saude.versao, o.versao) < 0) {
    // If the agent does not stop, it stays on the port: do not pretend the new version was opened.
    if (!(await desligar(noAr))) return { ok: false, motivo: 'nao-desligou' }
    noAr = null
  }
  if (!noAr) {
    ligarEmSegundoPlano(entrada, process.env, o.c.home)
    // The port may not be the default one (taken by another program): the state says which it is.
    noAr = await esperarAgente(o.c.estado)
  }
  if (!noAr) return { ok: false, motivo: 'nao-ligou' }
  const { porta } = noAr
  const url = `http://127.0.0.1:${porta}`
  if (o.janela) {
    // Single-use entry code: the secret code never goes in the URL.
    const r = await fetch(`${url}/api/entrada`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${noAr.token}` }, body: '{}', signal: AbortSignal.timeout(5000) })
    const codigo = r.ok ? ((await r.json()) as { codigo?: string }).codigo : null
    const sistema = criarSistema({ os: o.os, env: process.env, home: o.c.home, lixeiraPropria: join(o.c.raiz, 'lixeira') })
    if (!codigo || !sistema.abrirJanela(`${url}/entrar?c=${codigo}&ir=${encodeURIComponent(o.ir)}`)) o.dizer(`Abra no navegador: ${url}`)
  }
  return { ok: true, porta, instalou, url }
}

/** Install request for the manager (the MCP connector uses it): the window shows the plan and the user confirms. */
export async function pedirAoAgente(c: Caminhos, ids: string[]): Promise<boolean> {
  const ag = await agenteDoEstado(c.estado)
  if (!ag) return false
  try {
    return await chamarAgente(ag, '/api/pedido', { ids })
  } catch {
    return false
  }
}

