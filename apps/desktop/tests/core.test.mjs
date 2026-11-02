// Testes do app sem abrir janela: idioma, catálogo, uso, ponte, scanner, ações e fila.
// Rode antes: node scripts/preparar.mjs (copia o CLI e o catálogo para app/core).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { detectLang, resolveLang } from '../src/main/lang.mjs'
import { buildMatchIndex, mcpNameFromCommand, localize, loadCatalog, one } from '../src/main/catalog.mjs'
import { eventsFromLine, createUsage, usageForEntry, dayOf } from '../src/main/usage.mjs'
import { createBridge, parsePlanRequest } from '../src/main/bridge.mjs'
import { cmpVersion, pluginStatus, catalogStatus, worst, S, httpsRemote } from '../src/main/updates.mjs'
import { createEnv } from '../src/main/env.mjs'
import { createClaude, parseJsonOut, parseTokenCost } from '../src/main/claude.mjs'
import { createScanner } from '../src/main/scanner.mjs'
import { createJobs, stripAnsi } from '../src/main/jobs.mjs'
import { toJobStep, createOps } from '../src/main/ops.mjs'
import { readGitInfo, repoFromUrl, readFrontmatter } from '../src/main/files.mjs'
import { buildPath, which } from '../src/main/exec.mjs'
import { indexCatalog } from '../core/cli/catalog.mjs'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-app-'))
const ctxFor = (home) => createEnv({ home, os: 'linux', env: {} })
const { cat } = loadCatalog(ctxFor(tmp()))
const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))

// Executor falso: nenhum programa existe (força o caminho pelos arquivos).
const noExec = { has: () => false, which: () => null, tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }

test('idioma: português no Brasil ou com sistema em português, inglês fora', () => {
  assert.equal(detectLang({ languages: ['pt-BR'], timeZone: 'Europe/Lisbon' }), 'pt')
  assert.equal(detectLang({ languages: ['en-US'], timeZone: 'America/Sao_Paulo' }), 'pt')
  assert.equal(detectLang({ languages: ['en-US'], timeZone: 'America/Manaus' }), 'pt')
  assert.equal(detectLang({ languages: ['en-GB', 'fr'], timeZone: 'Europe/London' }), 'en')
  assert.equal(detectLang({ languages: ['es-AR'], timeZone: 'America/Argentina/Buenos_Aires' }), 'en')
  assert.equal(resolveLang('en', 'pt'), 'en')
  assert.equal(resolveLang('auto', 'pt'), 'pt')
})

test('catálogo: reconhece plugins, conectores, skills, pastas e programas', () => {
  const idx = buildMatchIndex(cat)
  assert.equal(one(idx.plugin.get('superpowers@claude-plugins-official')), 'superpowers')
  assert.equal(one(idx.plugin.get('document-skills@anthropic-agent-skills')), 'anthropic-skills')
  assert.equal(one(idx.mcp.get('playwright')), 'playwright-mcp')
  assert.equal(one(idx.mcp.get('supabase')), 'supabase-mcp')
  assert.equal(one(idx.skill.get('emil-design-eng')), 'emil')
  assert.equal(one(idx.skill.get('roblox-game')), 'roblox')
  assert.equal(one(idx.npm.get('n8n')), 'n8n')
  assert.equal(one(idx.cmd.get('ollama')), 'ollama')
  assert.equal(one(idx.plugin.get('cc-plugin-you-should-know@builtin')), 'you-should-know')
  assert.equal(mcpNameFromCommand('claude mcp add --scope user --transport http supabase https://x'), 'supabase')
  assert.equal(mcpNameFromCommand('claude mcp add -s user -e K=V meu -- npx x'), 'meu')
})

test('catálogo: traduz o item quando o idioma é inglês', () => {
  const m = byId['voice-pro']
  const en = localize(m, 'en')
  assert.notEqual(en.sub, m.sub)
  assert.ok(en.i.msgWin && en.i.msgWin !== m.i.msgWin)
  assert.equal(localize(m, 'pt'), m)
  const named = cat.itens.find((x) => x.en && x.en.name)
  if (named) assert.equal(localize(named, 'en').name, named.en.name)
})

test('uso: lê skills, conectores, agentes e comandos do histórico', () => {
  const at = '2026-10-20T15:00:00.000Z'
  const skill = JSON.stringify({ type: 'assistant', timestamp: at, message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'superpowers:brainstorming' } }, { type: 'tool_use', name: 'mcp__playwright__browser_click', input: {} }, { type: 'tool_use', name: 'mcp__plugin_chrome-devtools-mcp_chrome__click', input: {} }, { type: 'tool_use', name: 'Agent', input: { subagent_type: 'Explore' } }] } })
  const ev = eventsFromLine(skill)
  assert.deepEqual(ev.keys, ['skill:superpowers:brainstorming', 'mcp:playwright', 'plugin:chrome-devtools-mcp', 'agent:Explore'])
  assert.equal(ev.day, dayOf(at))
  const cmd = eventsFromLine(JSON.stringify({ type: 'user', timestamp: at, message: { content: '<command-name>/emil-design-eng</command-name>' } }))
  assert.deepEqual(cmd.keys, ['cmd:emil-design-eng'])
  assert.equal(eventsFromLine('{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"x"}]}}'), null)
  assert.equal(eventsFromLine('not json "tool_use"'), null)
})

test('uso: índice incremental soma só o que é novo e liga ao item instalado', () => {
  const home = tmp()
  const ctx = ctxFor(home)
  const dir = join(ctx.projectsDir, '-proj')
  mkdirSync(join(dir, 's1', 'subagents'), { recursive: true })
  const now = Date.now()
  const line = (name, input, days) => JSON.stringify({ type: 'assistant', timestamp: new Date(now - days * 864e5).toISOString(), message: { content: [{ type: 'tool_use', name, input }] } }) + '\n'
  writeFileSync(join(dir, 's1.jsonl'), line('Skill', { skill: 'minha' }, 1) + line('Skill', { skill: 'minha' }, 40) + line('mcp__playwright__x', {}, 2))
  writeFileSync(join(dir, 's1', 'subagents', 'a.jsonl'), line('Skill', { skill: 'superpowers:tdd' }, 3))
  const u = createUsage(ctx)
  u.refresh({ now })
  let t30 = u.totals(30, now)
  assert.equal(t30.count['skill:minha'], 1)
  assert.equal(u.totals(90, now).count['skill:minha'], 2)
  assert.equal(t30.count['mcp:playwright'], 1)
  writeFileSync(join(dir, 's1.jsonl'), readFileSync(join(dir, 's1.jsonl'), 'utf8') + line('Skill', { skill: 'minha' }, 0))
  const u2 = createUsage(ctx)
  u2.refresh({ now })
  t30 = u2.totals(30, now)
  assert.equal(t30.count['skill:minha'], 2, 'não pode contar duas vezes o que já leu')
  const plugin = { source: 'plugin', id: 'superpowers@x', kind: 'plugin', inventory: { skills: ['tdd'], commands: [], agents: [], mcp: [] } }
  assert.equal(usageForEntry(plugin, t30).uses, 1)
  assert.equal(usageForEntry({ source: 'skill', id: 'minha' }, t30).uses, 2)
  assert.equal(usageForEntry({ source: 'mcp', id: 'playwright' }, t30).uses, 1)
  assert.equal(usageForEntry({ source: 'plugin', id: 'hud@x', kind: 'plugin', inventory: { skills: [], commands: [], agents: [], mcp: [] } }, t30), null, 'plugin só de barra de status não tem uso medido')
})

test('ponte: só o site oficial, só pedidos válidos', async () => {
  let asked = null
  const b = createBridge({ getInfo: () => ({ app: 'specialist-agent', api: 1 }), getState: () => ({ instalados: [] }), onPlan: (ids) => (asked = ids), knownIds: () => new Set(['emil', 'superpowers']), ports: [47931, 47932] })
  const port = await b.start()
  assert.ok(port)
  const url = `http://127.0.0.1:${port}`
  const ok = await fetch(url + '/v1/ping', { headers: { Origin: 'http://localhost:4321' } })
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:4321')
  assert.equal((await fetch(url + '/v1/ping', { headers: { Origin: 'https://evil.example' } })).status, 403)
  assert.equal((await fetch(url + '/v1/ping')).status, 403)
  const pre = await fetch(url + '/v1/plan', { method: 'OPTIONS', headers: { Origin: 'https://specialistagent.com.br', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Private-Network': 'true' } })
  assert.equal(pre.status, 204)
  assert.equal(pre.headers.get('access-control-allow-private-network'), 'true')
  const form = await fetch(url + '/v1/plan', { method: 'POST', headers: { Origin: 'http://localhost:4321', 'Content-Type': 'text/plain' }, body: '{"ids":["emil"]}' })
  assert.equal(form.status, 415)
  const good = await fetch(url + '/v1/plan', { method: 'POST', headers: { Origin: 'http://localhost:4321', 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: ['emil', 'emil', 'nao-existe', '../x'] }) })
  assert.equal(good.status, 200)
  assert.deepEqual(asked, ['emil'])
  assert.equal(parsePlanRequest('{"ids":[]}', null), null)
  assert.equal(parsePlanRequest('lixo', null), null)
  b.stop()
})

test('atualizações: versões, commit, arquivado e parado', () => {
  assert.equal(cmpVersion('1.10.0', '1.9.9'), 1)
  assert.equal(cmpVersion('v2.0', '2.0.0'), 0)
  assert.equal(pluginStatus({ version: '6.3.1' }, { version: '6.4.2' }).status, S.UPDATE)
  assert.equal(pluginStatus({ version: '6.4.2' }, { version: '6.4.2' }).status, S.OK)
  assert.equal(pluginStatus({ commit: 'a' }, { source: { sha: 'b' } }).status, S.UPDATE)
  assert.equal(pluginStatus({ version: '1' }, null), null)
  const now = Date.parse('2026-11-01')
  assert.equal(catalogStatus({ gh: { arquivado: true } }, now).status, S.DEAD)
  assert.equal(catalogStatus({ gh: { push: '2025-01-01T00:00:00Z' } }, now).status, S.STALE)
  assert.equal(catalogStatus({ gh: { push: '2026-10-01T00:00:00Z' } }, now), null)
  assert.equal(worst({ status: S.OK }, { status: S.STALE }).status, S.STALE)
  assert.equal(worst({ status: S.UPDATE }, { status: S.STALE }).status, S.UPDATE)
  assert.equal(httpsRemote('git@github.com:Dono/Projeto.git'), 'https://github.com/dono/projeto')
})

test('scanner: acha plugins, skills, conectores, pastas e marcados, ligados e desligados', async () => {
  const home = tmp()
  const ctx = ctxFor(home)
  mkdirSync(join(ctx.pluginsDir), { recursive: true })
  writeFileSync(join(ctx.pluginsDir, 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'superpowers@claude-plugins-official': [{ scope: 'user', installPath: join(home, 'p'), version: '6.3.1', gitCommitSha: 'abc' }], 'savvy-progress@claude-kit': [{ scope: 'user', version: '1.0.0' }] } }))
  mkdirSync(join(home, 'p', 'skills', 'brainstorming'), { recursive: true })
  writeFileSync(join(home, 'p', 'skills', 'brainstorming', 'SKILL.md'), '---\nname: brainstorming\n---\n')
  mkdirSync(ctx.claudeDir, { recursive: true })
  writeFileSync(ctx.settingsJson, JSON.stringify({ enabledPlugins: { 'savvy-progress@claude-kit': false } }))
  mkdirSync(join(ctx.skillsDir, 'emil-design-eng'), { recursive: true })
  writeFileSync(join(ctx.skillsDir, 'emil-design-eng', 'SKILL.md'), '---\nname: emil-design-eng\ndescription: Design engineering taste.\n---\nCorpo.')
  mkdirSync(join(ctx.disabledSkills, 'minha'), { recursive: true })
  writeFileSync(join(ctx.disabledSkills, 'minha', 'SKILL.md'), '---\nname: minha\n---\n')
  writeFileSync(ctx.claudeJson, JSON.stringify({ mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] } } }))
  mkdirSync(join(ctx.data, 'disabled'), { recursive: true })
  writeFileSync(ctx.disabledMcp, JSON.stringify({ supabase: { type: 'http', url: 'https://mcp.supabase.com/mcp' } }))
  mkdirSync(join(ctx.base, 'open-webui', '.venv'), { recursive: true })
  const claude = createClaude(ctx, noExec)
  const { scan } = createScanner(ctx, { claude, exec: noExec })
  const r = await scan(cat, { items: { ollama: { at: '2026-10-01' } } })
  const by = Object.fromEntries(r.entries.map((e) => [e.key, e]))
  assert.equal(r.claudeCli, false)
  assert.equal(by['plugin:superpowers@claude-plugins-official'].itemId, 'superpowers')
  assert.deepEqual(by['plugin:superpowers@claude-plugins-official'].inventory.skills, ['brainstorming'])
  assert.equal(by['plugin:savvy-progress@claude-kit'].enabled, false)
  assert.equal(by['plugin:savvy-progress@claude-kit'].kind, 'mod')
  assert.equal(by['skill:emil-design-eng'].itemId, 'emil')
  assert.equal(by['skill:minha'].enabled, false)
  assert.equal(by['mcp:playwright'].itemId, 'playwright-mcp')
  assert.equal(by['mcp:playwright'].alwaysLatest, true)
  assert.equal(by['mcp:supabase'].enabled, false)
  assert.equal(by['folder:open-webui'].itemId, 'open-webui')
  assert.equal(by['manual:ollama'].source, 'manual')
})

test('claude: desligar skill move a pasta; desligar conector guarda e devolve igual', async () => {
  const home = tmp()
  const ctx = ctxFor(home)
  mkdirSync(join(ctx.skillsDir, 'x'), { recursive: true })
  writeFileSync(join(ctx.skillsDir, 'x', 'SKILL.md'), '---\nname: x\n---')
  const claude = createClaude(ctx, noExec)
  assert.equal(claude.setSkill('x', false).ok, true)
  assert.ok(existsSync(join(ctx.disabledSkills, 'x', 'SKILL.md')))
  assert.equal(claude.setSkill('x', true).ok, true)
  assert.ok(existsSync(join(ctx.skillsDir, 'x', 'SKILL.md')))
  const cfg = { type: 'stdio', command: 'npx', args: ['a@latest'], env: { K: '1' } }
  writeFileSync(ctx.claudeJson, JSON.stringify({ outro: 1, mcpServers: { m: cfg } }))
  assert.equal((await claude.setMcp('m', false)).ok, true)
  assert.equal(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).mcpServers.m, undefined)
  assert.equal(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).outro, 1)
  assert.equal((await claude.setMcp('m', true)).ok, true)
  assert.deepEqual(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).mcpServers.m, cfg)
  assert.deepEqual(JSON.parse(readFileSync(ctx.disabledMcp, 'utf8')), {})
  assert.deepEqual(parseJsonOut('aviso\n[{"id":"a"}]'), [{ id: 'a' }])
  assert.equal(parseTokenCost('Always-on:   ~1.2k tok   added'), 1200)
  assert.equal(parseTokenCost('Always-on: ~0 tok'), 0)
})

test('arquivos: git sem rodar git, cabeçalho de skill e endereço do GitHub', () => {
  const d = tmp()
  mkdirSync(join(d, '.git', 'refs', 'heads'), { recursive: true })
  writeFileSync(join(d, '.git', 'HEAD'), 'ref: refs/heads/main\n')
  writeFileSync(join(d, '.git', 'refs', 'heads', 'main'), 'a'.repeat(40) + '\n')
  writeFileSync(join(d, '.git', 'config'), '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/Dono/Repo.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n')
  assert.deepEqual(readGitInfo(d), { url: 'https://github.com/Dono/Repo.git', commit: 'a'.repeat(40), branch: 'main' })
  assert.equal(repoFromUrl('https://github.com/Dono/Repo.git'), 'dono/repo')
  writeFileSync(join(d, 'SKILL.md'), '---\nname: "teste"\ndescription: Faz algo.\n---\n')
  assert.equal(readFrontmatter(join(d, 'SKILL.md')).description, 'Faz algo.')
})

test('fila: passos, passo manual, erro tolerado, aprovação e cancelar', async () => {
  const events = []
  const jobs = createJobs({ exec: noExec, emit: (j) => events.push(j.state) })
  const done = new Promise((res) => {
    const j = jobs.add({
      kind: 'install',
      title: 't',
      targets: ['a'],
      steps: [
        { k: 'header', itemId: 'a', label: 'A' },
        { k: 'fn', label: 'ok', run: async (log) => (log('\x1b[32mfeito\x1b[0m'), { ok: true }) },
        { k: 'fn', label: 'tolerado', lenient: true, run: async () => ({ ok: false }) },
        { k: 'note', text: 'faça isso' },
        { k: 'fn', label: 'aprova', run: async (_l, _j, sha) => (sha ? { ok: sha === 'abc' } : { approval: { command: 'x', sha256: 'abc' } }) },
      ],
    })
    const iv = setInterval(() => {
      const cur = jobs.list().find((x) => x.id === j.id)
      if (cur.state === 'waiting') jobs.answer(j.id, 'abc')
      if (['done', 'manual', 'error'].includes(cur.state)) {
        clearInterval(iv)
        res(cur)
      }
    }, 10)
  })
  const r = await done
  assert.equal(r.state, 'manual')
  assert.equal(r.results.a, 'manual')
  assert.ok(r.log.includes('feito'))
  assert.ok(events.includes('waiting'))
  const j2 = jobs.add({ kind: 'update', title: 'u', steps: [{ k: 'fn', label: 'lento', run: () => new Promise((res) => setTimeout(() => res({ ok: true }), 300)) }] })
  await new Promise((res) => setTimeout(res, 50))
  assert.equal(jobs.cancel(j2.id), true)
  await new Promise((res) => setTimeout(res, 350))
  assert.equal(jobs.list().find((x) => x.id === j2.id).state, 'canceled')
  assert.equal(stripAnsi('\x1b[?25l\x1b[1Gok'), 'ok')
})

test('ações: passo com senha vira "copie e rode"; plano em inglês', () => {
  assert.equal(toJobStep({ type: 'shell', cmd: 'sudo apt-get install -y git' }).k, 'copy')
  assert.equal(toJobStep({ type: 'shell', cmd: 'claude plugin install a@b' }).k, 'shell')
  assert.equal(toJobStep({ type: 'msg', text: 'oi' }).k, 'note')
  const home = tmp()
  const ctx = ctxFor(home)
  const ops = createOps({ ctx, claude: {}, exec: noExec, trash: async () => true, registry: { unmark() {} } })
  const index = indexCatalog(cat)
  const pt = ops.installPlan(['comfyui'], cat, index, { lang: 'pt', pc: null })
  const en = ops.installPlan(['comfyui'], cat, index, { lang: 'en', pc: null })
  const note = (p) => p.steps.find((s) => s.k === 'note')?.text || ''
  assert.ok(pt.steps.some((s) => s.k === 'header' && s.itemId === 'comfyui'))
  assert.notEqual(note(pt), note(en))
  assert.ok(/page|Download/i.test(note(en)))
})

test('PATH: inclui as pastas comuns e acha programas', () => {
  const p = buildPath({ os: 'linux', home: '/h', env: { PATH: '/x' }, loginPath: '/login' })
  assert.ok(p.startsWith('/login:/x'))
  assert.ok(p.includes('/h/.local/bin'))
  assert.equal(which('definitivamente-nao-existe-xyz', { os: 'linux', path: p }), null)
  assert.ok(which('sh', { os: 'linux', path: '/bin:/usr/bin' }))
})

test('na web: gera o .zip da skill com a pasta e o SKILL.md, sem .git', async () => {
  const { createWeb, crc32 } = await import('../src/main/web.mjs')
  const { inflateRawSync } = await import('node:zlib')
  const home = mkdtempSync(join(tmpdir(), 'sa-web-'))
  const ctx = { data: join(home, '.specialist-agent'), base: join(home, 'SpecialistAgent') }
  const dir = join(home, '.claude', 'skills', 'minha-skill')
  mkdirSync(join(dir, 'ref'), { recursive: true })
  writeFileSync(join(dir, 'SKILL.md'), '---\nname: minha-skill\ndescription: teste\n---\nOlá, mundo')
  writeFileSync(join(dir, 'ref', 'a.txt'), 'x'.repeat(5000))
  mkdirSync(join(dir, '.git'))
  writeFileSync(join(dir, '.git', 'HEAD'), 'ref: refs/heads/main')
  const web = createWeb(ctx)
  const r = web.exportar({ key: 'skill:minha-skill', source: 'skill', name: 'Minha skill', path: dir })
  assert.equal(r.ok, true)
  const buf = readFileSync(r.files[0].file)
  const fim = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  assert.equal(buf.readUInt16LE(fim + 10), 2, 'só SKILL.md e ref/a.txt; .git fica de fora')
  const nomes = []
  let o = 0
  while (buf.readUInt32LE(o) === 0x04034b50) {
    const metodo = buf.readUInt16LE(o + 8)
    const tam = buf.readUInt32LE(o + 18)
    const n = buf.readUInt16LE(o + 26)
    const nome = buf.subarray(o + 30, o + 30 + n).toString('utf8')
    const corpo = buf.subarray(o + 30 + n, o + 30 + n + tam)
    const dado = metodo === 8 ? inflateRawSync(corpo) : corpo
    assert.equal(crc32(dado), buf.readUInt32LE(o + 14), nome)
    if (nome.endsWith('SKILL.md')) assert.ok(dado.toString('utf8').includes('Olá, mundo'))
    nomes.push(nome)
    o += 30 + n + tam
  }
  assert.deepEqual(nomes.sort(), ['minha-skill/SKILL.md', 'minha-skill/ref/a.txt'])
  assert.deepEqual(web.list().map((x) => x.key), ['skill:minha-skill'])
  assert.deepEqual(web.forget('skill:minha-skill'), [])
  assert.equal(existsSync(r.files[0].file), false)
  assert.equal(web.exportar({ key: 'mcp:x', source: 'mcp', path: dir }).ok, false)
  const plug = join(home, 'plug')
  mkdirSync(join(plug, 'skills', 'a'), { recursive: true })
  writeFileSync(join(plug, 'skills', 'a', 'SKILL.md'), '---\nname: a\n---')
  assert.equal(web.exportar({ key: 'plugin:p@m', source: 'plugin', name: 'P', path: plug, inventory: { skills: ['a', 'nao-existe'] } }).files.length, 1)
})
