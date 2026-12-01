// Plano de instalação: a lista de passos de cada item, os pré-requisitos e os avisos.
// Não executa nada: o terminal e o app recebem o plano e rodam do jeito deles.
import { isNew, securityLevel } from './catalog.ts'
import { OS_NAMES, torchFor, verdict } from './hardware.ts'
import { neededPrereqs, prereqSteps, PRE_LABELS, type PrereqTexts } from './prereqs.ts'
import { resolveDeps } from './resolve.ts'
import type { Catalog, CatalogIndex, CatalogItem, InstallSpec, OS, PC, Step } from './types.ts'

export const BASE_DIR_NAME = 'SpecialistAgent'
const CLI = 'specialist-agent'
const MKT_RE = /^claude plugin marketplace add /

/** Junta pedaços de caminho. O terminal e o app passam o join do node:path. */
export type JoinPath = (...parts: string[]) => string
const joinSimples: JoinPath = (...parts) => parts.join('/').replace(/\/{2,}/g, '/')

/** 0 = não é "marketplace add"; 1 = primeira vez (erro é tolerado); 2 = repetido nesta sessão, pula. */
export function marketplaceState(cmd: string, seen: Set<string>): 0 | 1 | 2 {
  if (!MKT_RE.test(cmd)) return 0
  if (seen.has(cmd)) return 2
  seen.add(cmd)
  return 1
}

/** Abrir página, só mensagem, ou clonar e seguir o README contam como passo manual. */
export function isManual(i: InstallSpec): boolean {
  return i.t === 'open' || i.t === 'info' || (i.t === 'repo' && !(i.all && i.all.length) && !i.pipLocal && !!(i.msg || i.msgWin || i.msgMac))
}

export const runText = (m: Pick<CatalogItem, 'run'>, torch: string) => String(m.run || '').replace(/\{TORCH\}/g, torch)
export const hasTorch = (m: Pick<CatalogItem, 'i' | 'run'>) => /\{TORCH\}/.test(JSON.stringify(m.i) + (m.run || ''))

/** No Windows os comandos rodam no cmd, que não entende aspas simples. */
export const cmdQuotes = (cmd: string) => cmd.replace(/'([^'"]*)'/g, '"$1"')

/** No Windows, conector MCP que roda com npx precisa do "cmd /c" na frente (recomendação do Claude Code). */
export const winMcp = (cmd: string) => cmd.replace(/^(claude mcp add\b.*?\s--\s+)(npx\s)/, '$1cmd /c $2')

/** Textos dos passos. O app troca por outro idioma (ctx.tx). */
export const TXT = {
  noOs: (os: OS) => 'sem versão para ' + OS_NAMES[os],
  noCmd: (os: OS) => 'sem comando de instalação para ' + OS_NAMES[os],
  linuxBrew: (name: string, line: string) => `No Linux, instale o ${name} pelo gerenciador de pacotes da sua distribuição. No Mac o comando é: ${line}`,
  opened: (name: string) => `Abri a página do ${name}. `,
  openHint: 'Baixe e instale por lá.',
}
export type PlanTexts = typeof TXT

export interface StepContext {
  os: OS
  base: string
  home: string
  torch: string
  seen: Set<string>
  has?: (cmd: string) => boolean
  tx?: Partial<PlanTexts>
  join?: JoinPath
}

export type ItemStatus = 'install' | 'manual' | 'skip'

export interface ItemPlan {
  status: ItemStatus
  steps: Step[]
  reason?: string
}

/** Passos de um item para o sistema escolhido. */
export function itemSteps(m: CatalogItem, ctx: StepContext): ItemPlan {
  const { os, base, home, torch, seen } = ctx
  const T = { ...TXT, ...(ctx.tx || {}) }
  const has = ctx.has || (() => false)
  const join = ctx.join || joinSimples
  const i = m.i
  const steps: Step[] = []
  if (!m.os[os]) return { status: 'skip', reason: T.noOs(os), steps }
  const shell = (cmd: string, cwd: string) => {
    const k = marketplaceState(cmd, seen)
    if (k === 2) return
    steps.push({ type: 'shell', cmd: os === 'win' ? cmdQuotes(winMcp(cmd)) : cmd, cwd, lenient: k === 1 })
  }
  const uvVenv = (cwd: string): Step => ({ type: 'exec', file: 'uv', args: ['venv', '--python', '3.11', '--allow-existing'], cwd })
  switch (i.t) {
    case 'cmd':
      ;(i.c || []).forEach((cmd) => shell(cmd, base))
      break
    case 'one': {
      const line = os === 'win' ? i.win : i.mac
      if (!line) return { status: 'skip', reason: T.noCmd(os), steps }
      if (os === 'linux' && /^brew\s/.test(line) && !has('brew')) {
        steps.push({ type: 'msg', text: T.linuxBrew(m.name, line) })
        return { status: 'manual', steps }
      }
      steps.push(
        os === 'win'
          ? { type: 'exec', file: 'powershell', args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', line], cwd: base }
          : { type: 'exec', file: 'bash', args: ['-c', line], cwd: base },
      )
      break
    }
    case 'open': {
      const url = os === 'win' ? i.win || i.mac : i.mac || i.win
      if (url) steps.push({ type: 'open', url })
      steps.push({ type: 'msg', text: (url ? T.opened(m.name) : '') + (i.msg || T.openHint) })
      break
    }
    case 'info':
      steps.push({ type: 'msg', text: i.msg || '' })
      break
    case 'pip': {
      const dir = join(base, i.dir!)
      steps.push({ type: 'mkdir', path: dir }, uvVenv(dir))
      steps.push({ type: 'shell', cmd: (os === 'win' ? cmdQuotes : String)('uv pip install --torch-backend=auto ' + i.pkgs), cwd: dir })
      break
    }
    case 'repo': {
      const dir = join(base, i.dir!)
      steps.push({ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url!, i.dir!], cwd: base, unlessExists: dir, cloneOf: i.url! })
      if (i.venv) steps.push(uvVenv(dir))
      if (i.pipLocal) steps.push({ type: 'exec', file: 'uv', args: ['pip', 'install', '--torch-backend=auto', '.'], cwd: dir })
      for (const cmd of i.all || []) shell(cmd.replace(/\{TORCH\}/g, torch), dir)
      const msg = os === 'win' ? i.msgWin || i.msg : i.msgMac || i.msg
      if (msg) steps.push({ type: 'msg', text: msg })
      break
    }
    case 'skilldir': {
      const dest = join(home, '.claude', 'skills', i.dir!)
      steps.push({ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url!, dest], cwd: base, unlessExists: dest, cloneOf: i.url! })
      break
    }
  }
  return { status: isManual(i) ? 'manual' : 'install', steps }
}

const names = (list: { name: string }[]) => list.map((x) => x.name).join(', ')
const reason = (d: string) => d.replace(/\.$/, '').replace(/^./, (ch) => ch.toLowerCase())

export interface PlannedItem extends ItemPlan {
  m: CatalogItem
  /** Quem puxou esta dependência (null quando a pessoa escolheu). */
  why: CatalogItem | null
}

/**
 * Tipo de aviso do plano: risco na análise de segurança, não roda no PC, no limite, não sei se roda,
 * modelos grandes, projeto novo e versão do PyTorch.
 */
export type PlanNoticeKind = 'risco' | 'no' | 'slow' | 'none' | 'models' | 'new' | 'torch'

export interface PlanNotice {
  k: PlanNoticeKind
  /** Os itens do aviso; `d` é o motivo do veredito (só em `no` e `slow`). */
  items: { m: CatalogItem; d?: string }[]
}

/**
 * Os avisos do plano, sem texto: o terminal mostra com `planWarnings` e o gerenciador, no idioma da janela.
 * Só olham os itens não pulados.
 */
export function planNotices(items: readonly Pick<PlannedItem, 'm' | 'status'>[], cat: Pick<Catalog, 'limiteEstrelas'>, index: Pick<CatalogIndex, 'byId'>, { pc }: { pc: Partial<PC> | null; torch: string }): PlanNotice[] {
  const out: PlanNotice[] = []
  const add = (k: PlanNoticeKind, list: PlanNotice['items']) => {
    if (list.length) out.push({ k, items: list })
  }
  const active = items.filter((it) => it.status !== 'skip').map((it) => it.m)
  add('risco', active.filter((m) => securityLevel(m) === 'risco').map((m) => ({ m })))
  if (pc) {
    const judged = active.filter((m) => m.env.includes('app') || m.req.from).map((m) => ({ m, v: verdict(m, pc, index.byId) }))
    const pick = (k: string) => judged.filter((x) => x.v.k === k)
    add('no', pick('no').map((x) => ({ m: x.m, d: reason(x.v.d) })))
    add('slow', pick('slow').map((x) => ({ m: x.m, d: reason(x.v.t) })))
    add('none', pick('none').map((x) => ({ m: x.m })))
  }
  add('models', active.filter((m) => m.models).map((m) => ({ m })))
  add('new', active.filter((m) => isNew(m, cat)).map((m) => ({ m })))
  add('torch', active.filter(hasTorch).map((m) => ({ m })))
  return out
}

/** Avisos do plano em português, para o terminal. */
export function planWarnings(items: readonly Pick<PlannedItem, 'm' | 'status'>[], cat: Pick<Catalog, 'limiteEstrelas'>, index: Pick<CatalogIndex, 'byId'>, opts: { pc: Partial<PC> | null; torch: string }): string[] {
  return planNotices(items, cat, index, opts).map((n) => noticeText(n, cat, opts.torch))
}

function noticeText({ k, items }: PlanNotice, cat: Pick<Catalog, 'limiteEstrelas'>, torch: string): string {
  const list = names(items.map((x) => x.m))
  const withWhy = items.map((x) => `${x.m.name} (${x.d})`).join(', ')
  switch (k) {
    case 'risco':
      return `A análise de segurança achou risco em: ${list}. Leia os alertas do item antes de instalar.`
    case 'no':
      return `Não rodam bem no seu PC: ${withWhy}. Dá para instalar, mas vai falhar ou ficar muito lento.`
    case 'slow':
      return `No limite no seu PC: ${withWhy}.`
    case 'none':
      return `Não sei se rodam no seu PC: ${list}. Veja com: ${CLI} pc`
    case 'models':
      return `Baixam modelos de IA de vários GB na primeira vez: ${list}. Deixe espaço livre no disco.`
    case 'new':
      return `Projetos novos, com menos de ${cat.limiteEstrelas} estrelas: ${list}. Confira o código antes de instalar.`
    case 'torch':
      return `Programas com PyTorch vão usar a versão ${torch === 'cuda' ? 'para placa NVIDIA (cuda)' : 'para processador (cpu)'}.`
  }
}

export interface PlanOptions {
  os: OS
  /** Pasta onde os programas ficam (ex.: ~/SpecialistAgent). */
  base: string
  /** Pasta do usuário (as skills vão em ~/.claude/skills). */
  home: string
  pc?: Partial<PC> | null
  has?: (cmd: string) => boolean
  /** true = tem, false = falta, null = não sei checar. */
  hasPrereq?: (id: string) => boolean | null
  isRoot?: boolean
  tx?: Partial<PlanTexts>
  prereqTx?: Partial<PrereqTexts>
  localize?: (m: CatalogItem) => CatalogItem
  join?: JoinPath
}

export interface PrereqStatus {
  id: string
  label: string
  found: boolean | null
}

export interface Plan {
  os: OS
  base: string
  home: string
  torch: string
  items: PlannedItem[]
  prereqs: PrereqStatus[]
  prereqSteps: Step[]
  /** Os avisos sem texto, para quem mostra em outro idioma. */
  notices: PlanNotice[]
  warnings: string[]
  installsClaude: boolean
  hasPrereq: (id: string) => boolean | null
  labels: Record<string, string>
}

/** Monta o plano completo. opts.has e opts.hasPrereq checam o computador (nos testes são falsos). */
export function buildPlan(requested: readonly string[], cat: Catalog, index: CatalogIndex, opts: PlanOptions): Plan {
  const { os, pc = null, base, home } = opts
  const has = opts.has || (() => false)
  const hasPrereq = opts.hasPrereq || (() => null)
  const { ids, why } = resolveDeps(requested, index.byId)
  const torch = torchFor(os, pc)
  const seen = new Set<string>()
  const items: PlannedItem[] = ids
    .map((id) => index.byId[id]!)
    .map((m) => ({
      m,
      why: why[m.id] ? index.byId[why[m.id]!]! : null,
      ...itemSteps(opts.localize ? opts.localize(m) : m, { os, base, home, torch, seen, has, tx: opts.tx, join: opts.join }),
    }))
  const labels: Record<string, string> = { ...PRE_LABELS, ...cat.prerequisitos }
  // Item pulado (sem versão ou sem comando para o sistema) não pede pré-requisito.
  const list = items.filter((it) => it.status !== 'skip').map((it) => it.m)
  const prereqs = neededPrereqs(list, os).map((id) => ({ id, label: labels[id] || id, found: hasPrereq(id) }))
  const missing = prereqs.filter((p) => p.found === false).map((p) => p.id)
  const wantBrew = os === 'mac' && items.some((it) => it.status !== 'skip' && it.m.i.t === 'one' && /^brew\s/.test(it.m.i.mac || ''))
  const preSteps = prereqSteps(missing, os, { has, isRoot: !!opts.isRoot, wantBrew, tx: opts.prereqTx }, labels)
  const notices = planNotices(items, cat, index, { pc, torch })
  return {
    os,
    base,
    home,
    torch,
    items,
    prereqs,
    prereqSteps: preSteps,
    notices,
    warnings: notices.map((n) => noticeText(n, cat, torch)),
    installsClaude: missing.includes('claude'),
    hasPrereq,
    labels,
  }
}
