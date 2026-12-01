// Roll back, skip a version and the what's new of each update.
//
// - Before each update, the agent stores the version in use of each item (git commit, npm version, pip
//   versions, plugin or program version) and an SA- code of the plan. "Voltar versão" uses this record.
// - "Ignorar a versão X" hides the update warning until a version different from X comes out.
// - The what's new comes from the version notes on GitHub or, for those who update by commit, from the compare link.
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

/** How many previous versions are kept per item. */
export const MAX_ANTERIORES = 5
const MAX_NOTAS = 6000
const COMMIT = /^[0-9a-f]{7,40}$/i
const VERSAO = /^[\w.+-]{1,64}$/
const REPO = /^[\w.-]+\/[\w.-]+$/

export interface VersoesArquivo {
  versao: 1
  /** Per key of the installed thing: from newest to oldest. */
  anteriores: Record<string, PreviousVersion[]>
  /** Per key: the version the user chose to skip. */
  ignoradas: Record<string, string>
}

export const arquivoVersoes = (ctx: Pick<Ctx, 'data'>) => join(ctx.data, 'versoes-anteriores.json')

const repoDe = (e: Entry, m: CatalogItem | null | undefined) => {
  const r = m?.repo && REPO.test(m.repo) ? m.repo : repoFromUrl(e.remote)
  return r && REPO.test(r) ? r : null
}

/** The pip packages of an item ("kokoro>=0.9.4 soundfile" becomes ["kokoro", "soundfile"]). */
export function pacotesPip(pkgs: string | undefined): string[] {
  return String(pkgs || '')
    .split(/\s+/)
    .map((p) => p.replace(/^["']|["']$/g, '').split(/[<>=!~[;]/)[0]!.trim().toLowerCase())
    .filter((p) => /^[a-z0-9][a-z0-9._-]*$/.test(p))
}

/** "uv pip freeze" versions of only the item's packages. */
export function versoesDoFreeze(saida: string, pacotes: string[]): Record<string, string> {
  const quer = new Set(pacotes.map((p) => p.replace(/_/g, '-')))
  const out: Record<string, string> = {}
  for (const linha of saida.split(/\r?\n/)) {
    const m = /^([A-Za-z0-9._-]+)==([\w.+!-]+)$/.exec(linha.trim())
    if (m && quer.has(m[1]!.toLowerCase().replace(/_/g, '-'))) out[m[1]!.toLowerCase()] = m[2]!
  }
  return out
}

/** The version in use of an installed thing, before updating. Returns null when there is nothing to store. */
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
 * The pip mark of a folder: the last change time of each site-packages of its .venv (installing, changing or removing
 * a package touches that folder's list). Without .venv, null.
 */
export function marcaDoPip(pasta: string | null | undefined): string | null {
  if (!pasta) return null
  const marcas = new Set<string>()
  // Windows: .venv/Lib/site-packages; Linux and macOS: .venv/lib/pythonX.Y/site-packages.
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
        // no site-packages in this one: moves on
      }
    }
  }
  return marcas.size ? [...marcas].sort().join('|') : null
}

const pipTexto = (pip: Record<string, string> | undefined) => JSON.stringify(Object.entries(pip || {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

/** Two stored versions are the same when version, commit and pip versions match. */
export const mesmaVersao = (a: Pick<PreviousVersion, 'version' | 'commit' | 'pip'>, b: Pick<PreviousVersion, 'version' | 'commit' | 'pip'>) =>
  a.version === b.version && a.commit === b.commit && pipTexto(a.pip) === pipTexto(b.pip)

/** SA- code of the update plan (the catalog items, in order). */
export const codigoDoPlano = (entries: Entry[]) => {
  const ids = [...new Set(entries.map((e) => e.itemId).filter((x): x is string => !!x))]
  return ids.length ? encodeSetup(ids) : ''
}

export type ComoVolta = 'git' | 'npm' | 'pip' | 'pagina' | null

/** How this thing goes back to the stored version (null = it does not go back on its own nor through a page). */
export function comoVolta(v: PreviousVersion | null | undefined, e: Entry | null | undefined): ComoVolta {
  if (!v || !e || v.key !== e.key) return null
  if ((e.source === 'skill' || e.source === 'folder') && v.commit && e.path) return 'git'
  if (e.source === 'folder' && v.pip) return 'pip'
  if (e.source === 'program' && v.npm && v.version) return 'npm'
  if ((e.source === 'program' || e.source === 'plugin') && v.version && v.repo) return 'pagina'
  return null
}

/** Page of the versions published on GitHub, already filtered by the stored version. */
export const paginaDaVersao = (repo: string, versao: string) => `https://github.com/${repo}/releases?q=${encodeURIComponent(versao)}&expanded=true`

/** Steps of "Voltar versão". Nothing is deleted: git goes back with --keep (refuses if there is a local change). */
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

/** Status with the skipped version: the warning disappears until a version different from the skipped one comes out. */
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
  // The last write failed: what is in memory is not yet on disk and disappears if the agent restarts.
  let naoGravado: { arquivo: string; erro: string } | null = null
  /** Writes everything that is in memory. A write that succeeds also takes what a previous one did not write. */
  const gravar = (): boolean => {
    try {
      writeJson(arquivo, dados)
      naoGravado = null
    } catch (e) {
      naoGravado = { arquivo, erro: (e as NodeJS.ErrnoException).code || (e as Error).message || String(e) }
    }
    return !naoGravado
  }

  /** pip versions in the item folder (the .venv environment that the installer creates). */
  async function pipDe(e: Entry, m: CatalogItem | null | undefined): Promise<Record<string, string> | undefined> {
    if (e.source !== 'folder' || !e.path || !o.exec || !m || (m.i.t !== 'pip' && m.i.t !== 'repo')) return undefined
    const pacotes = pacotesPip(m.i.pkgs)
    if (!pacotes.length) return undefined
    const r = await o.exec.tool('uv', ['pip', 'freeze'], { cwd: e.path, timeout: 30000 }).catch(() => null)
    const v = r && r.code === 0 ? versoesDoFreeze(r.out, pacotes) : {}
    return Object.keys(v).length ? v : undefined
  }

  /** The newest of each item (the stored object itself: it serves to see whether the top changed). */
  function todas(): Record<string, PreviousVersion> {
    const out: Record<string, PreviousVersion> = {}
    for (const [k, l] of Object.entries(dados.anteriores)) if (l[0]) out[k] = l[0]
    return out
  }

  // Things whose version in use is being stored, before the update job enters the queue.
  const emPreparo = new Set<string>()
  // Per key: the stored version whose pip was already read different from the current one, with the .venv mark at that time. While
  // both do not change, pip is not read again (a folder with only pip would go through it on every read).
  const pipDiferente = new Map<string, { topo: PreviousVersion; marca: string }>()

  /**
   * Removes from the top the stored version equal to the one in use: the update changed nothing (failed, was cancelled, the
   * agent closed before it) or the rollback already happened (including one done by the user). Going back to it would change nothing.
   *
   * `entries` may be from a read that started earlier: `desde` are the tops from before it (without it, the current ones) and
   * `vivo` says whether the thing is, or was during the read, in a job. Both rules apply again after each
   * wait, because an update may store a version or finish midway.
   */
  async function conferir(entries: Entry[], byId: Record<string, CatalogItem>, o: { desde?: Record<string, PreviousVersion>; vivo?: (key: string) => boolean } = {}): Promise<boolean> {
    const desde = o.desde || todas()
    let mudou = false
    for (const e of entries) {
      const topo = dados.anteriores[e.key]?.[0]
      // Stays: the one that changed since before the read (the read may be from before it), the one that was just stored for
      // an update that will still enter the queue and the one of a thing in a job.
      const fica = () => dados.anteriores[e.key]?.[0] !== topo || desde[e.key] !== topo || emPreparo.has(e.key) || !!o.vivo?.(e.key)
      if (!topo || fica()) continue
      const m = e.itemId ? byId[e.itemId] : null
      // A different version or commit is already enough: does not even read pip.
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
      // Without the current pip (uv missing or failed), it cannot say it is the same: stays.
      if (!atual || !mesmaVersao(atual, topo) || fica()) continue
      dados.anteriores[e.key]!.shift()
      if (!dados.anteriores[e.key]!.length) delete dados.anteriores[e.key]
      mudou = true
    }
    if (mudou) gravar()
    return mudou
  }

  return {
    /** Before updating: stores the version in use of each thing and returns the plan's SA- code. */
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
        // Right after, the job enters the queue and its things are left out of the check for being in a live job.
        for (const e of entries) emPreparo.delete(e.key)
      }
      return codigo
    },
    /** On each read of what is installed (except the things of a job live during it): the stored one equal to the one in use leaves the list. */
    conferir,
    anterior: (key: string): PreviousVersion | null => dados.anteriores[key]?.[0] || null,
    /** The newest of each item, for the window. */
    todas,
    /** After rolling back: the used version leaves the top of the list. */
    usada(key: string) {
      const l = dados.anteriores[key]
      if (!l?.length) return
      l.shift()
      if (!l.length) delete dados.anteriores[key]
      gravar()
    },
    ignoradas: () => ({ ...dados.ignoradas }),
    /** Without being able to save, the choice does not count and the error goes up: the window does not show a mark that disappears on restart. */
    ignorar(key: string, versao: string | null) {
      const antes = dados.ignoradas[key]
      if (versao) dados.ignoradas[key] = versao
      else delete dados.ignoradas[key]
      if (gravar()) return
      if (antes === undefined) delete dados.ignoradas[key]
      else dados.ignoradas[key] = antes
      throw new Error(`não consegui gravar ${arquivo} (${naoGravado!.erro})`)
    },
    /** The file and the error of the last write, if it failed (the stored versions are only valid until the agent restarts); otherwise null. */
    naoGravado: () => naoGravado,
    recarregar() {
      dados = ler()
    },
  }
}

export type Versoes = ReturnType<typeof criarVersoes>

/** Version note text without dangerous markup: only text, short. */
const limparNotas = (s: string) => s.replace(/\r\n/g, '\n').replace(/<[^>]*>/g, '').trim().slice(0, MAX_NOTAS)

/**
 * What's new of an update. By commit: the GitHub compare link. By version: the Release notes
 * (tag v<version>, then <version>; without a known version, the latest). Without internet or without notes: only the links.
 */
export async function novidades(e: Entry, m: CatalogItem | null | undefined, status: StatusInfo | null | undefined, anterior: PreviousVersion | null, f: FetchLike | undefined, lang: Lang): Promise<Changelog | null> {
  const repo = repoDe(e, m)
  if (!repo) return null
  const para = status?.latest || null
  // With a pending update (the drawer, the job in the queue), the "from" is the version in use: the stored one is from before the last
  // update and would bring what is already installed. After updating (the job finished in the Queue), the "from" is the one stored
  // before it: the version in use is already the new one and the comparison would come out empty.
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
        // no internet: tries the next one and, at the end, returns only the link
      }
    }
  }
  return { repo, from: deVersao, to: versao, title: null, notes: null, url: `https://github.com/${repo}/releases`, compare: null, lang }
}

/**
 * The warning step that opens the update job when the version in use was not saved to disk: a line in the
 * log with the file and the error. The update goes on; the stored version is valid until the agent restarts. Saved: nothing.
 */
export function avisoNaoGravado(falha: { arquivo: string; erro: string } | null, T: { keepVersionWarning: string; keepVersionFailed: (arquivo: string, erro: string) => string }): RunStep[] {
  if (!falha) return []
  return [{ k: 'fn', label: T.keepVersionWarning, lenient: true, run: (log) => (log('! ' + T.keepVersionFailed(falha.arquivo, falha.erro) + '\n'), { ok: true }) }]
}