// Testes do app sem abrir janela: idioma, catálogo, uso, ponte, scanner, ações e fila.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { buildMatchIndex, loadCatalog, localize, mcpNameFromCommand, one } from '../../src/agente/catalog'
import { createClaude, parseJsonOut, parseTokenCost } from '../../src/agente/claude'
import { createEnv } from '../../src/agente/env'
import type { ExecLike } from '../../src/agente/exec'
import { buildPath, which } from '../../src/agente/exec'
import { readFrontmatter, readGitInfo, repoFromUrl } from '../../src/agente/files'
import { MAX_JOBS, createJobs, stripAnsi } from '../../src/agente/jobs'
import { detectLang, resolveLang } from '../../src/agente/lang'
import { createOps, toJobStep } from '../../src/agente/ops'
import { createScanner } from '../../src/agente/scanner'
import { S, catalogStatus, cmpVersion, httpsRemote, pluginStatus, worst } from '../../src/agente/status'
import { createUsage, dayOf, eventsFromLine, usageForEntry } from '../../src/agente/usage'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-app-'))
const ctxFor = (home: string) => createEnv({ home, os: 'linux', env: {} })
const { cat } = loadCatalog(ctxFor(tmp()))
const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))

// Executor falso: nenhum programa existe (força o caminho pelos arquivos).
const noExec: ExecLike = {
  has: () => false,
  which: () => null,
  tool: async () => ({ code: null, out: '', err: '', missing: true }),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
}

test('idioma: português no Brasil ou com sistema em português, inglês fora', () => {
  expect(detectLang({ languages: ['pt-BR'], timeZone: 'Europe/Lisbon' })).toBe('pt')
  expect(detectLang({ languages: ['en-US'], timeZone: 'America/Sao_Paulo' })).toBe('pt')
  expect(detectLang({ languages: ['en-US'], timeZone: 'America/Manaus' })).toBe('pt')
  expect(detectLang({ languages: ['en-GB', 'fr'], timeZone: 'Europe/London' })).toBe('en')
  expect(detectLang({ languages: ['es-AR'], timeZone: 'America/Argentina/Buenos_Aires' })).toBe('en')
  expect(resolveLang('en', 'pt')).toBe('en')
  expect(resolveLang('auto', 'pt')).toBe('pt')
})

test('catálogo: reconhece plugins, conectores, skills, pastas e programas', () => {
  const idx = buildMatchIndex(cat)
  expect(one(idx.plugin.get('superpowers@claude-plugins-official'))).toBe('superpowers')
  expect(one(idx.plugin.get('document-skills@anthropic-agent-skills'))).toBe('anthropic-skills')
  expect(one(idx.mcp.get('playwright'))).toBe('playwright-mcp')
  expect(one(idx.mcp.get('supabase'))).toBe('supabase-mcp')
  expect(one(idx.skill.get('emil-design-eng'))).toBe('emil')
  expect(one(idx.skill.get('roblox-game'))).toBe('roblox')
  expect(one(idx.npm.get('n8n'))).toBe('n8n')
  expect(one(idx.cmd.get('ollama'))).toBe('ollama')
  expect(one(idx.plugin.get('cc-plugin-you-should-know@builtin'))).toBe('you-should-know')
  expect(mcpNameFromCommand('claude mcp add --scope user --transport http supabase https://x')).toBe('supabase')
  expect(mcpNameFromCommand('claude mcp add -s user -e K=V meu -- npx x')).toBe('meu')
})

test('catálogo: traduz o item quando o idioma é inglês', () => {
  const m = byId['voice-pro']!
  const en = localize(m, 'en')
  expect(en.sub).not.toBe(m.sub)
  expect(en.i.msgWin && en.i.msgWin !== m.i.msgWin).toBeTruthy()
  expect(localize(m, 'pt')).toBe(m)
  const named = cat.itens.find((x) => x.en && x.en.name)
  if (named) expect(localize(named, 'en').name).toBe(named.en!.name)
})

test('catálogo: o do app vem do repositório e o cache só entra quando é mais novo', () => {
  const ctx = ctxFor(tmp())
  expect(loadCatalog(ctx).origin).toBe('bundled')
  mkdirSync(ctx.data, { recursive: true })
  writeFileSync(ctx.catalogCache, JSON.stringify({ ...JSON.parse(JSON.stringify(cat)), atualizadoEm: '2999-01-01' }))
  expect(loadCatalog(ctx).origin).toBe('cache')
  writeFileSync(ctx.catalogCache, '{ estragado')
  expect(loadCatalog(ctx).origin).toBe('bundled')
})

test('uso: lê skills, conectores, agentes e comandos do histórico', () => {
  const at = '2026-10-20T15:00:00.000Z'
  const skill = JSON.stringify({ type: 'assistant', timestamp: at, message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'superpowers:brainstorming' } }, { type: 'tool_use', name: 'mcp__playwright__browser_click', input: {} }, { type: 'tool_use', name: 'mcp__plugin_chrome-devtools-mcp_chrome__click', input: {} }, { type: 'tool_use', name: 'Agent', input: { subagent_type: 'Explore' } }] } })
  const ev = eventsFromLine(skill)!
  expect(ev.keys).toEqual(['skill:superpowers:brainstorming', 'mcp:playwright', 'plugin:chrome-devtools-mcp', 'agent:Explore'])
  expect(ev.day).toBe(dayOf(at))
  const cmd = eventsFromLine(JSON.stringify({ type: 'user', timestamp: at, message: { content: '<command-name>/emil-design-eng</command-name>' } }))!
  expect(cmd.keys).toEqual(['cmd:emil-design-eng'])
  expect(eventsFromLine('{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"x"}]}}')).toBeNull()
  expect(eventsFromLine('not json "tool_use"')).toBeNull()
})

test('uso: índice incremental soma só o que é novo e liga ao item instalado', () => {
  const ctx = ctxFor(tmp())
  const dir = join(ctx.projectsDir, '-proj')
  mkdirSync(join(dir, 's1', 'subagents'), { recursive: true })
  const now = Date.now()
  const line = (name: string, input: object, days: number) => JSON.stringify({ type: 'assistant', timestamp: new Date(now - days * 864e5).toISOString(), message: { content: [{ type: 'tool_use', name, input }] } }) + '\n'
  writeFileSync(join(dir, 's1.jsonl'), line('Skill', { skill: 'minha' }, 1) + line('Skill', { skill: 'minha' }, 40) + line('mcp__playwright__x', {}, 2))
  writeFileSync(join(dir, 's1', 'subagents', 'a.jsonl'), line('Skill', { skill: 'superpowers:tdd' }, 3))
  const u = createUsage(ctx)
  u.refresh({ now })
  let t30 = u.totals(30, now)
  expect(t30.count['skill:minha']).toBe(1)
  expect(u.totals(90, now).count['skill:minha']).toBe(2)
  expect(t30.count['mcp:playwright']).toBe(1)
  writeFileSync(join(dir, 's1.jsonl'), readFileSync(join(dir, 's1.jsonl'), 'utf8') + line('Skill', { skill: 'minha' }, 0))
  const u2 = createUsage(ctx)
  u2.refresh({ now })
  t30 = u2.totals(30, now)
  expect(t30.count['skill:minha'], 'não pode contar duas vezes o que já leu').toBe(2)
  const plugin = { source: 'plugin' as const, id: 'superpowers@x', kind: 'plugin', inventory: { skills: ['tdd'], commands: [], agents: [], mcp: [] } }
  expect(usageForEntry(plugin, t30)!.uses).toBe(1)
  expect(usageForEntry({ source: 'skill', id: 'minha', kind: 'skill' }, t30)!.uses).toBe(2)
  expect(usageForEntry({ source: 'mcp', id: 'playwright', kind: 'mcp' }, t30)!.uses).toBe(1)
  expect(usageForEntry({ source: 'plugin', id: 'hud@x', kind: 'plugin', inventory: { skills: [], commands: [], agents: [], mcp: [] } }, t30), 'plugin só de barra de status não tem uso medido').toBeNull()
})

describe('atualizações', () => {
  test('versões, commit, arquivado e parado', () => {
    expect(cmpVersion('1.10.0', '1.9.9')).toBe(1)
    expect(cmpVersion('v2.0', '2.0.0')).toBe(0)
    expect(pluginStatus({ version: '6.3.1' }, { version: '6.4.2' })!.status).toBe(S.UPDATE)
    expect(pluginStatus({ version: '6.4.2' }, { version: '6.4.2' })!.status).toBe(S.OK)
    expect(pluginStatus({ commit: 'a' }, { source: { sha: 'b' } })!.status).toBe(S.UPDATE)
    expect(pluginStatus({ version: '1' }, null)).toBeNull()
    const now = Date.parse('2026-11-01')
    expect(catalogStatus({ gh: { ...byId.emil!.gh, arquivado: true } }, now)!.status).toBe(S.DEAD)
    expect(catalogStatus({ gh: { ...byId.emil!.gh, arquivado: false, push: '2025-01-01T00:00:00Z' } }, now)!.status).toBe(S.STALE)
    expect(catalogStatus({ gh: { ...byId.emil!.gh, arquivado: false, push: '2026-10-01T00:00:00Z' } }, now)).toBeNull()
    expect(worst({ status: S.OK }, { status: S.STALE })!.status).toBe(S.STALE)
    expect(worst({ status: S.UPDATE }, { status: S.STALE })!.status).toBe(S.UPDATE)
    expect(httpsRemote('git@github.com:Dono/Projeto.git')).toBe('https://github.com/dono/projeto')
  })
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
  const r = await scan(cat, { items: { ollama: { at: '2026-10-01', via: 'mark' } } })
  const by = Object.fromEntries(r.entries.map((e) => [e.key, e]))
  expect(r.claudeCli).toBe(false)
  expect(by['plugin:superpowers@claude-plugins-official']!.itemId).toBe('superpowers')
  expect(by['plugin:superpowers@claude-plugins-official']!.inventory!.skills).toEqual(['brainstorming'])
  expect(by['plugin:savvy-progress@claude-kit']!.enabled).toBe(false)
  expect(by['plugin:savvy-progress@claude-kit']!.kind).toBe('mod')
  expect(by['skill:emil-design-eng']!.itemId).toBe('emil')
  expect(by['skill:minha']!.enabled).toBe(false)
  expect(by['mcp:playwright']!.itemId).toBe('playwright-mcp')
  expect(by['mcp:playwright']!.alwaysLatest).toBe(true)
  expect(by['mcp:supabase']!.enabled).toBe(false)
  expect(by['folder:open-webui']!.itemId).toBe('open-webui')
  expect(by['manual:ollama']!.source).toBe('manual')
})

test('claude: desligar skill move a pasta; desligar conector guarda e devolve igual', async () => {
  const ctx = ctxFor(tmp())
  mkdirSync(join(ctx.skillsDir, 'x'), { recursive: true })
  writeFileSync(join(ctx.skillsDir, 'x', 'SKILL.md'), '---\nname: x\n---')
  const claude = createClaude(ctx, noExec)
  expect(claude.setSkill('x', false).ok).toBe(true)
  expect(existsSync(join(ctx.disabledSkills, 'x', 'SKILL.md'))).toBe(true)
  expect(claude.setSkill('x', true).ok).toBe(true)
  expect(existsSync(join(ctx.skillsDir, 'x', 'SKILL.md'))).toBe(true)
  const cfg = { type: 'stdio', command: 'npx', args: ['a@latest'], env: { K: '1' } }
  writeFileSync(ctx.claudeJson, JSON.stringify({ outro: 1, mcpServers: { m: cfg } }))
  expect((await claude.setMcp('m', false)).ok).toBe(true)
  expect(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).mcpServers.m).toBeUndefined()
  expect(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).outro).toBe(1)
  expect((await claude.setMcp('m', true)).ok).toBe(true)
  expect(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).mcpServers.m).toEqual(cfg)
  expect(JSON.parse(readFileSync(ctx.disabledMcp, 'utf8'))).toEqual({})
  // O comando claude falha ao tirar o conector: ele continua ligado e não fica guardado como desligado.
  const falha: ExecLike = { ...noExec, tool: async () => ({ code: 1, out: '', err: 'erro' }) }
  const claudeFalha = createClaude(ctx, falha)
  expect((await claudeFalha.setMcp('m', false)).ok).toBe(false)
  expect(JSON.parse(readFileSync(ctx.disabledMcp, 'utf8'))).toEqual({})
  expect(claudeFalha.listMcp()).toEqual([{ name: 'm', config: cfg, enabled: true }])
  expect(parseJsonOut('aviso\n[{"id":"a"}]')).toEqual([{ id: 'a' }])
  expect(parseTokenCost('Always-on:   ~1.2k tok   added')).toBe(1200)
  expect(parseTokenCost('Always-on: ~0 tok')).toBe(0)
})

test('arquivos: git sem rodar git, cabeçalho de skill e endereço do GitHub', () => {
  const d = tmp()
  mkdirSync(join(d, '.git', 'refs', 'heads'), { recursive: true })
  writeFileSync(join(d, '.git', 'HEAD'), 'ref: refs/heads/main\n')
  writeFileSync(join(d, '.git', 'refs', 'heads', 'main'), 'a'.repeat(40) + '\n')
  writeFileSync(join(d, '.git', 'config'), '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/Dono/Repo.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n')
  expect(readGitInfo(d)).toEqual({ url: 'https://github.com/Dono/Repo.git', commit: 'a'.repeat(40), branch: 'main' })
  // Clone com --separate-git-dir: o arquivo .git aponta para a pasta do git com caminho absoluto.
  const separado = tmp()
  writeFileSync(join(separado, '.git'), `gitdir: ${join(d, '.git')}\n`)
  expect(readGitInfo(separado)).toEqual({ url: 'https://github.com/Dono/Repo.git', commit: 'a'.repeat(40), branch: 'main' })
  expect(repoFromUrl('https://github.com/Dono/Repo.git')).toBe('dono/repo')
  writeFileSync(join(d, 'SKILL.md'), '---\nname: "teste"\ndescription: Faz algo.\n---\n')
  expect(readFrontmatter(join(d, 'SKILL.md'))!.description).toBe('Faz algo.')
})

test('fila: passos, passo manual, erro tolerado, aprovação e cancelar', async () => {
  const events: string[] = []
  const jobs = createJobs({ exec: noExec, emit: (j) => events.push(j.state) })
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
  const r = await new Promise<ReturnType<typeof jobs.list>[number]>((res) => {
    const iv = setInterval(() => {
      const cur = jobs.list().find((x) => x.id === j.id)!
      if (cur.state === 'waiting') jobs.answer(j.id, 'abc')
      if (['done', 'manual', 'error'].includes(cur.state)) {
        clearInterval(iv)
        res(cur)
      }
    }, 10)
  })
  expect(r.state).toBe('manual')
  expect(r.results.a).toBe('manual')
  expect(r.log).toContain('feito')
  expect(events).toContain('waiting')
  const j2 = jobs.add({ kind: 'update', title: 'u', steps: [{ k: 'fn', label: 'lento', run: () => new Promise((res) => setTimeout(() => res({ ok: true }), 300)) }] })
  await new Promise((res) => setTimeout(res, 50))
  expect(jobs.cancel(j2.id)).toBe(true)
  await new Promise((res) => setTimeout(res, 350))
  expect(jobs.list().find((x) => x.id === j2.id)!.state).toBe('canceled')
  expect(stripAnsi('\x1b[?25l\x1b[1Gok')).toBe('ok')
})

test('fila: mais de 60 tarefas não perde nenhuma que ainda vai rodar, e roda na ordem de chegada', async () => {
  const jobs = createJobs({ exec: noExec })
  let soltar: () => void = () => undefined
  const ordem: number[] = []
  // A primeira segura a fila; as outras esperam a vez.
  jobs.add({ kind: 'install', title: 'trava', steps: [{ k: 'fn', label: 'espera', run: () => new Promise((res) => (soltar = () => res({ ok: true }))) }] })
  await new Promise((res) => setTimeout(res, 20))
  const total = MAX_JOBS + 15
  const ids = Array.from({ length: total }, (_, n) => jobs.add({ kind: 'install', title: 't' + n, steps: [{ k: 'fn', label: 'x', run: async () => (ordem.push(n), { ok: true }) }] }).id)
  const lista = jobs.list()
  expect(ids.every((id) => lista.some((j) => j.id === id && j.state === 'queued'))).toBe(true)
  expect(lista.some((j) => j.title === 'trava' && j.state === 'running')).toBe(true)
  soltar()
  await new Promise<void>((res) => {
    const iv = setInterval(() => {
      if (ordem.length === total) {
        clearInterval(iv)
        res()
      }
    }, 10)
  })
  expect(ordem).toEqual(Array.from({ length: total }, (_, n) => n))
  // Com tudo terminado, uma tarefa nova tira as terminadas mais antigas até caber.
  jobs.add({ kind: 'install', title: 'nova', steps: [] })
  expect(jobs.list().length).toBe(MAX_JOBS)
  expect(jobs.list()[0]!.title).toBe('nova')
})

test('fila: cancelar enquanto espera a aprovação deixa a tarefa cancelada', async () => {
  const jobs = createJobs({ exec: noExec })
  const j = jobs.add({ kind: 'update', title: 'u', steps: [{ k: 'fn', label: 'pede', run: async () => ({ approval: { command: 'x', sha256: 'abc' } }) }] })
  await new Promise((res) => setTimeout(res, 30))
  expect(jobs.list().find((x) => x.id === j.id)!.state).toBe('waiting')
  expect(jobs.cancel(j.id)).toBe(true)
  await new Promise((res) => setTimeout(res, 30))
  expect(jobs.list().find((x) => x.id === j.id)!.state).toBe('canceled')
})

test('ações: passo com senha vira "copie e rode"; plano em inglês', () => {
  expect(toJobStep({ type: 'shell', cmd: 'sudo apt-get install -y git' }).k).toBe('copy')
  expect(toJobStep({ type: 'shell', cmd: 'claude plugin install a@b' }).k).toBe('shell')
  expect(toJobStep({ type: 'msg', text: 'oi' }).k).toBe('note')
  const ctx = ctxFor(tmp())
  const ops = createOps({ ctx, claude: {} as never, exec: noExec, trash: async () => true, registry: { unmark() {} } })
  const index = indexCatalog(cat)
  const pt = ops.installPlan(['comfyui'], cat, index, { lang: 'pt', pc: null })
  const en = ops.installPlan(['comfyui'], cat, index, { lang: 'en', pc: null })
  const note = (p: typeof pt) => p.steps.find((s) => s.k === 'note')?.text || ''
  expect(pt.steps.some((s) => s.k === 'header' && s.itemId === 'comfyui')).toBe(true)
  expect(note(pt)).not.toBe(note(en))
  expect(note(en)).toMatch(/page|Download/i)
  const repo = ops.installPlan(['open-webui'], cat, index, { lang: 'pt', pc: null })
  expect(repo.steps.filter((s) => s.cwd).every((s) => s.cwd!.startsWith(ctx.base)), 'pastas com o separador do sistema').toBe(true)
})

test('PATH: inclui as pastas comuns e acha programas', () => {
  const p = buildPath({ os: 'linux', home: '/h', env: { PATH: '/x' }, loginPath: '/login' })
  expect(p.startsWith('/login:/x')).toBe(true)
  expect(p).toContain('/h/.local/bin')
  expect(which('definitivamente-nao-existe-xyz', { os: 'linux', path: p })).toBeNull()
  // O separador e as barras são os do sistema pedido, mesmo simulando outro (o CI roda nos três).
  const w = buildPath({ os: 'win', home: 'C:\\h', env: { Path: 'C:\\x' }, loginPath: null })
  expect(w.startsWith('C:\\x;')).toBe(true)
  expect(w.split(';')).toContain('C:\\h\\.local\\bin')
  // Achar um programa de verdade depende do disco deste computador.
  if (process.platform === 'win32') expect(which('cmd', { os: 'win', path: join(process.env.SystemRoot || 'C:\\Windows', 'System32') })).toBeTruthy()
  else expect(which('sh', { os: 'linux', path: '/bin:/usr/bin' })).toBeTruthy()
})
