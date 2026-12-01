// Roll back, skip version and what's new: what is stored before updating, the rollback steps, the warning
// hidden only for the skipped version and the release notes. All with a temporary folder, fake commands and network.
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { decodeCode } from '@specialist-agent/core/codes'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, StatusInfo } from '../../src/shared/types'
import { criarRpc } from '../../src/agente/rpc'
import { arquivoVersoes, capturar, comIgnoradas, comoVolta, criarVersoes, novidades, pacotesPip, passosVoltar, paginaDaVersao, versoesDoFreeze } from '../../src/agente/versoes'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-versoes-'))
const SHA = '9f2c1ab3d4e5f60718293a4b5c6d7e8f90a1b2c3'
const NOVO = '1111111222222233333334444444555555566666'
const T = { rollback: (x: string) => `Voltar ${x}`, rollbackPage: (x: string, v: string) => `Baixe ${v} de ${x}` }
const can = { toggle: true, update: true, remove: true, open: true }
const skill: Entry = { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit: SHA, remote: 'https://github.com/brockmartin/roblox-game-skill.git', path: '/casa/.claude/skills/roblox-game', can }
const npmProg: Entry = { key: 'program:ccusage', source: 'program', id: 'ccusage', itemId: 'ccusage', kind: 'cli', name: 'ccusage', enabled: null, npm: 'ccusage', version: '15.2.0', can }
const pasta: Entry = { key: 'folder:kokoro', source: 'folder', id: 'kokoro', itemId: 'kokoro', kind: 'lib', name: 'Kokoro', enabled: null, path: '/casa/SpecialistAgent/kokoro', can }
const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }
const mcp: Entry = { key: 'mcp:playwright', source: 'mcp', id: 'playwright', itemId: 'playwright-mcp', kind: 'mcp', name: 'Playwright', enabled: true, version: 'latest', can }
const item = (id: string, extra: Partial<CatalogItem> = {}) => ({ id, repo: 'dono/' + id, i: { t: 'cmd', c: [] }, ...extra }) as unknown as CatalogItem
const byId: Record<string, CatalogItem> = {
  roblox: item('roblox', { repo: 'brockmartin/roblox-game-skill' }),
  ccusage: item('ccusage', { repo: 'ryoppippi/ccusage' }),
  kokoro: item('kokoro', { repo: 'hexgrad/kokoro', i: { t: 'pip', dir: 'kokoro', pkgs: '"kokoro>=0.9.4" soundfile' } }),
  superpowers: item('superpowers', { repo: 'obra/superpowers' }),
}

/** Fake uv pip freeze. */
const exec = { tool: async (cmd: string, args: string[]) => ({ code: 0, err: '', out: cmd === 'uv' && args[1] === 'freeze' ? 'Kokoro==0.9.4\nsoundfile==0.12.1\ntorch==2.5.0\n' : '' }) }

describe('o que é guardado antes de atualizar', () => {
  test('commit, versão do npm e do plugin; "latest" e nada não contam', () => {
    expect(capturar(skill, byId.roblox, { codigo: 'SA-x' })).toMatchObject({ commit: SHA, version: null, repo: 'brockmartin/roblox-game-skill', code: 'SA-x' })
    expect(capturar(npmProg, byId.ccusage, { codigo: 'SA-x' })).toMatchObject({ npm: 'ccusage', version: '15.2.0' })
    expect(capturar(plugin, byId.superpowers, { codigo: '' })?.version).toBe('6.3.1')
    expect(capturar(mcp, null, { codigo: '' })).toBeNull()
    expect(capturar({ ...skill, commit: 'não é commit' }, null, { codigo: '' })).toBeNull()
  })

  test('pip: só os pacotes do item, com a versão do freeze', () => {
    expect(pacotesPip('"kokoro>=0.9.4" soundfile torch[cuda]==2.5')).toEqual(['kokoro', 'soundfile', 'torch'])
    expect(versoesDoFreeze('Kokoro==0.9.4\nsoundfile==0.12.1\nnumpy==2.0\n', ['kokoro', 'soundfile'])).toEqual({ kokoro: '0.9.4', soundfile: '0.12.1' })
  })

  test('guarda até 5 por item, com o código SA- do plano; voltar tira a usada; ignorar fica gravado', async () => {
    const ctx = { data: tmp() }
    let dia = 1
    const v = criarVersoes({ ctx, exec: exec as never, agora: () => new Date(`2026-11-0${dia++}T12:00:00Z`) })
    const codigo = await v.antesDeAtualizar([skill, pasta], byId)
    expect(decodeCode(codigo)).toEqual(['roblox', 'kokoro'])
    expect(v.anterior(pasta.key)?.pip).toEqual({ kokoro: '0.9.4', soundfile: '0.12.1' })
    for (let i = 0; i < 6; i++) await v.antesDeAtualizar([{ ...skill, commit: String(i).repeat(40) }], byId)
    const gravado = JSON.parse(readFileSync(arquivoVersoes(ctx), 'utf8'))
    expect(gravado.anteriores[skill.key]).toHaveLength(5)
    expect(v.anterior(skill.key)?.commit).toBe('5'.repeat(40))
    v.usada(skill.key)
    expect(v.anterior(skill.key)?.commit).toBe('4'.repeat(40))
    v.ignorar(plugin.key, '6.4.2')
    expect(criarVersoes({ ctx }).ignoradas()).toEqual({ [plugin.key]: '6.4.2' })
    v.ignorar(plugin.key, null)
    expect(criarVersoes({ ctx }).ignoradas()).toEqual({})
  })
})

describe('voltar versão', () => {
  const guardada = (e: Entry, extra = {}) => ({ ...capturar(e, byId[e.itemId || ''], { codigo: 'SA-x' })!, ...extra })

  test('git volta com reset --keep (nada é apagado), npm com pacote@versão, pip com as versões guardadas', () => {
    expect(comoVolta(guardada(skill), skill)).toBe('git')
    expect(passosVoltar(guardada(skill), skill, T)[1]).toMatchObject({ k: 'exec', file: 'git', args: ['-C', expect.stringContaining('roblox-game'), 'reset', '--keep', SHA] })
    expect(passosVoltar(guardada(npmProg), npmProg, T)[1]).toEqual({ k: 'exec', file: 'npm', args: ['install', '-g', 'ccusage@15.2.0'], label: 'Voltar ccusage' })
    const p = { ...capturar(pasta, byId.kokoro, { codigo: '', pip: { kokoro: '0.9.4', soundfile: '0.12.1' } })! }
    expect(comoVolta(p, pasta)).toBe('pip')
    expect(passosVoltar(p, pasta, T)[1]).toMatchObject({ k: 'shell', cmd: 'uv pip install --torch-backend=auto "kokoro==0.9.4" "soundfile==0.12.1"', cwd: pasta.path })
  })

  test('plugin e programa sem npm: a página da versão no GitHub, como passo da pessoa', () => {
    const v = guardada(plugin)
    expect(comoVolta(v, plugin)).toBe('pagina')
    expect(passosVoltar(v, plugin, T)[1]).toEqual({ k: 'open', url: paginaDaVersao('obra/superpowers', '6.3.1'), label: 'Baixe 6.3.1 de Superpowers' })
    expect(paginaDaVersao('obra/superpowers', '6.3.1')).toBe('https://github.com/obra/superpowers/releases?q=6.3.1&expanded=true')
    expect(comoVolta(v, skill)).toBeNull()
    expect(comoVolta(null, skill)).toBeNull()
  })
})

describe('ignorar uma versão', () => {
  test('esconde só a versão ignorada; a próxima volta a avisar', () => {
    const st: Record<string, StatusInfo> = { a: { status: 'atualizar', latest: '6.4.2' }, b: { status: 'atualizar', latest: '7.0.0' }, c: { status: 'atualizado' } }
    const r = comIgnoradas(st, { a: '6.4.2', b: '6.4.2', c: '1.0' })
    expect(r.a).toEqual({ status: 'atualizado', latest: '6.4.2', ignored: '6.4.2' })
    expect(r.b.status).toBe('atualizar')
    expect(r.c).toEqual({ status: 'atualizado' })
  })
})

describe('novidades', () => {
  test('por commit: link de comparação, sem chamar a rede', async () => {
    let chamou = false
    const c = await novidades(skill, byId.roblox, { status: 'atualizar', latest: NOVO.slice(0, 7) }, null, async () => ((chamou = true), new Response('{}')), 'pt')
    expect(c?.compare).toBe(`https://github.com/brockmartin/roblox-game-skill/compare/${SHA}...1111111`)
    expect(chamou).toBe(false)
  })

  test('por versão: notas da Release, só texto, e link só do próprio repositório', async () => {
    const pedidos: string[] = []
    const f = async (url: string) => {
      pedidos.push(url)
      if (url.endsWith('/tags/v6.4.2')) return new Response('', { status: 404 })
      return Response.json({ name: 'v6.4.2', body: '## Novo\n<script>alert(1)</script>- skill nova', html_url: 'https://evil.example/x' })
    }
    const c = await novidades(plugin, byId.superpowers, { status: 'atualizar', latest: '6.4.2' }, null, f, 'pt')
    expect(pedidos).toEqual(['https://api.github.com/repos/obra/superpowers/releases/tags/v6.4.2', 'https://api.github.com/repos/obra/superpowers/releases/tags/6.4.2'])
    expect(c).toMatchObject({ title: 'v6.4.2', to: '6.4.2', url: 'https://github.com/obra/superpowers/releases' })
    expect(c?.notes).toBe('## Novo\nalert(1)- skill nova')
  })

  test('tags da versão dão 404: não usa a última Release (seria texto de outra versão)', async () => {
    const pedidos: string[] = []
    const f = async (url: string) => {
      pedidos.push(url)
      return url.endsWith('/latest') ? Response.json({ name: 'v9.9.9', body: 'outra versão' }) : new Response('', { status: 404 })
    }
    const c = await novidades(plugin, byId.superpowers, { status: 'atualizar', latest: '6.4.2' }, null, f, 'pt')
    expect(pedidos.some((u) => u.endsWith('/latest'))).toBe(false)
    expect(c).toMatchObject({ to: '6.4.2', notes: null, title: null })
  })

  test('sem internet: só o link das versões; sem repositório: nada', async () => {
    const c = await novidades(plugin, byId.superpowers, { status: 'atualizar', latest: '6.4.2' }, null, undefined, 'en')
    expect(c).toMatchObject({ notes: null, url: 'https://github.com/obra/superpowers/releases' })
    expect(await novidades(mcp, null, null, null, undefined, 'pt')).toBeNull()
  })
})

describe('chamadas da janela', () => {
  function montar() {
    const versoes = criarVersoes({ ctx: { data: tmp() } })
    const jobs: { kind: string; steps: unknown[]; targets: string[] }[] = []
    const ordem: string[] = []
    const entries = [skill, plugin]
    const c = {
      index: { byId },
      catalog: {},
      hw: null,
      versoes: { ...versoes, antesDeAtualizar: async (l: Entry[], b: Record<string, CatalogItem>) => (ordem.push('guardou'), versoes.antesDeAtualizar(l, b)) },
      entryByKey: (k: string) => entries.find((e) => e.key === k) || null,
      ops: { updateSteps: (e: Entry) => [{ k: 'header', key: e.key, label: e.name }, { k: 'exec', file: 'git', args: ['pull'] }] },
      jobs: { add: (j: { kind: string; steps: unknown[]; targets: string[] }) => (ordem.push('fila'), jobs.push(j), { id: '1', ...j }) },
      statusInfo: () => ({ status: 'atualizar', latest: '6.4.2' }),
      pedidos: [] as unknown[][],
      handleRequest(...a: unknown[]) {
        this.pedidos.push(a)
      },
      pendingRequest: null,
      pushState: () => undefined,
      stateForWindow: () => ({ ok: true }),
    }
    const settings = { get: () => ({ lang: 'pt' }) }
    const rpc = criarRpc({ c, ctx: {}, settings, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    // Like the real window: with the window key.
    const janela = (metodo: string, ...args: unknown[]) => rpc.chamar(metodo, args, { idiomas: [], confirmado: true }) as Promise<any>
    return { rpc, jobs, ordem, versoes, janela, c }
  }

  test('atualizar guarda a versão antes de pôr na fila; voltar usa a guardada', async () => {
    const { jobs, ordem, janela, rpc, c } = montar()
    await janela('update', [skill.key])
    expect(ordem).toEqual(['guardou', 'fila'])
    // Without the window key, a rollback becomes a pending request and nothing goes to the queue.
    await expect(rpc.chamar('rollback', [skill.key], { idiomas: [], confirmado: false })).rejects.toThrow('confirmar')
    expect(c.pedidos.at(-1)).toEqual([[skill.key], 'link', 'rollback'])
    expect(jobs).toHaveLength(1)
    const job = await janela('rollback', skill.key)
    expect(job?.kind).toBe('rollback')
    expect(jobs.at(-1)!.steps[1]).toMatchObject({ file: 'git', args: expect.arrayContaining(['reset', '--keep', SHA]) })
    expect(await janela('rollback', plugin.key)).toBeNull()
  })

  test('ignorar confere a chave e a versão', async () => {
    const { rpc, versoes, janela } = montar()
    // Without the window key, not even the metadata changes (#131).
    await expect(rpc.chamar('ignoreVersion', [plugin.key, '6.4.2'], { idiomas: [], confirmado: false })).rejects.toThrow('confirmar')
    expect(versoes.ignoradas()).toEqual({})
    await janela('ignoreVersion', plugin.key, '6.4.2')
    expect(versoes.ignoradas()).toEqual({ [plugin.key]: '6.4.2' })
    await expect(janela('ignoreVersion', plugin.key, '6.4.2; rm -rf /')).rejects.toThrow()
    await expect(janela('ignoreVersion', 'nao:existe', '1.0')).rejects.toThrow()
  })
})
