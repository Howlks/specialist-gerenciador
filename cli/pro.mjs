// Specialist Agent Pro: explica como ter acesso e instala os pacotes do repositório privado.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { join, relative, dirname } from 'node:path'
import { homedir } from 'node:os'
import { c, say, fail, wrap, tilde, ask, isYes, isInteractive, norm, CLI, BRAND } from './ui.mjs'
import { commandExists } from './prereqs.mjs'
import { currentOS } from './hardware.mjs'

export const SPONSORS_URL = 'https://github.com/sponsors/HerbertJulio'
export const DEFAULT_PRO_REPO = 'HerbertJulio/specialist-agent-pro'
export const PRO_DIR = join(homedir(), '.specialist-agent', 'pro')
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

export function proRepo(env = process.env) {
  const repo = String(env.SPECIALIST_PRO_REPO || DEFAULT_PRO_REPO).trim()
  if (!REPO_RE.test(repo)) throw new Error('SPECIALIST_PRO_REPO precisa estar no formato dono/repositorio, por exemplo HerbertJulio/specialist-agent-pro.')
  return repo
}

export function buyUrl(env = process.env) {
  const raw = String(env.SPECIALIST_PRO_URL || '').trim()
  if (!raw) return null
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null
  } catch {
    return null
  }
}

export function printProInfo(env = process.env) {
  const buy = buyUrl(env)
  say()
  say('  ' + c.bold(`${BRAND} Pro`))
  say(wrap('Pacotes premium escritos pelo autor e pensados para o Brasil: Pix e Asaas, nota fiscal, LGPD, CPF e CNPJ, entre outros. Também dá acesso antecipado às novidades.', 2))
  say()
  say('  ' + c.bold('Como ter acesso'))
  say(wrap('Quem apoia o autor no GitHub Sponsors recebe acesso automático ao repositório privado com os pacotes. O convite chega no e-mail da sua conta do GitHub.', 4))
  say(`    Apoiar   ${SPONSORS_URL}`)
  if (buy) say(`    Comprar  ${buy}`)
  say()
  say('  ' + c.bold('Depois de liberado'))
  say(`    ${CLI} pro instalar          ${c.dim('baixa o Pro e instala no projeto aberto')}`)
  say(`    ${CLI} pro instalar <nome>   ${c.dim('instala um pacote direto')}`)
  say()
}

function explainAccess(env, error) {
  const buy = buyUrl(env)
  fail(`  Não consegui baixar o ${BRAND} Pro.`)
  say(wrap('O repositório é privado: só quem apoia o autor tem acesso. Para liberar:', 2))
  say(wrap(`1. Apoie em ${SPONSORS_URL}. O convite chega no e-mail da sua conta do GitHub; aceite o convite.`, 4))
  say(wrap('2. Entre no GitHub neste computador. O jeito mais fácil é instalar o GitHub CLI e rodar gh auth login e depois gh auth setup-git.', 4))
  say(wrap(`3. Rode de novo: ${CLI} pro instalar`, 4))
  if (buy) say(`  Comprar acesso: ${buy}`)
  const last = String(error || '').trim().split(/\r?\n/).filter(Boolean).pop()
  if (last) say(c.dim(`  Mensagem do git: ${last}`))
}

// Baixa (ou atualiza) o repositório privado. Nunca pergunta senha no terminal.
export function syncProRepo(repo, dir, env = process.env) {
  const gitEnv = { ...env, GIT_TERMINAL_PROMPT: '0' }
  const opts = { stdio: ['ignore', 'inherit', 'pipe'], env: gitEnv, encoding: 'utf8', windowsHide: true }
  if (existsSync(dir)) {
    if (!existsSync(join(dir, '.git'))) return { ok: false, reason: 'notgit' }
    say(c.dim(`  Atualizando o Pro em ${tilde(dir)}...`))
    const r = spawnSync('git', ['-C', dir, 'pull', '--ff-only'], opts)
    return r.status === 0 ? { ok: true } : { ok: true, stale: true, error: r.stderr || '' }
  }
  mkdirSync(dirname(dir), { recursive: true })
  const url = `https://github.com/${repo}.git`
  say(c.dim(`  Baixando ${url}...`))
  const r = spawnSync('git', ['clone', '--depth', '1', url, dir], opts)
  if (r.status === 0) return { ok: true }
  return { ok: false, reason: 'clone', error: r.stderr || (r.error && r.error.message) || '' }
}

function packDescription(dir) {
  try {
    const j = JSON.parse(readFileSync(join(dir, 'pack.json'), 'utf8'))
    const d = j.descricao || j.description
    if (typeof d === 'string' && d.trim()) return d.trim()
  } catch {}
  try {
    const line = readFileSync(join(dir, 'README.md'), 'utf8').split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean)
    if (line) return line
  } catch {}
  return ''
}

// Pacotes = pastas em packs/ que têm agents/ ou skills/.
export function listPacks(proDir) {
  const root = join(proDir, 'packs')
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => {
      const dir = join(root, d.name)
      return { name: d.name, dir, description: packDescription(dir), parts: ['agents', 'skills'].filter((p) => existsSync(join(dir, p))) }
    })
    .filter((p) => p.parts.length)
    .sort((a, b) => a.name.localeCompare(b.name))
}

// Só arquivos comuns; atalhos (links) ficam de fora.
function walkFiles(dir, base = dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) walkFiles(p, base, out)
    else if (e.isFile()) out.push(relative(base, p))
  }
  return out
}

const sameFile = (a, b) => {
  try {
    return readFileSync(a).equals(readFileSync(b))
  } catch {
    return false
  }
}

// Lista o que vai ser copiado e o que já existe no projeto.
export function planPackCopy(packs, projectDir) {
  const files = []
  const planned = new Set()
  for (const p of packs) {
    for (const part of p.parts) {
      const src = join(p.dir, part)
      for (const rel of walkFiles(src)) {
        const from = join(src, rel)
        const to = join(projectDir, '.claude', part, rel)
        let state = 'new'
        if (planned.has(to)) state = 'conflict'
        else if (existsSync(to)) state = sameFile(from, to) ? 'same' : 'conflict'
        planned.add(to)
        files.push({ pack: p.name, from, to, rel: join('.claude', part, rel), state })
      }
    }
  }
  return files
}

// Copia. Quando o arquivo já existe com outro conteúdo, pergunta antes (decide).
// decide devolve 'yes', 'no', 'all' (sim para todos) ou 'none' (não para todos).
export async function copyPackFiles(files, decide) {
  const res = { copied: [], kept: [], same: [], failed: [] }
  let policy = null
  for (const f of files) {
    if (existsSync(f.to)) {
      if (sameFile(f.from, f.to)) {
        res.same.push(f)
        continue
      }
      let answer = policy || (await decide(f))
      if (answer === 'all') policy = answer = 'yes'
      if (answer === 'none') policy = answer = 'no'
      if (answer !== 'yes') {
        res.kept.push(f)
        continue
      }
    }
    try {
      mkdirSync(dirname(f.to), { recursive: true })
      copyFileSync(f.from, f.to)
      res.copied.push(f)
    } catch (err) {
      res.failed.push({ ...f, error: err.message })
    }
  }
  return res
}

async function choosePacks(packs, names) {
  if (names.length) {
    const chosen = []
    for (const n of names) {
      const p = packs.find((x) => norm(x.name) === norm(n))
      if (!p) {
        fail(`  Não achei o pacote "${n}". Pacotes disponíveis: ${packs.map((x) => x.name).join(', ')}`)
        return null
      }
      if (!chosen.includes(p)) chosen.push(p)
    }
    return chosen
  }
  say()
  say('  ' + c.bold('Pacotes do Pro'))
  packs.forEach((p, n) => say(`    ${n + 1}. ${p.name}${p.description ? c.dim(' · ' + p.description) : ''}`))
  if (!isInteractive()) {
    say()
    say(`  Diga qual instalar: ${CLI} pro instalar <nome>`)
    return null
  }
  const a = norm(await ask('  Quais instalar? Digite os números separados por vírgula, ou todos: '))
  if (!a) return []
  if (a === 'todos' || a === 'all' || a === 't') return packs
  const picked = []
  for (const part of a.split(/[\s,;]+/).filter(Boolean)) {
    const p = packs[Number(part) - 1]
    if (!p) {
      fail(`  Número inválido: ${part}`)
      return null
    }
    if (!picked.includes(p)) picked.push(p)
  }
  return picked
}

async function askOverwrite(f) {
  const a = norm(await ask(`  Já existe ${f.rel} com outro conteúdo. Substituir? [s]im, [n]ão, [t]odos, [p]ular todos: `))
  if (a === 't' || a === 'todos') return 'all'
  if (a === 'p' || a.startsWith('pular')) return 'none'
  return isYes(a) ? 'yes' : 'no'
}

async function proInstall(names, flags, env) {
  let repo
  try {
    repo = proRepo(env)
  } catch (err) {
    fail('  ' + err.message)
    return 1
  }
  if (!commandExists('git', currentOS())) {
    fail('  Preciso do Git para baixar o Pro.')
    say('  Instale em https://git-scm.com e rode de novo.')
    return 1
  }
  const sync = syncProRepo(repo, PRO_DIR, env)
  if (!sync.ok) {
    if (sync.reason === 'notgit') fail(`  A pasta ${tilde(PRO_DIR)} existe, mas não é um repositório git. Apague essa pasta e rode de novo.`)
    else explainAccess(env, sync.error)
    return 1
  }
  if (sync.stale) say(c.yellow(wrap('Não consegui atualizar o Pro (sem internet ou sem acesso). Vou usar a cópia que já está no seu computador.', 2)))
  const packs = listPacks(PRO_DIR)
  if (!packs.length) {
    fail(`  Não achei pacotes em ${tilde(join(PRO_DIR, 'packs'))}.`)
    return 1
  }
  const chosen = await choosePacks(packs, names)
  if (chosen === null) return 1
  if (!chosen.length) {
    say('  Nada foi instalado.')
    return 0
  }
  const project = process.cwd()
  const files = planPackCopy(chosen, project)
  const count = (s) => files.filter((f) => f.state === s).length
  say()
  say('  ' + c.bold(`Instalar ${chosen.map((p) => p.name).join(', ')} em ${tilde(join(project, '.claude'))}`))
  if (project === homedir()) say(c.yellow(wrap('Você está na sua pasta pessoal: os pacotes vão valer para todos os projetos.', 2)))
  const n = (k, one, many) => `${count(k)} ${count(k) === 1 ? one : many}`
  say(`    ${n('new', 'arquivo novo', 'arquivos novos')} · ${n('same', 'igual ao que já existe', 'iguais aos que já existem')} · ${n('conflict', 'já existe com outro conteúdo', 'já existem com outro conteúdo')}`)
  if (count('conflict')) say(c.dim(wrap(isInteractive() ? 'Para cada arquivo que já existe, vou perguntar antes de substituir.' : 'Sem terminal para perguntar: arquivos que já existem não serão substituídos.', 4)))
  if (!flags.sim && isInteractive()) {
    if (!isYes(await ask('  Continuar? [s/N] '))) {
      say('  Cancelado. Nada foi copiado.')
      return 0
    }
  }
  const res = await copyPackFiles(files, isInteractive() ? askOverwrite : async () => 'no')
  say()
  say(c.green(`  ✓ ${res.copied.length === 1 ? '1 arquivo copiado' : res.copied.length + ' arquivos copiados'}.`))
  if (res.same.length) say(c.dim(`    ${res.same.length === 1 ? '1 já estava igual' : res.same.length + ' já estavam iguais'}.`))
  if (res.kept.length) say(c.yellow(wrap(`Mantidos como estavam: ${res.kept.map((f) => f.rel).join(', ')}`, 4)))
  if (res.failed.length) res.failed.forEach((f) => fail(`    Não consegui copiar ${f.rel}: ${f.error}`))
  say(`  Abra o Claude Code nesta pasta para usar: ${c.bold('claude')}`)
  return res.failed.length ? 1 : 0
}

export async function runPro(sub, names, flags, env = process.env) {
  if (!sub) {
    printProInfo(env)
    return 0
  }
  if (!['instalar', 'install'].includes(norm(sub))) {
    fail(`  Não conheço "pro ${sub}". Use ${CLI} pro ou ${CLI} pro instalar.`)
    return 1
  }
  return proInstall(names, flags, env)
}
