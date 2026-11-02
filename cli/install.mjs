// Plano de instalação: monta a lista de passos, mostra tudo antes e depois executa.
import { spawnSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join, delimiter } from 'node:path'
import { homedir } from 'node:os'
import { c, say, tilde, quoteArg, wrap, CLI } from './ui.mjs'
import { OS_NAMES, torchFor, verdict } from './hardware.mjs'
import { resolveDeps } from './resolve.mjs'
import { neededPrereqs, prereqSteps, PRE_LABELS } from './prereqs.mjs'
import { isNew } from './catalog.mjs'

export const BASE_DIR_NAME = 'SpecialistAgent'
export const defaultBase = (home = homedir()) => join(home, BASE_DIR_NAME)

const MKT_RE = /^claude plugin marketplace add /

// 0 = não é "marketplace add"; 1 = primeira vez (erro é tolerado); 2 = repetido nesta sessão, pula.
export function marketplaceState(cmd, seen) {
  if (!MKT_RE.test(cmd)) return 0
  if (seen.has(cmd)) return 2
  seen.add(cmd)
  return 1
}

// Mesma regra do site: abrir página, só mensagem, ou clonar e seguir o README contam como passo manual.
export function isManual(i) {
  return i.t === 'open' || i.t === 'info' || (i.t === 'repo' && !(i.all && i.all.length) && !i.pipLocal && !!(i.msg || i.msgWin || i.msgMac))
}

export const runText = (m, torch) => String(m.run || '').replace(/\{TORCH\}/g, torch)
export const hasTorch = (m) => /\{TORCH\}/.test(JSON.stringify(m.i) + (m.run || ''))

// No Windows os comandos rodam no cmd, que não entende aspas simples.
export const cmdQuotes = (cmd) => cmd.replace(/'([^'"]*)'/g, '"$1"')

// No Windows, conector MCP que roda com npx precisa do "cmd /c" na frente (recomendação do Claude Code).
export const winMcp = (cmd) => cmd.replace(/^(claude mcp add\b.*?\s--\s+)(npx\s)/, '$1cmd /c $2')

// Textos dos passos. O app desktop troca por outro idioma (ctx.tx).
export const TXT = {
  noOs: (os) => 'sem versão para ' + OS_NAMES[os],
  noCmd: (os) => 'sem comando de instalação para ' + OS_NAMES[os],
  linuxBrew: (name, line) => `No Linux, instale o ${name} pelo gerenciador de pacotes da sua distribuição. No Mac o comando é: ${line}`,
  opened: (name) => `Abri a página do ${name}. `,
  openHint: 'Baixe e instale por lá.',
}

// Passos de um item para o sistema escolhido.
export function itemSteps(m, ctx) {
  const { os, base, home, torch, seen } = ctx
  const T = { ...TXT, ...(ctx.tx || {}) }
  const has = ctx.has || (() => false)
  const i = m.i
  const steps = []
  if (!m.os[os]) return { status: 'skip', reason: T.noOs(os), steps }
  const shell = (cmd, cwd) => {
    const k = marketplaceState(cmd, seen)
    if (k === 2) return
    steps.push({ type: 'shell', cmd: os === 'win' ? cmdQuotes(winMcp(cmd)) : cmd, cwd, lenient: k === 1 })
  }
  const uvVenv = (cwd) => ({ type: 'exec', file: 'uv', args: ['venv', '--python', '3.11', '--allow-existing'], cwd })
  switch (i.t) {
    case 'cmd':
      i.c.forEach((cmd) => shell(cmd, base))
      break
    case 'one': {
      const line = os === 'win' ? i.win : i.mac
      if (!line) return { status: 'skip', reason: T.noCmd(os), steps }
      if (os === 'linux' && /^brew\s/.test(line) && !has('brew')) {
        steps.push({ type: 'msg', text: T.linuxBrew(m.name, line) })
        return { status: 'manual', steps }
      }
      steps.push(os === 'win'
        ? { type: 'exec', file: 'powershell', args: ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', line], cwd: base }
        : { type: 'exec', file: 'bash', args: ['-c', line], cwd: base })
      break
    }
    case 'open': {
      const url = os === 'win' ? i.win || i.mac : i.mac || i.win
      if (url) steps.push({ type: 'open', url })
      steps.push({ type: 'msg', text: (url ? T.opened(m.name) : '') + (i.msg || T.openHint) })
      break
    }
    case 'info':
      steps.push({ type: 'msg', text: i.msg })
      break
    case 'pip': {
      const dir = join(base, i.dir)
      steps.push({ type: 'mkdir', path: dir }, uvVenv(dir))
      steps.push({ type: 'shell', cmd: (os === 'win' ? cmdQuotes : String)('uv pip install --torch-backend=auto ' + i.pkgs), cwd: dir })
      break
    }
    case 'repo': {
      const dir = join(base, i.dir)
      steps.push({ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url, i.dir], cwd: base, unlessExists: dir })
      if (i.venv) steps.push(uvVenv(dir))
      if (i.pipLocal) steps.push({ type: 'exec', file: 'uv', args: ['pip', 'install', '--torch-backend=auto', '.'], cwd: dir })
      for (const cmd of i.all || []) shell(cmd.replace(/\{TORCH\}/g, torch), dir)
      const msg = os === 'win' ? i.msgWin || i.msg : i.msgMac || i.msg
      if (msg) steps.push({ type: 'msg', text: msg })
      break
    }
    case 'skilldir': {
      const dest = join(home, '.claude', 'skills', i.dir)
      steps.push({ type: 'exec', file: 'git', args: ['clone', '--depth', '1', i.url, dest], cwd: base, unlessExists: dest })
      break
    }
  }
  return { status: isManual(i) ? 'manual' : 'install', steps }
}

const names = (list) => list.map((x) => x.name).join(', ')
const reason = (d) => d.replace(/\.$/, '').replace(/^./, (ch) => ch.toLowerCase())

function planWarnings(items, cat, index, { pc, torch }) {
  const w = []
  const active = items.filter((it) => it.status !== 'skip').map((it) => it.m)
  if (pc) {
    const judged = active.filter((m) => m.env.includes('app') || m.req.from).map((m) => ({ m, v: verdict(m, pc, index.byId) }))
    const pick = (k) => judged.filter((x) => x.v.k === k)
    if (pick('no').length) w.push(`Não rodam bem no seu PC: ${pick('no').map((x) => `${x.m.name} (${reason(x.v.d)})`).join(', ')}. Dá para instalar, mas vai falhar ou ficar muito lento.`)
    if (pick('slow').length) w.push(`No limite no seu PC: ${pick('slow').map((x) => `${x.m.name} (${reason(x.v.t)})`).join(', ')}.`)
    if (pick('none').length) w.push(`Não sei se rodam no seu PC: ${names(pick('none').map((x) => x.m))}. Veja com: ${CLI} pc`)
  }
  const models = active.filter((m) => m.models)
  if (models.length) w.push(`Baixam modelos de IA de vários GB na primeira vez: ${names(models)}. Deixe espaço livre no disco.`)
  const fresh = active.filter((m) => isNew(m, cat))
  if (fresh.length) w.push(`Projetos novos, com menos de ${cat.limiteEstrelas} estrelas: ${names(fresh)}. Confira o código antes de instalar.`)
  if (active.some(hasTorch)) w.push(`Programas com PyTorch vão usar a versão ${torch === 'cuda' ? 'para placa NVIDIA (cuda)' : 'para processador (cpu)'}.`)
  return w
}

// Monta o plano completo. opts.has e opts.hasPrereq checam o computador (nos testes são falsos).
export function buildPlan(requested, cat, index, opts) {
  const { os, pc = null } = opts
  const base = opts.base || defaultBase()
  const home = opts.home || homedir()
  const has = opts.has || (() => false)
  const hasPrereq = opts.hasPrereq || (() => null)
  const { ids, why } = resolveDeps(requested, index.byId)
  const torch = torchFor(os, pc)
  const seen = new Set()
  const tx = opts.tx
  const items = ids.map((id) => index.byId[id]).map((m) => ({ m, why: why[m.id] ? index.byId[why[m.id]] : null, ...itemSteps(opts.localize ? opts.localize(m) : m, { os, base, home, torch, seen, has, tx }) }))
  const labels = { ...PRE_LABELS, ...cat.prerequisitos }
  const list = items.map((it) => it.m)
  const prereqs = neededPrereqs(list, os).map((id) => ({ id, label: labels[id] || id, found: hasPrereq(id) }))
  const missing = prereqs.filter((p) => p.found === false).map((p) => p.id)
  const wantBrew = os === 'mac' && items.some((it) => it.status !== 'skip' && it.m.i.t === 'one' && /^brew\s/.test(it.m.i.mac || ''))
  const preSteps = prereqSteps(missing, os, { has, isRoot: !!opts.isRoot, wantBrew, tx: opts.prereqTx }, labels)
  return {
    os, base, home, torch, items, prereqs,
    prereqSteps: preSteps,
    warnings: planWarnings(items, cat, index, { pc, torch }),
    installsClaude: missing.includes('claude'),
    hasPrereq, labels,
  }
}

export function stepText(s) {
  if (s.type === 'exec') return [s.file, ...s.args].map((a) => quoteArg(tilde(a))).join(' ')
  if (s.type === 'shell') return s.cmd
  if (s.type === 'open') return 'página para baixar: ' + s.url
  if (s.type === 'mkdir') return 'cria a pasta ' + tilde(s.path)
  return s.text
}

function printStep(s, indent) {
  if (s.type === 'exec' || s.type === 'shell') {
    const extra = s.unlessExists ? ' (se a pasta ainda não existir)' : s.lenient ? ' (se já estiver adicionado, segue)' : ''
    say(`${indent}$ ${stepText(s)}${c.dim(extra)}`)
  } else if (s.type === 'mkdir') say(c.dim(indent + stepText(s)))
  else if (s.type === 'open') say(`${indent}→ ${stepText(s)}`)
  else say(c.yellow(wrap('i ' + s.text, indent.length)))
}

export function printSteps(steps, indent) {
  let cwd = null
  for (const s of steps) {
    if ((s.type === 'exec' || s.type === 'shell') && s.cwd && s.cwd !== cwd) {
      cwd = s.cwd
      say(c.dim(`${indent}em ${tilde(cwd)}`))
    }
    printStep(s, indent)
  }
}

export function printPlan(plan, { catalogNote } = {}) {
  const active = plan.items.filter((it) => it.status !== 'skip')
  const skipped = plan.items.filter((it) => it.status === 'skip')
  say()
  say('  ' + c.bold('Plano de instalação') + c.dim(` · ${OS_NAMES[plan.os]} · pasta ${tilde(plan.base)}`))
  if (catalogNote) say('  ' + c.dim(catalogNote))
  say()
  say('  ' + c.bold(`Vai instalar (${active.length})`))
  active.forEach((it, n) => {
    const tags = (it.why ? c.dim(` · vem junto porque ${it.why.name} precisa`) : '') + (it.status === 'manual' ? c.yellow(' · você termina') : '')
    say(`    ${n + 1}. ${it.m.name}  ${c.dim(it.m.id)}${tags}`)
  })
  if (skipped.length) {
    say()
    say('  ' + c.bold('Pulados neste sistema'))
    skipped.forEach((it) => say(`    - ${it.m.name}: ${it.reason}`))
  }
  if (plan.prereqs.length) {
    say()
    say('  ' + c.bold('Antes, o que precisa estar no computador'))
    const mark = (p) => (p.found === true ? c.green('✓ ') : p.found === false ? c.red('✗ ') : c.yellow('? '))
    say('    ' + plan.prereqs.map((p) => mark(p) + p.label).join('   '))
    if (plan.prereqSteps.length) {
      say(c.dim('    Para o que falta, vou rodar:'))
      printSteps(plan.prereqSteps, '    ')
    }
  }
  if (plan.warnings.length) {
    say()
    say('  ' + c.bold('Avisos'))
    plan.warnings.forEach((w) => say(c.yellow('    ! ' + wrap(w, 6).slice(6))))
  }
  if (active.length) {
    say()
    say('  ' + c.bold('Comandos, na ordem'))
    active.forEach((it, n) => {
      say(`    ${c.cyan(`[${n + 1}/${active.length}]`)} ${it.m.name}${it.status === 'manual' ? c.dim(' (passo manual)') : ''}`)
      printSteps(it.steps, '      ')
    })
  }
  say()
  say(c.dim(wrap('Cada projeto vem direto do repositório original no GitHub. Estrelas não garantem segurança: confira os comandos acima. Você instala por sua conta e risco.', 2)))
}

// Abre uma página no navegador padrão. Devolve false se não deu.
export function openUrl(url, os) {
  let href
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false
    href = u.href
  } catch {
    return false
  }
  try {
    if (os === 'win') return spawnSync('cmd', ['/d', '/c', 'start', '""', `"${href}"`], { stdio: 'ignore', windowsVerbatimArguments: true, windowsHide: true }).status === 0
    if (os === 'mac') return spawnSync('open', [href], { stdio: 'ignore' }).status === 0
    if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false
    const child = spawn('xdg-open', [href], { detached: true, stdio: 'ignore' })
    child.on('error', () => {})
    child.unref()
    return true
  } catch {
    return false
  }
}

const pathKey = () => Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') || 'PATH'

// Programas recém-instalados (uv, Claude Code, Homebrew) ficam nestas pastas.
function extendPath(os, home, more = []) {
  const key = pathKey()
  const parts = (process.env[key] || '').split(delimiter).filter(Boolean)
  const extra = [join(home, '.local', 'bin'), ...more]
  if (os === 'mac') extra.push('/opt/homebrew/bin', '/usr/local/bin')
  if (os === 'linux') extra.push('/home/linuxbrew/.linuxbrew/bin')
  for (const p of extra) if (!parts.includes(p)) parts.push(p)
  process.env[key] = parts.join(delimiter)
}

function refreshPath(os, home) {
  let more = []
  if (os === 'win') {
    try {
      const r = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')"], { encoding: 'utf8', windowsHide: true })
      if (r.status === 0 && r.stdout) more = r.stdout.trim().split(';').filter(Boolean)
    } catch {}
  }
  extendPath(os, home, more)
}

function runStep(s, plan, indent) {
  if (s.type === 'mkdir') {
    mkdirSync(s.path, { recursive: true })
    return true
  }
  if (s.type === 'msg') {
    say(c.yellow(wrap(s.text, indent.length)))
    return true
  }
  if (s.type === 'open') {
    // Não abre o navegador sozinho: mostra o link para a pessoa abrir quando quiser.
    say(`${indent}Abra no navegador quando quiser: ${s.url}`)
    return true
  }
  if (s.unlessExists && existsSync(s.unlessExists)) {
    say(c.dim(`${indent}A pasta ${tilde(s.unlessExists)} já existe. Vou usar ela.`))
    return true
  }
  if (s.cwd && !existsSync(s.cwd)) {
    say(c.red(`${indent}A pasta ${tilde(s.cwd)} não existe.`))
    return false
  }
  say(c.dim(`${indent}$ ${stepText(s)}`))
  let r
  try {
    r = s.type === 'exec'
      ? spawnSync(s.file, s.args, { cwd: s.cwd, stdio: 'inherit' })
      : spawnSync(s.cmd, { cwd: s.cwd, stdio: 'inherit', shell: true })
  } catch (err) {
    r = { error: err }
  }
  if (r.error) {
    say(c.red(`${indent}Não consegui rodar ${s.file || 'o comando'}${r.error.code === 'ENOENT' ? ': programa não encontrado' : ''}.`))
    return !!s.lenient
  }
  if (r.status !== 0) {
    if (s.lenient) {
      say(c.dim(`${indent}Seguindo: esse marketplace provavelmente já estava adicionado.`))
      return true
    }
    say(c.red(`${indent}O comando terminou com erro${r.status != null ? ` (código ${r.status})` : ''}.`))
    return false
  }
  return true
}

// Executa o plano na ordem e devolve o resumo.
export function executePlan(plan) {
  mkdirSync(plan.base, { recursive: true })
  extendPath(plan.os, plan.home)
  const still = new Set()
  if (plan.prereqSteps.length) {
    say()
    say('  ' + c.bold('Preparando o computador'))
    for (const s of plan.prereqSteps) runStep({ ...s, cwd: s.cwd || plan.base }, plan, '    ')
    refreshPath(plan.os, plan.home)
    for (const p of plan.prereqs) if (p.found === false && plan.hasPrereq(p.id) === false) still.add(p.id)
    if (still.size) say(c.yellow(wrap(`Ainda não encontrei: ${[...still].map((id) => plan.labels[id] || id).join(', ')}. Se acabou de instalar, feche e abra o terminal e rode de novo.`, 4)))
  }
  const summary = { ok: [], manual: [], skipped: [], failed: [] }
  const active = plan.items.filter((it) => it.status !== 'skip')
  let n = 0
  for (const it of plan.items) {
    if (it.status === 'skip') {
      summary.skipped.push(it)
      continue
    }
    n++
    say()
    say('  ' + c.cyan(`[${n}/${active.length}] ${it.m.name}`))
    const lacking = it.m.need.filter((id) => still.has(id))
    if (lacking.length) say(c.yellow(`    Atenção: falta ${lacking.map((id) => plan.labels[id] || id).join(', ')}. Pode não funcionar.`))
    let ok = true
    for (const s of it.steps) {
      if (!runStep(s, plan, '    ')) {
        ok = false
        break
      }
    }
    if (!ok) {
      summary.failed.push(it)
      say(c.red(`    Algo deu errado em ${it.m.name}.`))
    } else if (it.status === 'manual') {
      summary.manual.push(it)
      say(c.yellow(`    ${it.m.name}: termine pela página ou pasta indicada.`))
    } else {
      summary.ok.push(it)
      say(c.green(`    ✓ ${it.m.name} pronto.`))
    }
  }
  printSummary(summary, plan)
  return summary
}

function printSummary(s, plan) {
  const list = (items) => items.map((it) => it.m.name).join(', ')
  say()
  say('  ' + c.bold('Resumo'))
  if (s.ok.length) say(c.green(wrap(`Prontos: ${list(s.ok)}`, 4)))
  if (s.manual.length) say(c.yellow(wrap(`Termine pela página ou pasta indicada: ${list(s.manual)}`, 4)))
  if (s.skipped.length) say(c.dim(wrap(`Pulados, sem versão para ${OS_NAMES[plan.os]}: ${list(s.skipped)}`, 4)))
  if (s.failed.length) say(c.red(wrap(`Com problema: ${list(s.failed)}. Suba a tela para ver o erro de cada um.`, 4)))
  say(`    Tudo ficou na pasta ${tilde(plan.base)}`)
  const usage = [...s.ok, ...s.manual].filter((it) => it.m.run)
  if (usage.length) {
    say()
    say('  ' + c.bold('Como usar'))
    for (const it of usage) say(wrap(`${it.m.name}: ${runText(it.m, plan.torch)}`, 4))
  }
  if (plan.installsClaude) {
    say()
    say(wrap('Primeira vez com o Claude Code? Abra um terminal novo e digite claude para entrar na sua conta.', 2))
  }
}
