// Voltar versão, ignorar uma versão e as novidades de cada atualização.
//
// - Antes de cada atualização, o agente guarda a versão em uso de cada item (commit do git, versão do npm, versões
//   do pip, versão do plugin ou do programa) e um código SA- do plano. "Voltar versão" usa esse registro.
// - "Ignorar a versão X" esconde o aviso de atualização até sair uma versão diferente de X.
// - As novidades vêm das notas da versão no GitHub ou, para quem atualiza por commit, do link de comparação.
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { encodeSetup } from '@specialist-agent/core/codes'
import type { CatalogItem } from '../shared/catalog.ts'
import type { Changelog, Entry, Lang, PreviousVersion, StatusInfo } from '../shared/types.ts'
import type { FetchLike } from './catalog.ts'
import type { Ctx } from './env.ts'
import type { ExecLike } from './exec.ts'
import { readJson, realPath, repoFromUrl, writeJson } from './files.ts'
import type { RunStep } from './jobs.ts'

/** Quantas versões anteriores ficam guardadas por item. */
export const MAX_ANTERIORES = 5
const MAX_NOTAS = 6000
const COMMIT = /^[0-9a-f]{7,40}$/i
const VERSAO = /^[\w.+-]{1,64}$/
const REPO = /^[\w.-]+\/[\w.-]+$/

export interface VersoesArquivo {
  versao: 1
  /** Por chave da coisa instalada: da mais nova para a mais velha. */
  anteriores: Record<string, PreviousVersion[]>
  /** Por chave: a versão que a pessoa mandou ignorar. */
  ignoradas: Record<string, string>
}

export const arquivoVersoes = (ctx: Pick<Ctx, 'data'>) => join(ctx.data, 'versoes-anteriores.json')

const repoDe = (e: Entry, m: CatalogItem | null | undefined) => {
  const r = m?.repo && REPO.test(m.repo) ? m.repo : repoFromUrl(e.remote)
  return r && REPO.test(r) ? r : null
}

/** Os pacotes do pip de um item ("kokoro>=0.9.4 soundfile" vira ["kokoro", "soundfile"]). */
export function pacotesPip(pkgs: string | undefined): string[] {
  return String(pkgs || '')
    .split(/\s+/)
    .map((p) => p.replace(/^["']|["']$/g, '').split(/[<>=!~[;]/)[0]!.trim().toLowerCase())
    .filter((p) => /^[a-z0-9][a-z0-9._-]*$/.test(p))
}

/** Versões do "uv pip freeze" só dos pacotes do item. */
export function versoesDoFreeze(saida: string, pacotes: string[]): Record<string, string> {
  const quer = new Set(pacotes.map((p) => p.replace(/_/g, '-')))
  const out: Record<string, string> = {}
  for (const linha of saida.split(/\r?\n/)) {
    const m = /^([A-Za-z0-9._-]+)==([\w.+!-]+)$/.exec(linha.trim())
    if (m && quer.has(m[1]!.toLowerCase().replace(/_/g, '-'))) out[m[1]!.toLowerCase()] = m[2]!
  }
  return out
}

/** A versão em uso de uma coisa instalada, antes de atualizar. Devolve null quando não há o que guardar. */
export function capturar(e: Entry, m: CatalogItem | null | undefined, extra: { pip?: Record<string, string>; codigo: string; agora?: Date }): PreviousVersion | null {
  const commit = e.commit && COMMIT.test(e.commit) ? e.commit : null
  const version = e.version && e.version !== 'latest' && VERSAO.test(e.version) ? e.version : null
  const pip = extra.pip && Object.keys(extra.pip).length ? extra.pip : undefined
  if (!commit && !version && !pip) return null
  return {
    key: e.key,
    itemId: e.itemId,
    name: e.name,
    source: e.source,
    version,
    commit,
    npm: e.npm || null,
    pip,
    repo: repoDe(e, m),
    at: (extra.agora || new Date()).toISOString(),
    code: extra.codigo,
  }
}

/**
 * A marca do pip de uma pasta: a hora da última mudança de cada site-packages do .venv dela (instalar, trocar ou tirar
 * um pacote mexe na lista dessa pasta). Sem .venv, null.
 */
export function marcaDoPip(pasta: string | null | undefined): string | null {
  if (!pasta) return null
  const marcas = new Set<string>()
  // Windows: .venv/Lib/site-packages; Linux e macOS: .venv/lib/pythonX.Y/site-packages.
  for (const lib of ['Lib', 'lib']) {
    const dir = join(pasta, '.venv', lib)
    let nomes: string[]
    try {
      nomes = readdirSync(dir)
    } catch {
      continue
    }
    for (const n of nomes) {
      const sp = n.toLowerCase() === 'site-packages' ? join(dir, n) : /^python/i.test(n) ? join(dir, n, 'site-packages') : null
      if (!sp) continue
      try {
        marcas.add(`${n}:${statSync(sp).mtimeMs}`)
      } catch {
        // sem site-packages nesta: segue
      }
    }
  }
  return marcas.size ? [...marcas].sort().join('|') : null
}

const pipTexto = (pip: Record<string, string> | undefined) => JSON.stringify(Object.entries(pip || {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

/** Duas versões guardadas são a mesma quando batem versão, commit e as versões do pip. */
export const mesmaVersao = (a: Pick<PreviousVersion, 'version' | 'commit' | 'pip'>, b: Pick<PreviousVersion, 'version' | 'commit' | 'pip'>) =>
  a.version === b.version && a.commit === b.commit && pipTexto(a.pip) === pipTexto(b.pip)

/** Código SA- do plano de atualização (os itens do catálogo, na ordem). */
export const codigoDoPlano = (entries: Entry[]) => {
  const ids = [...new Set(entries.map((e) => e.itemId).filter((x): x is string => !!x))]
  return ids.length ? encodeSetup(ids) : ''
}

export type ComoVolta = 'git' | 'npm' | 'pip' | 'pagina' | null

/** Como esta coisa volta para a versão guardada (null = não volta sozinha nem por página). */
export function comoVolta(v: PreviousVersion | null | undefined, e: Entry | null | undefined): ComoVolta {
  if (!v || !e || v.key !== e.key) return null
  if ((e.source === 'skill' || e.source === 'folder') && v.commit && e.path) return 'git'
  if (e.source === 'folder' && v.pip) return 'pip'
  if (e.source === 'program' && v.npm && v.version) return 'npm'
  if ((e.source === 'program' || e.source === 'plugin') && v.version && v.repo) return 'pagina'
  return null
}

/** Página das versões publicadas no GitHub, já filtrada pela versão guardada. */
export const paginaDaVersao = (repo: string, versao: string) => `https://github.com/${repo}/releases?q=${encodeURIComponent(versao)}&expanded=true`

/** Passos de "Voltar versão". Nada é apagado: o git volta com --keep (recusa se houver mudança local). */
export function passosVoltar(v: PreviousVersion, e: Entry, T: { rollback: (x: string) => string; rollbackPage: (x: string, v: string) => string }): RunStep[] {
  const como = comoVolta(v, e)
  const header: RunStep = { k: 'header', key: e.key, label: e.name }
  const alvo = v.version || v.commit?.slice(0, 7) || ''
  if (como === 'git') {
    const pasta = e.source === 'skill' ? realPath(e.path || '') : e.path || ''
    const passos: RunStep[] = [header, { k: 'exec', file: 'git', args: ['-C', pasta, 'reset', '--keep', v.commit!], label: T.rollback(e.name) }]
    if (v.pip) passos.push(passoPip(v.pip, pasta, T.rollback(e.name)))
    return passos
  }
  if (como === 'pip') return [header, passoPip(v.pip!, e.path || '', T.rollback(e.name))]
  if (como === 'npm') return [header, { k: 'exec', file: 'npm', args: ['install', '-g', `${v.npm}@${v.version}`], label: T.rollback(e.name) }]
  if (como === 'pagina') return [header, { k: 'open', url: paginaDaVersao(v.repo!, alvo), label: T.rollbackPage(e.name, alvo) }]
  return []
}

function passoPip(pip: Record<string, string>, cwd: string, label: string): RunStep {
  const lista = Object.entries(pip)
    .filter(([p, ver]) => /^[a-z0-9][a-z0-9._-]*$/.test(p) && /^[\w.+!-]+$/.test(ver))
    .map(([p, ver]) => `"${p}==${ver}"`)
    .join(' ')
  return { k: 'shell', cmd: `uv pip install --torch-backend=auto ${lista}`, cwd, label }
}

/** Status com a versão ignorada: o aviso some até sair uma versão diferente da ignorada. */
export function comIgnoradas(statuses: Record<string, StatusInfo>, ignoradas: Record<string, string>): Record<string, StatusInfo> {
  const out: Record<string, StatusInfo> = {}
  for (const [k, s] of Object.entries(statuses)) {
    const ig = ignoradas[k]
    out[k] = ig && s.status === 'atualizar' && s.latest === ig ? { ...s, status: 'atualizado', ignored: ig } : s
  }
  return out
}

export function criarVersoes(o: { ctx: Pick<Ctx, 'data'>; exec?: Pick<ExecLike, 'tool'>; fetch?: FetchLike; agora?: () => Date }) {
  const arquivo = arquivoVersoes(o.ctx)
  const ler = (): VersoesArquivo => {
    const d = readJson<Partial<VersoesArquivo> | null>(arquivo, null)
    return { versao: 1, anteriores: d?.anteriores || {}, ignoradas: d?.ignoradas || {} }
  }
  let dados = ler()
  // A última gravação falhou: o que está na memória ainda não está no disco e some se o agente reiniciar.
  let naoGravado: { arquivo: string; erro: string } | null = null
  /** Grava tudo o que está na memória. Uma gravação que dá certo leva também o que uma anterior não gravou. */
  const gravar = (): boolean => {
    try {
      writeJson(arquivo, dados)
      naoGravado = null
    } catch (e) {
      naoGravado = { arquivo, erro: (e as NodeJS.ErrnoException).code || (e as Error).message || String(e) }
    }
    return !naoGravado
  }

  /** Versões do pip na pasta do item (o ambiente .venv que o instalador cria). */
  async function pipDe(e: Entry, m: CatalogItem | null | undefined): Promise<Record<string, string> | undefined> {
    if (e.source !== 'folder' || !e.path || !o.exec || !m || (m.i.t !== 'pip' && m.i.t !== 'repo')) return undefined
    const pacotes = pacotesPip(m.i.pkgs)
    if (!pacotes.length) return undefined
    const r = await o.exec.tool('uv', ['pip', 'freeze'], { cwd: e.path, timeout: 30000 }).catch(() => null)
    const v = r && r.code === 0 ? versoesDoFreeze(r.out, pacotes) : {}
    return Object.keys(v).length ? v : undefined
  }

  /** A mais nova de cada item (o próprio objeto guardado: serve para ver se o topo mudou). */
  function todas(): Record<string, PreviousVersion> {
    const out: Record<string, PreviousVersion> = {}
    for (const [k, l] of Object.entries(dados.anteriores)) if (l[0]) out[k] = l[0]
    return out
  }

  // Coisas com a versão em uso sendo guardada, antes de a tarefa de atualizar entrar na fila.
  const emPreparo = new Set<string>()
  // Por chave: a versão guardada cujo pip já foi lido diferente do de agora, com a marca do .venv nessa hora. Enquanto
  // os dois não mudam, o pip não é lido de novo (a pasta só com pip passaria por ele em toda leitura).
  const pipDiferente = new Map<string, { topo: PreviousVersion; marca: string }>()

  /**
   * Tira do topo a versão guardada igual à que está em uso: a atualização não mudou nada (falhou, foi cancelada, o
   * agente fechou antes dela) ou a volta já aconteceu (inclusive a feita pela pessoa). Voltar para ela não mudaria nada.
   *
   * `entries` pode ser de uma leitura que começou antes: `desde` são os topos de antes dela (sem ele, os de agora) e
   * `vivo` diz se a coisa está, ou esteve durante a leitura, numa tarefa. As duas regras valem de novo depois de cada
   * espera, porque uma atualização pode guardar uma versão ou terminar no meio.
   */
  async function conferir(entries: Entry[], byId: Record<string, CatalogItem>, o: { desde?: Record<string, PreviousVersion>; vivo?: (key: string) => boolean } = {}): Promise<boolean> {
    const desde = o.desde || todas()
    let mudou = false
    for (const e of entries) {
      const topo = dados.anteriores[e.key]?.[0]
      // Fica: a que mudou desde antes da leitura (a leitura pode ser de antes dela), a que acabou de ser guardada para
      // uma atualização que ainda vai entrar na fila e a de uma coisa numa tarefa.
      const fica = () => dados.anteriores[e.key]?.[0] !== topo || desde[e.key] !== topo || emPreparo.has(e.key) || !!o.vivo?.(e.key)
      if (!topo || fica()) continue
      const m = e.itemId ? byId[e.itemId] : null
      // Versão ou commit diferentes já bastam: nem lê o pip.
      const semPip = capturar(e, m, { codigo: '' })
      if ((semPip?.version ?? null) !== topo.version || (semPip?.commit ?? null) !== topo.commit) continue
      let pip: Record<string, string> | undefined
      if (topo.pip) {
        const marca = marcaDoPip(e.path)
        const visto = pipDiferente.get(e.key)
        if (marca && visto && visto.topo === topo && visto.marca === marca) continue
        pip = await pipDe(e, m)
        if (marca && pip && !mesmaVersao({ ...topo, pip }, topo)) pipDiferente.set(e.key, { topo, marca })
      }
      const atual = capturar(e, m, { pip, codigo: '' })
      // Sem o pip de agora (uv ausente ou falhou), não dá para dizer que é a mesma: fica.
      if (!atual || !mesmaVersao(atual, topo) || fica()) continue
      dados.anteriores[e.key]!.shift()
      if (!dados.anteriores[e.key]!.length) delete dados.anteriores[e.key]
      mudou = true
    }
    if (mudou) gravar()
    return mudou
  }

  return {
    /** Antes de atualizar: guarda a versão em uso de cada coisa e devolve o código SA- do plano. */
    async antesDeAtualizar(entries: Entry[], byId: Record<string, CatalogItem>): Promise<string> {
      const codigo = codigoDoPlano(entries)
      for (const e of entries) emPreparo.add(e.key)
      try {
        for (const e of entries) {
          const m = e.itemId ? byId[e.itemId] : null
          const v = capturar(e, m, { pip: await pipDe(e, m), codigo, agora: o.agora?.() })
          if (!v) continue
          const lista = (dados.anteriores[e.key] || []).filter((x) => !mesmaVersao(x, v))
          dados.anteriores[e.key] = [v, ...lista].slice(0, MAX_ANTERIORES)
        }
        gravar()
      } finally {
        // Logo depois, a tarefa entra na fila e as coisas dela ficam de fora da conferência por estarem numa tarefa viva.
        for (const e of entries) emPreparo.delete(e.key)
      }
      return codigo
    },
    /** A cada leitura do que está instalado (fora das coisas de uma tarefa viva durante ela): a guardada igual à em uso sai da lista. */
    conferir,
    anterior: (key: string): PreviousVersion | null => dados.anteriores[key]?.[0] || null,
    /** A mais nova de cada item, para a janela. */
    todas,
    /** Depois de voltar: a versão usada sai do topo da lista. */
    usada(key: string) {
      const l = dados.anteriores[key]
      if (!l?.length) return
      l.shift()
      if (!l.length) delete dados.anteriores[key]
      gravar()
    },
    ignoradas: () => ({ ...dados.ignoradas }),
    /** Sem conseguir gravar, a escolha não vale e o erro sobe: a janela não mostra uma marca que some ao reiniciar. */
    ignorar(key: string, versao: string | null) {
      const antes = dados.ignoradas[key]
      if (versao) dados.ignoradas[key] = versao
      else delete dados.ignoradas[key]
      if (gravar()) return
      if (antes === undefined) delete dados.ignoradas[key]
      else dados.ignoradas[key] = antes
      throw new Error(`não consegui gravar ${arquivo} (${naoGravado!.erro})`)
    },
    /** O arquivo e o erro da última gravação, se ela falhou (as versões guardadas valem só até o agente reiniciar); senão null. */
    naoGravado: () => naoGravado,
    recarregar() {
      dados = ler()
    },
  }
}

export type Versoes = ReturnType<typeof criarVersoes>

/** Texto da nota da versão sem marcação perigosa: só texto, curto. */
const limparNotas = (s: string) => s.replace(/\r\n/g, '\n').replace(/<[^>]*>/g, '').trim().slice(0, MAX_NOTAS)

/**
 * Novidades de uma atualização. Por commit: o link de comparação do GitHub. Por versão: as notas da Release
 * (tag v<versão>, depois <versão>; sem versão conhecida, a última). Sem internet ou sem notas: só os links.
 */
export async function novidades(e: Entry, m: CatalogItem | null | undefined, status: StatusInfo | null | undefined, anterior: PreviousVersion | null, f: FetchLike | undefined, lang: Lang): Promise<Changelog | null> {
  const repo = repoDe(e, m)
  if (!repo) return null
  const para = status?.latest || null
  // Com atualização pendente (a gaveta, a tarefa na fila), o "de" é a versão em uso: a guardada é de antes da última
  // atualização e traria o que já está instalado. Depois de atualizar (a tarefa terminada na Fila), o "de" é a guardada
  // antes dela: a versão em uso já é a nova e a comparação sairia vazia.
  const jaNaUltima = !!para && ((!!e.commit && e.commit.toLowerCase().startsWith(para.toLowerCase())) || (!!e.version && e.version.replace(/^v/, '') === para.replace(/^v/, '')))
  const pendente = status?.status === 'atualizar' && !jaNaUltima
  const ordem = <T>(emUso: T, guardada: T) => (pendente ? [emUso, guardada] : [guardada, emUso])
  const de = ordem(e.commit, anterior?.commit).find((c) => !!c && COMMIT.test(c)) || null
  const deVersao = ordem(e.version, anterior?.version).find((v) => !!v) || null
  const porCommit = !!de && COMMIT.test(de) && (!para || COMMIT.test(para))
  if (porCommit) {
    return { repo, from: de!.slice(0, 7), to: para, title: null, notes: null, url: null, compare: `https://github.com/${repo}/compare/${de}...${para || 'HEAD'}`, lang }
  }
  const versao = para && VERSAO.test(para) ? para : null
  const base = `https://api.github.com/repos/${repo}/releases`
  const tentativas = versao ? [`${base}/tags/v${encodeURIComponent(versao.replace(/^v/, ''))}`, `${base}/tags/${encodeURIComponent(versao)}`] : [`${base}/latest`]
  if (f) {
    for (const url of tentativas) {
      try {
        const r = await f(url, { signal: AbortSignal.timeout(8000) })
        if (!r.ok) continue
        const j = (await r.json()) as { name?: string; tag_name?: string; body?: string; html_url?: string }
        const link = typeof j.html_url === 'string' && j.html_url.startsWith(`https://github.com/${repo}/`) ? j.html_url : `https://github.com/${repo}/releases`
        return { repo, from: deVersao, to: versao || j.tag_name || null, title: String(j.name || j.tag_name || '').slice(0, 200) || null, notes: j.body ? limparNotas(String(j.body)) : null, url: link, compare: null, lang }
      } catch {
        // sem internet: tenta o próximo e, no fim, devolve só o link
      }
    }
  }
  return { repo, from: deVersao, to: versao, title: null, notes: null, url: `https://github.com/${repo}/releases`, compare: null, lang }
}

/**
 * O passo de aviso que abre a tarefa de atualizar quando a versão em uso não ficou gravada no disco: uma linha no
 * log com o arquivo e o erro. A atualização segue; a versão guardada vale até o agente reiniciar. Gravou: nada.
 */
export function avisoNaoGravado(falha: { arquivo: string; erro: string } | null, T: { keepVersionWarning: string; keepVersionFailed: (arquivo: string, erro: string) => string }): RunStep[] {
  if (!falha) return []
  return [{ k: 'fn', label: T.keepVersionWarning, lenient: true, run: (log) => (log('! ' + T.keepVersionFailed(falha.arquivo, falha.erro) + '\n'), { ok: true }) }]
}