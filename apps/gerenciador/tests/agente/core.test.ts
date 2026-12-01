// App tests without opening a window: language, catalog, usage, bridge, scanner, actions and queue.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { currentOS } from '@specialist-agent/core/hardware'
import { buildMatchIndex, loadCatalog, loadFeed, localize, mcpNameFromCommand, one, refreshCatalog, refreshFeed } from '../../src/agente/catalog'
import { createClaude, parseJsonOut, parseTokenCost } from '../../src/agente/claude'
import { createEnv } from '../../src/agente/env'
import type { ExecLike } from '../../src/agente/exec'
import { buildPath, createExec, inseguroNoCmd, which } from '../../src/agente/exec'
import { emOperacao, readFrontmatter, readGitInfo, repoFromUrl } from '../../src/agente/files'
import { APROVACAO_MS, MAX_JOBS, createJobs, stripAnsi } from '../../src/agente/jobs'
import { detectLang, resolveLang } from '../../src/agente/lang'
import { createOps, toJobStep } from '../../src/agente/ops'
import { createScanner } from '../../src/agente/scanner'
import { S, catalogStatus, cmpVersion, httpsRemote, pluginStatus, worst } from '../../src/agente/status'
import { createUsage, dayOf, eventsFromLine } from '../../src/agente/usage'
import { usageOf } from '../../src/interface/src/state/derived'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-app-'))
const ctxFor = (home: string) => createEnv({ home, os: 'linux', env: {} })
const { cat } = loadCatalog(ctxFor(tmp()))
const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))

// Fake executor: no program exists (forces the path through the files).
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
  writeFileSync(ctx.catalogCache, JSON.stringify({ ...JSON.parse(JSON.stringify(cat)), atualizadoEm: new Date().toISOString() }))
  expect(loadCatalog(ctx).origin).toBe('cache')
  // date in the future: cache rejected (otherwise the legitimate catalogs would always be "older")
  writeFileSync(ctx.catalogCache, JSON.stringify({ ...JSON.parse(JSON.stringify(cat)), atualizadoEm: '2999-01-01' }))
  expect(loadCatalog(ctx).origin).toBe('bundled')
  writeFileSync(ctx.catalogCache, '{ estragado')
  expect(loadCatalog(ctx).origin).toBe('bundled')
})

test('catálogo que vem junto abre mesmo com o relógio atrasado', () => {
  const futuro = JSON.stringify({ ...JSON.parse(JSON.stringify(cat)), atualizadoEm: '2999-01-01' })
  expect(loadCatalog(ctxFor(tmp()), futuro).origin).toBe('bundled')
})

describe('catálogo e feed baixados', () => {
  const resp = (corpo: unknown) => async () => new Response(JSON.stringify(corpo), { status: 200 })
  const novo = (extra: object) => ({ ...JSON.parse(JSON.stringify(cat)), atualizadoEm: new Date().toISOString(), ...extra })

  test('catálogo de outro site é recusado e não vai para o cache', async () => {
    const ctx = ctxFor(tmp())
    expect(await refreshCatalog(ctx, cat, resp(novo({ site: 'https://outro.example' })))).toBeNull()
    expect(existsSync(ctx.catalogCache)).toBe(false)
    expect(await refreshCatalog(ctx, cat, resp(novo({})))).not.toBeNull()
  })

  test('site do catálogo atual sem https não é usado', async () => {
    const fetchImpl = vi.fn(resp(novo({})))
    expect(await refreshCatalog(ctxFor(tmp()), { ...cat, site: 'http://specialistagent.com.br' }, fetchImpl)).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  test('catálogo com data no futuro é recusado', async () => {
    const ctx = ctxFor(tmp())
    expect(await refreshCatalog(ctx, cat, resp(novo({ atualizadoEm: '2999-01-01' })))).toBeNull()
    expect(existsSync(ctx.catalogCache)).toBe(false)
  })

  test('feed mais velho que o atual não sobrescreve o cache', async () => {
    const ctx = ctxFor(tmp())
    const atual = { versao: 1, afiliados: {}, apoio: {}, app: {}, geradoEm: '2026-11-20T00:00:00Z' } as never
    const velho = { versao: 1, afiliados: {}, apoio: {}, app: {}, geradoEm: '2026-11-01T00:00:00Z' }
    expect(await refreshFeed(ctx, cat.site, resp(velho), atual)).toBeNull()
    expect(existsSync(ctx.feedCache)).toBe(false)
    const maisNovo = { ...velho, geradoEm: '2026-11-21T00:00:00Z' }
    expect(await refreshFeed(ctx, cat.site, resp(maisNovo), atual)).toMatchObject({ geradoEm: maisNovo.geradoEm })
    expect(existsSync(ctx.feedCache)).toBe(true)
  })

  test('feed com data mais de 1 dia no futuro é recusado', async () => {
    const ctx = ctxFor(tmp())
    const atual = { versao: 1, afiliados: {}, apoio: {}, app: {}, geradoEm: '2026-11-20T00:00:00Z' } as never
    expect(await refreshFeed(ctx, cat.site, resp({ versao: 1, afiliados: {}, apoio: {}, app: {}, geradoEm: '2999-01-01T00:00:00Z' }), atual)).toBeNull()
    expect(existsSync(ctx.feedCache)).toBe(false)
  })

  test('feed em cache com data no futuro ou ilegível é descartado e não trava a atualização', async () => {
    for (const geradoEm of ['2999-01-01T00:00:00Z', 'lixo']) {
      const ctx = ctxFor(tmp())
      mkdirSync(ctx.data, { recursive: true })
      writeFileSync(ctx.feedCache, JSON.stringify({ versao: 1, afiliados: {}, apoio: {}, app: {}, geradoEm }))
      const bundled = { versao: 1, afiliados: {}, apoio: {}, app: {}, geradoEm: '2026-11-01T00:00:00Z' } as never
      expect(loadFeed(ctx, bundled)).toBe(bundled)
      const legitimo = { versao: 1, afiliados: {}, apoio: {}, app: {}, geradoEm: '2026-11-21T00:00:00Z' }
      expect(await refreshFeed(ctx, cat.site, resp(legitimo), JSON.parse(readFileSync(ctx.feedCache, 'utf8')))).toMatchObject({ geradoEm: legitimo.geradoEm })
    }
  })
})

test('uso: lê skills, conectores, agentes e comandos do histórico', () => {
  const at = '2026-10-20T15:00:00.000Z'
  const skill = JSON.stringify({ type: 'assistant', timestamp: at, message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'superpowers:brainstorming' } }, { type: 'tool_use', name: 'mcp__playwright__browser_click', input: {} }, { type: 'tool_use', name: 'mcp__plugin_chrome-devtools-mcp_chrome__click', input: {} }, { type: 'tool_use', name: 'Agent', input: { subagent_type: 'Explore' } }] } })
  const ev = eventsFromLine(skill)!
  expect(ev.keys).toEqual(['skill:superpowers:brainstorming', 'mcp:playwright', 'plugin:chrome-devtools-mcp_chrome', 'agent:Explore'])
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
  const usageForEntry = (e: object, t: typeof t30) => usageOf(e as Parameters<typeof usageOf>[0], t) // the window's rule, the only one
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
  // The claude command fails to remove the connector: it stays enabled and is not stored as disabled.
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
  // Clone with --separate-git-dir: the .git file points to the git folder with an absolute path.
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
  // The first one holds the queue; the others wait their turn.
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
  // With everything finished, a new job removes the oldest finished ones until it fits.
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
  // The separator and the slashes are those of the requested system, even when simulating another (CI runs on all three).
  const w = buildPath({ os: 'win', home: 'C:\\h', env: { Path: 'C:\\x' }, loginPath: null })
  expect(w.startsWith('C:\\x;')).toBe(true)
  expect(w.split(';')).toContain('C:\\h\\.local\\bin')
  // Finding a real program depends on this computer's disk.
  if (process.platform === 'win32') expect(which('cmd', { os: 'win', path: join(process.env.SystemRoot || 'C:\\Windows', 'System32') })).toBeTruthy()
  else expect(which('sh', { os: 'linux', path: '/bin:/usr/bin' })).toBeTruthy()
})

describe('configuração do Claude Code: nunca perder e sempre ter volta (R1, R2, R16)', () => {
  const cfg = { type: 'stdio', command: 'npx', args: ['a@latest'], env: { K: '1' } }
  const lerArq = (p: string) => readFileSync(p, 'utf8')
  function casa() {
    const ctx = ctxFor(tmp())
    mkdirSync(ctx.claudeDir, { recursive: true })
    mkdirSync(join(ctx.data, 'disabled'), { recursive: true })
    return { ctx, claude: createClaude(ctx, noExec) }
  }

  test('~/.claude.json ilegível: setMcp, removeMcp e editMcp param com o caminho e o arquivo fica igual', async () => {
    for (const ruim of ['{\n // x\n "mcpServers": {} }', '{"mcpServers":{"m":{}},}', '[]', '']) {
      const { ctx, claude } = casa()
      writeFileSync(ctx.claudeJson, ruim)
      writeFileSync(ctx.disabledMcp, JSON.stringify({ guardado: cfg }))
      for (const r of [await claude.setMcp('m', false), await claude.setMcp('guardado', true), await claude.removeMcp('m')]) {
        expect(r.ok, ruim).toBe(false)
        expect(r.out).toContain(ctx.claudeJson)
      }
      expect(lerArq(ctx.claudeJson)).toBe(ruim)
      expect(JSON.parse(lerArq(ctx.disabledMcp))).toEqual({ guardado: cfg })
      expect(existsSync(ctx.claudeJson + '.sa-bak')).toBe(false)
    }
  })

  test('settings.json ilegível: setPlugin para com o caminho; erro de leitura que não é arquivo ausente também', async () => {
    const { ctx, claude } = casa()
    const ruim = '{ "enabledPlugins": {}, // x\n}'
    writeFileSync(ctx.settingsJson, ruim)
    const r = await claude.setPlugin('a@b', false)
    expect(r.ok).toBe(false)
    expect(r.out).toContain(ctx.settingsJson)
    expect(lerArq(ctx.settingsJson)).toBe(ruim)
    rmSync(ctx.settingsJson)
    mkdirSync(ctx.settingsJson)
    expect((await claude.setPlugin('a@b', false)).out).toContain(ctx.settingsJson)
    expect(existsSync(ctx.settingsJson)).toBe(true)
  })

  test('disabled/mcp.json ilegível: desligar não grava a configuração por cima e o conector continua ligado', async () => {
    const { ctx, claude } = casa()
    writeFileSync(ctx.claudeJson, JSON.stringify({ mcpServers: { m: cfg } }))
    const ruim = '{ "supabase": {}, }'
    writeFileSync(ctx.disabledMcp, ruim)
    for (const r of [await claude.setMcp('m', false), await claude.removeMcp('m')]) {
      expect(r.ok).toBe(false)
      expect(r.out).toContain(ctx.disabledMcp)
    }
    expect(lerArq(ctx.disabledMcp)).toBe(ruim)
    expect(JSON.parse(lerArq(ctx.claudeJson)).mcpServers.m).toEqual(cfg)
  })

  test('JSON com BOM é lido e regravado', async () => {
    const { ctx, claude } = casa()
    writeFileSync(ctx.claudeJson, '﻿' + JSON.stringify({ outro: 1, mcpServers: { m: cfg } }))
    expect((await claude.setMcp('m', false)).ok).toBe(true)
    expect(JSON.parse(lerArq(ctx.claudeJson)).outro).toBe(1)
    expect(JSON.parse(lerArq(ctx.disabledMcp)).m).toEqual(cfg)
  })

  test('.sa-bak: o conteúdo de antes, uma só por operação; a operação seguinte troca a cópia; arquivo novo não tem cópia', async () => {
    const { ctx, claude } = casa()
    const original = JSON.stringify({ outro: 1, mcpServers: { a: cfg, b: cfg } })
    writeFileSync(ctx.claudeJson, original)
    writeFileSync(ctx.settingsJson, '{"enabledPlugins":{}}')
    await emOperacao(async () => {
      await claude.setMcp('a', false)
      await claude.setMcp('b', false)
      await claude.setPlugin('p@m', true)
    })
    expect(lerArq(ctx.claudeJson + '.sa-bak')).toBe(original)
    expect(lerArq(ctx.settingsJson + '.sa-bak')).toBe('{"enabledPlugins":{}}')
    const meio = lerArq(ctx.claudeJson)
    await emOperacao(() => claude.setMcp('a', true))
    expect(lerArq(ctx.claudeJson + '.sa-bak')).toBe(meio)
    // Without existing before, there is nothing to copy.
    const nova = casa()
    await nova.claude.setPlugin('p@m', true)
    expect(existsSync(nova.ctx.settingsJson)).toBe(true)
    expect(existsSync(nova.ctx.settingsJson + '.sa-bak')).toBe(false)
  })

  test.skipIf(process.platform === 'win32')('o arquivo regravado e a cópia mantêm o modo; a configuração guardada de um conector nasce 600', async () => {
    const { ctx, claude } = casa()
    writeFileSync(ctx.claudeJson, JSON.stringify({ mcpServers: { m: cfg } }))
    chmodSync(ctx.claudeJson, 0o640)
    await claude.setMcp('m', false)
    expect(statSync(ctx.claudeJson).mode & 0o777).toBe(0o640)
    expect(statSync(ctx.claudeJson + '.sa-bak').mode & 0o777).toBe(0o640)
    expect(statSync(ctx.disabledMcp).mode & 0o777).toBe(0o600)
  })
})

describe('fila: cancelar e limites de tempo (R10, R11)', () => {
  const LONGO = 'setTimeout(() => {}, 60000)'
  const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const ate = async (cond: () => boolean, ms = 8000) => {
    const fim = Date.now() + ms
    while (!cond() && Date.now() < fim) await espera(20)
    return cond()
  }

  test('cancelar mata só os processos que os passos da tarefa abriram (exec e fn); o que abriu fora da fila segue', async () => {
    const exec = createExec({ os: currentOS(process.platform), env: process.env, home: tmp() })
    const fora = exec.run(process.execPath, ['-e', LONGO])
    const jobs = createJobs({ exec })
    try {
      // exec step.
      const a = jobs.add({ kind: 'update', title: 'a', steps: [{ k: 'exec', file: process.execPath, args: ['-e', LONGO] }] })
      expect(await ate(() => jobs.list().find((j) => j.id === a.id)!.state === 'running')).toBe(true)
      await espera(300)
      expect(jobs.cancel(a.id)).toBe(true)
      // If the step's process had not died, the queue would be stuck for 60 s.
      expect(await ate(() => !jobs.busy())).toBe(true)
      // fn step, which opens the process through the agent's common executor.
      let iniciou = false
      const b = jobs.add({
        kind: 'update',
        title: 'b',
        steps: [{ k: 'fn', label: 'fn', run: async () => ((iniciou = true), { ok: (await exec.run(process.execPath, ['-e', LONGO])).code === 0 }) }],
      })
      expect(await ate(() => iniciou)).toBe(true)
      await espera(300)
      expect(jobs.cancel(b.id)).toBe(true)
      expect(await ate(() => !jobs.busy())).toBe(true)
      expect(jobs.list().find((j) => j.id === b.id)!.state).toBe('canceled')
      // The process opened outside the queue (like the scan's) is still alive.
      expect(await Promise.race([fora.then(() => 'morreu'), espera(500).then(() => 'vivo')])).toBe('vivo')
    } finally {
      exec.killAll()
      await fora
    }
  })

  describe('limites do passo exec e shell (relógio falso)', () => {
    afterEach(() => vi.useRealTimers())

    /** An executor whose process only ends when the agent kills it, and that speaks when the test says so. */
    function execPreso() {
      const mortos: string[] = []
      const soltar: (() => void)[] = []
      const falas: ((texto: string) => void)[] = []
      const roda = (_a: unknown, ...resto: unknown[]) => {
        const opcoes = resto.at(-1) as { onData?: (t: string) => void } | undefined
        return new Promise<{ code: number | null; out: string; err: string }>((fim) => {
          if (opcoes?.onData) falas.push(opcoes.onData)
          soltar.push(() => fim({ code: null, out: '', err: '' }))
        })
      }
      const exec: ExecLike = {
        ...noExec,
        tool: roda as ExecLike['tool'],
        shell: roda as ExecLike['shell'],
        comGrupo: (_g, fn) => fn(),
        matarGrupo: (g) => {
          mortos.push(g)
          soltar.splice(0).forEach((f) => f())
        },
      }
      return { exec, mortos, falas }
    }
    const MIN = 60_000
    const rodar = async (passo: Record<string, unknown>) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const presa = execPreso()
      const jobs = createJobs({ exec: presa.exec })
      const j = jobs.add({ kind: 'install', title: 't', steps: [{ k: 'header', itemId: 'a', label: 'A' }, { k: 'shell', cmd: 'espera', ...passo } as never] })
      await vi.advanceTimersByTimeAsync(1)
      await vi.advanceTimersByTimeAsync(1)
      const ver = () => jobs.list().find((x) => x.id === j.id)!
      return { ...presa, ver, passo: (ms: number) => vi.advanceTimersByTimeAsync(ms) }
    }

    test('15 minutos sem nenhuma saída: o passo morre, fica error e o log cita o limite', async () => {
      const t = await rodar({})
      await t.passo(15 * MIN - 1000)
      expect(t.ver().state).toBe('running')
      expect(t.mortos).toEqual([])
      await t.passo(1000)
      expect(t.mortos).toEqual([t.ver().id])
      expect(t.ver().state).toBe('error')
      expect(t.ver().steps[1]!.state).toBe('error')
      expect(t.ver().log.some((l) => l.startsWith('!') && /15 min/.test(l))).toBe(true)
    })

    test('com saída de tempos em tempos o passo vive até as 2 horas, e então morre com a linha no log', async () => {
      const t = await rodar({})
      for (let i = 0; i < 11; i++) {
        await t.passo(10 * MIN)
        t.falas.forEach((fala) => fala('ainda trabalhando\n'))
      }
      expect(t.ver().state).toBe('running')
      await t.passo(10 * MIN)
      expect(t.ver().state).toBe('error')
      expect(t.mortos).toHaveLength(1)
      expect(t.ver().log.some((l) => l.startsWith('!') && /2 h/.test(l))).toBe(true)
    })

    test('o timeout do próprio passo vale no lugar dos dois limites', async () => {
      const curto = await rodar({ timeout: 5000 })
      await curto.passo(4000)
      expect(curto.ver().state).toBe('running')
      await curto.passo(1000)
      expect(curto.ver().state).toBe('error')
      expect(curto.ver().log.some((l) => l.startsWith('!') && /5 s/.test(l))).toBe(true)
      vi.useRealTimers()
      // Longer than 15 minutes: the silence limit does not apply.
      const longo = await rodar({ timeout: 3 * 60 * MIN })
      await longo.passo(2 * 60 * MIN + 30 * MIN)
      expect(longo.ver().state).toBe('running')
      await longo.passo(30 * MIN)
      expect(longo.ver().state).toBe('error')
      expect(longo.ver().log.some((l) => l.startsWith('!') && /3 h/.test(l))).toBe(true)
    })
  })
})

describe('issue 127: shell do Windows, processo teimoso e aprovação sem resposta', () => {
  test('inseguroNoCmd marca & | % " ^ < > ! e quebra de linha, e deixa passar o argumento comum', () => {
    for (const a of ['{"u":"x"}', 'a&echo PWN', 'a|b', '%PATH%', 'a^b', 'a<b', 'a>b', 'a!b', 'a\nb']) expect(inseguroNoCmd(a)).toBe(true)
    for (const a of ['--version', 'mcp', 'a b', 'x(y)', 'k=v,w;z', '-s', 'user']) expect(inseguroNoCmd(a)).toBe(false)
  })

  // The .cmd only really exists on Windows (on Linux the path built with a backslash does not exist).
  test.skipIf(process.platform !== 'win32')('shim .cmd sem script: argumento com & | % " não vai ao cmd.exe, o seguro roda', async () => {
    const dir = tmp()
    writeFileSync(join(dir, 'claude.cmd'), '@echo off\r\necho oi\r\n')
    const exec = createExec({ os: 'win', env: process.env, home: dir, path: dir })
    for (const arg of ['{"u":"https://x?a=1&b=2"}', 'a|b', '%PATH%', 'a^b', 'a&echo PWN']) {
      const r = await exec.tool('claude', ['mcp', 'add-json', arg])
      expect(r.missing).toBe(true)
      expect(r.err).toMatch(/inseguro/)
    }
    for (const arg of ['--version', 'a b', 'x(y)', 'k=v,w;z']) {
      const r = await exec.tool('claude', [arg])
      expect(r.missing).toBeFalsy()
      expect(r.out).toMatch(/oi/)
    }
  })

  // Grandchild that holds the output: on Windows only with a bash-like shell (Git Bash); without bash the test does not apply.
  // The System32 bash.exe is only the WSL shortcut: with no distribution installed it exists and exits with an error.
  const bash = () => createExec({ os: currentOS(process.platform), env: process.env, home: tmp(), carenciaMs: 200 })
  const comBash = bash().has('bash') && spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8', timeout: 20000, windowsHide: true }).stdout?.trim() === 'ok'

  test.skipIf(!comBash)('o passo termina quando o processo sai mas um neto segura a saída aberta', async () => {
    const exec = bash()
    const t0 = Date.now()
    const r = await exec.run('bash', ['-c', '(sleep 4) & echo PAI'])
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/PAI/)
    expect(Date.now() - t0).toBeLessThan(3000)
  })

  test.skipIf(!comBash)('o neto que fala depois do fim não chega ao onData (nem rearma relógio)', async () => {
    const exec = bash()
    const vistos: string[] = []
    const r = await exec.run('bash', ['-c', '(sleep 1; echo NETO-FALOU; sleep 1) & echo PAI'], { onData: (t) => vistos.push(t) })
    expect(r.code).toBe(0)
    const antes = vistos.join('')
    await new Promise((res) => setTimeout(res, 1500))
    expect(antes).toMatch(/PAI/)
    expect(vistos.join('')).toBe(antes)
    expect(vistos.join('')).not.toMatch(/NETO-FALOU/)
  })

  test.skipIf(process.platform === 'win32')('processo que ignora SIGTERM leva SIGKILL ao estourar o tempo', async () => {
    const exec = createExec({ os: currentOS(process.platform), env: process.env, home: tmp(), carenciaMs: 200 })
    const t0 = Date.now()
    // The limit is loose so node has already installed the SIGTERM handler (slow CI).
    const r = await exec.run(process.execPath, ['-e', "process.on('SIGTERM',()=>{});setTimeout(()=>{},60000)"], { timeout: 1500 })
    expect(r.signal).toBe('SIGKILL')
    expect(Date.now() - t0).toBeLessThan(6000)
  })

  describe('aprovação (relógio falso)', () => {
    afterEach(() => vi.useRealTimers())
    const pedeAprovacao = async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const jobs = createJobs({ exec: noExec })
      const j = jobs.add({ kind: 'install', title: 't', steps: [{ k: 'fn', label: 'x', run: async () => ({ approval: { kind: 'x' } as never }) }] })
      for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r))
      await vi.advanceTimersByTimeAsync(1)
      return { jobs, ver: () => jobs.list().find((x) => x.id === j.id)! }
    }

    test('sem resposta em 30 minutos a tarefa é negada e a fila anda', async () => {
      const { jobs, ver } = await pedeAprovacao()
      expect(ver().state).toBe('waiting')
      await vi.advanceTimersByTimeAsync(APROVACAO_MS - 1000)
      expect(ver().state).toBe('waiting')
      await vi.advanceTimersByTimeAsync(1000)
      expect(ver().state).toBe('error')
      expect(jobs.busy()).toBe(false)
    })

    test('negarAprovacoes (última janela fechou) nega na hora', async () => {
      const { jobs, ver } = await pedeAprovacao()
      jobs.negarAprovacoes()
      await vi.advanceTimersByTimeAsync(1)
      expect(ver().state).toBe('error')
      expect(jobs.busy()).toBe(false)
      expect(ver().log.join('')).toMatch(/Nenhuma janela/)
    })
  })
})
