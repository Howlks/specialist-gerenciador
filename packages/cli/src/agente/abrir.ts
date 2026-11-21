// Abrir o gerenciador: instala o agente na pasta do usuário se precisar, liga o agente e abre a janela.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { OS } from '@specialist-agent/core/types'
import { versaoAtual } from '@specialist-agent/gerenciador/agente/atualizacao'
import { lerEstado } from '@specialist-agent/gerenciador/agente/estado'
import { criarSistema } from '@specialist-agent/gerenciador/agente/sistema'
import { cmpVersion } from '@specialist-agent/gerenciador/agente/status'
import { type Caminhos } from './caminhos.ts'
import { PREFIXO_AVISO, type Run, configurar, copiarPacote, lerPreferencias, marcarVersao, pacoteDe, versaoDaPasta } from './instalacao.ts'
import { chamarAgente, desligar, esperarNoAr, ligarEmSegundoPlano, portaDoAgente, saude } from './processo.ts'

export interface Abertura {
  os: OS
  c: Caminhos
  /** Pasta dist do pacote em uso (npx, instalação ou repositório). */
  dist: string
  versao: string
  /** Para onde a janela vai depois de entrar (por exemplo /?instalar=a,b). */
  ir: string
  janela: boolean
  /** Sem instalar (desenvolvimento e testes): roda o agente deste pacote. */
  semInstalar: boolean
  dizer: (linha: string) => void
  /** Roda os programas do sistema (testes passam um falso, para não mexer na configuração real). */
  run?: Run
}

export type Resultado = { ok: true; porta: number; instalou: boolean; url: string } | { ok: false; motivo: 'sem-janela' | 'nao-ligou' | 'sem-estado' | 'nao-desligou' }

/** Garante a instalação: na primeira vez (ou com um pacote mais novo pelo npx), copia este pacote para a pasta do agente. */
function garantirInstalacao(o: Abertura): { entrada: string; instalou: boolean; trocou: boolean } {
  const { c } = o
  if (o.semInstalar || versaoDaPasta(o.dist, o.c)) return { entrada: existsSync(c.carregador) && !o.semInstalar ? c.carregador : process.argv[1]!, instalou: false, trocou: false }
  const instalada = existsSync(c.carregador) ? versaoAtual(c.agente) : null
  if (instalada && cmpVersion(o.versao, instalada) <= 0) return { entrada: c.carregador, instalou: false, trocou: false }
  o.dizer(instalada ? `Atualizando o agente de ${instalada} para ${o.versao}...` : 'Instalando o Specialist Agent na sua pasta de usuário (sem administrador)...')
  copiarPacote(pacoteDe(o.dist), c, o.versao)
  marcarVersao(c, o.versao)
  // Na troca de versão vale o que a pessoa escolheu antes (--sem-inicio, --sem-atalho, --sem-protocolo); na primeira cópia, o padrão.
  const pref = instalada ? lerPreferencias(c) : null
  const feito = configurar({ os: o.os, c, node: process.execPath, versao: o.versao, distDir: join(c.versoes, o.versao, 'dist'), inicioAutomatico: pref ? pref.inicioAutomatico : true, areaDeTrabalho: pref ? pref.areaDeTrabalho : o.os === 'win', protocolo: pref ? pref.protocolo : true, run: o.run })
  feito.forEach((f) => o.dizer(f.startsWith(PREFIXO_AVISO) ? `  ! ${f.slice(PREFIXO_AVISO.length)}` : `  ✓ ${f}`))
  return { entrada: c.carregador, instalou: !instalada, trocou: !!instalada }
}

export async function abrirGerenciador(o: Abertura): Promise<Resultado> {
  if (!existsSync(join(o.dist, 'interface', 'index.html')) && !versaoDaPasta(o.dist, o.c) && !existsSync(o.c.carregador)) return { ok: false, motivo: 'sem-janela' }
  const { entrada, instalou } = garantirInstalacao(o)
  const porta = portaDoAgente(o.c.estado)
  let noAr = await saude(porta)
  // A versão ligada é mais velha que a instalada (instalou ou atualizou agora): reinicia na nova.
  if (noAr && !o.semInstalar && cmpVersion(noAr.versao, o.versao) < 0) {
    // Sem o código da sessão, ou se o agente não desliga, ele segue na porta: não finge que abriu a versão nova.
    const est = lerEstado(o.c.estado)
    if (!est || !(await desligar(porta, est.token))) return { ok: false, motivo: 'nao-desligou' }
    noAr = null
  }
  if (!noAr) {
    ligarEmSegundoPlano(entrada, process.env, o.c.home)
    noAr = await esperarNoAr(porta)
  }
  if (!noAr) return { ok: false, motivo: 'nao-ligou' }
  const est = lerEstado(o.c.estado)
  if (!est) return { ok: false, motivo: 'sem-estado' }
  const url = `http://127.0.0.1:${porta}`
  if (o.janela) {
    // Código de entrada de uso único: o código secreto nunca vai na URL.
    const r = await fetch(`${url}/api/entrada`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${est.token}` }, body: '{}', signal: AbortSignal.timeout(5000) })
    const codigo = r.ok ? ((await r.json()) as { codigo?: string }).codigo : null
    const sistema = criarSistema({ os: o.os, env: process.env, home: o.c.home, lixeiraPropria: join(o.c.raiz, 'lixeira') })
    if (!codigo || !sistema.abrirJanela(`${url}/entrar?c=${codigo}&ir=${encodeURIComponent(o.ir)}`)) o.dizer(`Abra no navegador: ${url}`)
  }
  return { ok: true, porta, instalou, url }
}

/** Pedido de instalação para o gerenciador (o conector MCP usa): a janela mostra o plano e a pessoa confirma. */
export async function pedirAoAgente(c: Caminhos, ids: string[]): Promise<boolean> {
  const porta = portaDoAgente(c.estado)
  const est = lerEstado(c.estado)
  if (!est || !(await saude(porta))) return false
  try {
    return await chamarAgente(porta, est.token, '/api/pedido', { ids })
  } catch {
    return false
  }
}

