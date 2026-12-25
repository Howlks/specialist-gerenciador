// Rehearsal: does what a new person does with the public package, on a machine that is thrown away.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, lstatSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
const [mode, ai] = process.argv.slice(2), H = homedir(), WIN = process.platform === 'win32'
const env = { ...process.env, NO_COLOR: '1', LC_ALL: WIN ? undefined : 'C.UTF-8' }
export function sh(line, o = {}) {
  const t = Date.now(), r = spawnSync(line, { shell: true, encoding: 'utf8', env, input: o.input ?? '', timeout: o.timeout ?? 240000, cwd: o.cwd ?? H, maxBuffer: 1e8 })
  const text = (r.stdout ?? '') + (r.stderr ?? '')
  console.log(`\n$ ${line}\n   -> exit ${r.status}${r.signal ? ' ' + r.signal : ''} (${Date.now() - t} ms)`)
  console.log(text.trimEnd().split('\n').slice(0, o.lines ?? 45).map((l) => '   | ' + l.slice(0, 230)).join('\n'))
  return { code: r.status, text }
}
const SKIP = /(^|\/)(\.npm|npm-cache|\.cache|node_modules|\.system|_cacache|Temp|Microsoft|Packages|\.git|\.sa-bak)(\/|$)|\.sa-bak$|\.log$/
export function snap() {
  const out = {}
  const walk = (p, n) => { let s; try { s = lstatSync(p) } catch { return } if (SKIP.test(n)) return
    if (s.isDirectory()) { let l = []; try { l = readdirSync(p) } catch {} for (const e of l) walk(join(p, e), n + '/' + e) }
    else if (s.isSymbolicLink()) out[n] = 'link'
    else try { out[n] = createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 10) } catch {} }
  for (const n of ['.claude', '.claude.json', '.agents', '.cursor', '.codex', '.gemini', '.antigravity', '.config', '.specialist-agent']) walk(join(H, n), n)
  return out
}
export function diff(a, b) {
  const all = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort().filter((n) => a[n] !== b[n]).map((n) => (n in a ? (n in b ? '~ ' : '- ') : '+ ') + n)
  return all
}
const show = (t, l) => console.log(`   [disk] ${t}: ${l.length} changes\n` + l.filter((x) => !/\.specialist-agent\/(catalog|cache)/.test(x)).slice(0, 25).map((x) => '      ' + x).join('\n'))
const cat = (f) => { const p = join(H, f); console.log(`   [file] ${f}: ` + (existsSync(p) ? readFileSync(p, 'utf8').slice(0, 1500).replace(/\n/g, '\n      ') : 'does not exist')) }
const CFG = { claude: '.claude.json', codex: '.codex/config.toml', cursor: '.cursor/mcp.json', antigravity: '.gemini/config/mcp_config.json', 'gemini-cli': '.gemini/settings.json' }
const OWN = { claude: ['claude mcp list', 'claude plugin list'], codex: ['codex mcp list'], 'gemini-cli': ['gemini mcp list', 'gemini skills list'] }
const a = ai && ai !== 'claude' ? ` --ai ${ai}` : ''
if (mode === 'journey') {
  console.log('HOME', H, process.version)
  // The person has not opened that AI on this computer yet.
  if (ai !== 'claude') sh(`npx -y specialist-agent install humanizer${a} --yes`)
  if (ai === 'codex') { mkdirSync(join(H, '.codex'), { recursive: true }); writeFileSync(join(H, '.codex/config.toml'), '# mine\nmodel = "gpt-5"\n') }
  if (ai === 'cursor') { mkdirSync(join(H, '.cursor'), { recursive: true }) }
  if (ai === 'gemini-cli') { mkdirSync(join(H, '.gemini'), { recursive: true }); writeFileSync(join(H, '.gemini/settings.json'), '{\n  "theme": "Default"\n}\n') }
  if (ai === 'antigravity') { mkdirSync(join(H, '.gemini/antigravity'), { recursive: true }); mkdirSync(join(H, '.gemini/config'), { recursive: true }) }
  const start = snap()
  const pack = ai === 'claude' ? 'combo:agencia' : 'combo:codex-cursor-essentials'
  for (const [what, id] of [['skill', 'humanizer'], ['connector', 'playwright-mcp'], ['connector', 'microsoft-learn'], ['pack', pack]]) {
    console.log(`\n================ ${ai} ${what} ${id}`)
    const s0 = snap()
    const i = sh(`npx -y specialist-agent install ${id}${a} --yes`, { timeout: 600000, lines: 70 })
    const s1 = snap(); show('after install', diff(s0, s1))
    sh(`npx -y specialist-agent list${a}`)
    if (what === 'connector') cat(CFG[ai])
    for (const c of OWN[ai] ?? []) sh(c, { timeout: 90000 })
    const ids = what === 'pack' ? id : id
    let r = sh(`npx -y specialist-agent remove ${ids}${a} --yes`)
    if (what === 'pack' && r.code !== 0) {
      const l = sh(`npx -y specialist-agent list${a} --json`, { lines: 5 })
      const pk = sh(`npx -y specialist-agent combos ${id.split(':')[1]}`)
    }
    const s2 = snap(); show('after remove, against before the install', diff(s0, s2))
    if (what !== 'pack') { sh(`npx -y specialist-agent remove --undo ${ids} --yes`); show('after undo, against after the install', diff(s1, snap())); sh(`npx -y specialist-agent remove ${ids}${a} --yes`) }
    console.log(`RESULT ${ai} ${id} install=${i.code} remove=${r.code}`)
  }
  show('END against the start', diff(start, snap()))
}
if (mode === 'commands') {
  const lines = readFileSync(process.argv[3], 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'))
  const res = []
  for (const l of lines) { const r = sh(l, { timeout: 180000, lines: 30, cwd: process.env.CMD_CWD || H }); res.push(`${r.code}\t${l}`) }
  console.log('\n===== EXIT CODES\n' + res.join('\n'))
}
