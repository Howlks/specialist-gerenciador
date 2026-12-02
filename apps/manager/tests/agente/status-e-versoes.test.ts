// Update status and previous versions: pre-release, npm, git and marketplace failures (without saying
// "atualizado" without having checked) and the list of stored versions. All with a temporary folder and fake commands.
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { Catalog } from '../../src/shared/catalog'
import type { Entry } from '../../src/shared/types'
import { createClaude } from '../../src/agente/claude'
import { createController } from '../../src/agente/controller'
import { createEnv } from '../../src/agente/env'
import { type ExecLike, createExec } from '../../src/agente/exec'
import { createRegistry, createSettings } from '../../src/agente/store'
import { S, cmpVersion, createUpdater, npmOutdated } from '../../src/agente/status'
import { criarVersoes, novidades } from '../../src/agente/versoes'
import type { CatalogItem } from '../../src/shared/catalog'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-status-'))
const SHA = '9f2c1ab3d4e5f60718293a4b5c6d7e8f90a1b2c3'
const can = { toggle: true, update: true, remove: true, open: true }
const skill: Entry = { key: 'skill:x', source: 'skill', id: 'x', itemId: null, kind: 'skill', name: 'X', enabled: true, commit: SHA, remote: 'https://github.com/dono/x.git', path: '/casa/x', can }
const prog: Entry = { key: 'program:ccusage', source: 'program', id: 'ccusage', itemId: null, kind: 'cli', name: 'ccusage', enabled: null, npm: 'ccusage', version: '15.2.0', can }
const plugin: Entry = { key: 'plugin:p@m', source: 'plugin', id: 'p@m', itemId: null, kind: 'plugin', name: 'P', enabled: true, version: '1.0.0', can }
const cat = { itens: [] } as unknown as Catalog

type Saida = { code: number | null; out: string; err: string; missing?: boolean }
const execCom = (tool: (cmd: string, args: string[]) => Saida): ExecLike => ({
  has: () => true,
  which: () => null,
  tool: async (cmd, args = []) => tool(cmd, args),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
})
const semNada = { code: null, out: '', err: '', missing: true }

describe('comparação de versões', () => {
  test('a pré-versão vem antes da final, e as pré-versões se comparam entre si', () => {
    expect(cmpVersion('1.0.0', '1.0.0-beta')).toBe(1)
    expect(cmpVersion('1.0.0-beta', '1.0.0')).toBe(-1)
    expect(cmpVersion('1.0.0-rc.1', '1.0.0')).toBe(-1)
    expect(cmpVersion('1.0.0-beta', '1.0.0-rc.1')).toBe(-1)
    expect(cmpVersion('1.0.0-rc.2', '1.0.0-rc.10')).toBe(-1)
    expect(cmpVersion('1.0.0-rc.1', '1.0.0-rc.1')).toBe(0)
    expect(cmpVersion('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1)
    expect(cmpVersion('1.0.1-beta', '1.0.0')).toBe(1)
    expect(cmpVersion('v2.0', '2.0.0')).toBe(0)
    expect(cmpVersion('1.10.0', '1.9.9')).toBe(1)
    expect(cmpVersion('1.0.0+build.5', '1.0.0')).toBe(0)
  })

  test('pós-versão vem depois da final; só "-" ou um marcador de pré-versão fazem pré-versão', () => {
    expect(cmpVersion('1.0.0.post1', '1.0.0')).toBe(1)
    expect(cmpVersion('1.0.0', '1.0.0.post1')).toBe(-1)
    expect(cmpVersion('1.0.0_1', '1.0.0')).toBe(1)
    expect(cmpVersion('9.6p1', '9.6')).toBe(1)
    expect(cmpVersion('1.0.0-post1', '1.0.0')).toBe(1)
    expect(cmpVersion('1.0.0.post1', '1.0.0.post2')).toBe(-1)
    expect(cmpVersion('1.0.0.post1', '1.0.0-rc.1')).toBe(1)
    // Pre-release markers without "-" (Python): they still come before the final one.
    expect(cmpVersion('1.0.0rc1', '1.0.0')).toBe(-1)
    expect(cmpVersion('1.0.0a1', '1.0.0b1')).toBe(-1)
    expect(cmpVersion('1.0.0.dev1', '1.0.0')).toBe(-1)
    expect(cmpVersion('1.0.0-1', '1.0.0')).toBe(-1)
  })

  test('plugin com pós-versão instalada não vê a final como atualização', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => ({ version: '1.0.0', source: {} }) }
    const r = await createUpdater({ claude: claude as never, exec: execCom(() => semNada) }).check([{ ...plugin, version: '1.0.0.post1' }], cat)
    expect(r[plugin.key]).toMatchObject({ status: S.OK })
  })

  test('plugin com pré-versão instalada vê a final como atualização', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => ({ version: '1.0.0', source: {} }) }
    const { check } = createUpdater({ claude: claude as never, exec: execCom(() => semNada) })
    const r = await check([{ ...plugin, version: '1.0.0-beta' }], cat)
    expect(r[plugin.key]).toMatchObject({ status: S.UPDATE, latest: '1.0.0' })
  })
})

describe('npm outdated', () => {
  test('só vale a saída do npm que respondeu', () => {
    expect(npmOutdated({ code: 1, out: '{"ccusage":{"current":"1.0.0","latest":"2.0.0"}}' })).toEqual({ ccusage: { current: '1.0.0', latest: '2.0.0' } })
    expect(npmOutdated({ code: 0, out: '' })).toEqual({})
    expect(npmOutdated({ code: 0, out: '{}' })).toEqual({})
    expect(npmOutdated({ code: null, out: '', missing: true })).toBeNull()
    expect(npmOutdated({ code: null, out: '{"ccus' })).toBeNull()
    expect(npmOutdated({ code: 1, out: '' })).toBeNull()
    expect(npmOutdated({ code: 1, out: '{"error":{"code":"ENOTFOUND"}}' })).toBeNull()
    expect(npmOutdated({ code: 0, out: 'não é json' })).toBeNull()
  })

  test('sem npm ou com o npm morto, o programa fica desconhecido com o motivo, nunca atualizado', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => null }
    const sem = await createUpdater({ claude: claude as never, exec: execCom(() => semNada) }).check([prog], cat)
    expect(sem[prog.key]).toMatchObject({ status: S.UNKNOWN, reason: 'no-npm' })
    const morto = await createUpdater({ claude: claude as never, exec: execCom(() => ({ code: null, out: '', err: '' })) }).check([prog], cat)
    expect(morto[prog.key]).toMatchObject({ status: S.UNKNOWN, reason: 'npm-failed' })
    const ok = await createUpdater({ claude: claude as never, exec: execCom(() => ({ code: 0, out: '{}', err: '' })) }).check([prog], cat)
    expect(ok[prog.key]).toMatchObject({ status: S.OK })
  })
})

describe('git e marketplace sem resposta', () => {
  test('sem git ou sem resposta do repositório, a skill fica desconhecida com o motivo', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => null }
    const sem = await createUpdater({ claude: claude as never, exec: execCom(() => semNada) }).check([skill], cat)
    expect(sem[skill.key]).toMatchObject({ status: S.UNKNOWN, reason: 'no-git' })
    const mudo = await createUpdater({ claude: claude as never, exec: execCom(() => ({ code: 128, out: '', err: 'fatal' })) }).check([skill], cat)
    expect(mudo[skill.key]).toMatchObject({ status: S.UNKNOWN, reason: 'git-failed' })
    const ok = await createUpdater({ claude: claude as never, exec: execCom(() => ({ code: 0, out: `${SHA}\tHEAD\n`, err: '' })) }).check([skill], cat)
    expect(ok[skill.key]).toMatchObject({ status: S.OK })
  })

  test('marketplace que não se atualizou: o plugin não sai atualizado; a versão nova já conhecida ainda aparece', async () => {
    const exec = execCom(() => semNada)
    const igual = { refreshMarketplaces: async () => ({ ok: false, missing: true }), marketplaceLatest: () => ({ version: '1.0.0', source: {} }) }
    expect((await createUpdater({ claude: igual as never, exec }).check([plugin], cat))[plugin.key]).toMatchObject({ status: S.UNKNOWN, reason: 'no-claude' })
    const falhou = { ...igual, refreshMarketplaces: async () => ({ ok: false, missing: false }) }
    expect((await createUpdater({ claude: falhou as never, exec }).check([plugin], cat))[plugin.key]).toMatchObject({ status: S.UNKNOWN, reason: 'marketplace-failed' })
    const nova = { ...igual, marketplaceLatest: () => ({ version: '1.1.0', source: {} }) }
    expect((await createUpdater({ claude: nova as never, exec }).check([plugin], cat))[plugin.key]).toMatchObject({ status: S.UPDATE, latest: '1.1.0' })
    // After installing or updating (without updating the marketplaces), the computer's copy counts.
    expect((await createUpdater({ claude: igual as never, exec }).check([plugin], cat, { refresh: false }))[plugin.key]).toMatchObject({ status: S.OK })
  })

  test('um marketplace que falha deixa desconhecidos só os plugins dele', async () => {
    const pedidos: (string | undefined)[] = []
    const claude = {
      refreshMarketplaces: async (mkt?: string) => (pedidos.push(mkt), { ok: mkt !== 'quebrado', missing: false }),
      marketplaceLatest: () => ({ version: '1.0.0', source: {} }),
    }
    const outro: Entry = { ...plugin, key: 'plugin:q@quebrado', id: 'q@quebrado' }
    const r = await createUpdater({ claude: claude as never, exec: execCom(() => semNada) }).check([plugin, outro, { ...plugin, key: 'plugin:p2@m', id: 'p2@m' }], cat)
    expect(pedidos).toEqual(['m', 'quebrado'])
    expect(r[plugin.key]).toMatchObject({ status: S.OK })
    expect(r['plugin:p2@m']).toMatchObject({ status: S.OK })
    expect(r[outro.key]).toMatchObject({ status: S.UNKNOWN, reason: 'marketplace-failed' })
  })

  test('atualizar plugin: marketplace que não se atualizou para antes do plugin update', async () => {
    const ctx = createEnv({ home: tmp(), os: 'linux', env: {} })
    const chamadas: string[] = []
    const exec = execCom((_cmd, args) => {
      chamadas.push(args.slice(0, 3).join(' '))
      return args[1] === 'marketplace' ? { code: 1, out: '', err: 'falhou ao baixar' } : { code: 0, out: '{}', err: '' }
    })
    const r = await createClaude(ctx, exec).updatePlugin('p@m')
    expect(r.ok).toBe(false)
    expect(r.out).toContain('falhou ao baixar')
    expect(chamadas).toEqual(['plugin marketplace update'])
    const ok = execCom((_cmd, args) => (chamadas.push(args.slice(0, 2).join(' ')), { code: 0, out: '{}', err: '' }))
    chamadas.length = 0
    expect((await createClaude(ctx, ok).updatePlugin('p@m')).ok).toBe(true)
    expect(chamadas).toEqual(['plugin marketplace', 'plugin update'])
  })
})

describe('versões anteriores', () => {
  const NOVO = '1111111222222233333334444444555555566666'
  const pasta: Entry = { key: 'folder:kokoro', source: 'folder', id: 'kokoro', itemId: 'kokoro', kind: 'lib', name: 'Kokoro', enabled: null, path: '/casa/kokoro', can }
  const kokoro = { id: 'kokoro', repo: 'hexgrad/kokoro', i: { t: 'pip', dir: 'kokoro', pkgs: 'kokoro soundfile' } } as unknown as CatalogItem
  const byId: Record<string, CatalogItem> = { kokoro, x: { id: 'x', repo: 'dono/x', i: { t: 'cmd', c: [] } } as unknown as CatalogItem }
  /** Fake uv pip freeze, with the kokoro version the test picks. */
  const comFreeze = (versao: () => string) => ({ tool: async () => ({ code: 0, err: '', out: `kokoro==${versao()}\nsoundfile==0.12.1\n` }) })
  const plug: Entry = { ...plugin, itemId: 'x' }

  test('pasta só com pip guarda cada pip diferente; o mesmo commit com pip diferente também fica', async () => {
    let kv = '0.9.1'
    const v = criarVersoes({ ctx: { data: tmp() }, exec: comFreeze(() => kv) as never })
    for (const x of ['0.9.1', '0.9.2', '0.9.3']) {
      kv = x
      await v.antesDeAtualizar([pasta], byId)
    }
    kv = '0.9.2'
    await v.antesDeAtualizar([pasta], byId)
    expect(v.todas()[pasta.key]?.pip).toEqual({ kokoro: '0.9.2', soundfile: '0.12.1' })
    // Only the repeated one (0.9.2) left the middle of the list: the others follow behind it.
    v.usada(pasta.key)
    expect(v.anterior(pasta.key)?.pip?.kokoro).toBe('0.9.3')
    v.usada(pasta.key)
    expect(v.anterior(pasta.key)?.pip?.kokoro).toBe('0.9.1')
    const v2 = criarVersoes({ ctx: { data: tmp() }, exec: comFreeze(() => kv) as never })
    const comCommit: Entry = { ...pasta, commit: SHA, remote: 'https://github.com/hexgrad/kokoro' }
    kv = '1.0.0'
    await v2.antesDeAtualizar([comCommit], byId)
    kv = '1.1.0'
    await v2.antesDeAtualizar([comCommit], byId)
    v2.usada(pasta.key)
    expect(v2.anterior(pasta.key)?.pip?.kokoro).toBe('1.0.0')
  })

  test('atualização que não mudou nada: a versão guardada igual à em uso sai e a útil volta ao topo', async () => {
    const ctx = { data: tmp() }
    const v = criarVersoes({ ctx })
    const antigo = { ...skill, itemId: 'x', commit: NOVO }
    await v.antesDeAtualizar([antigo], byId)
    // Updated from NOVO to SHA; then a second update fails and stays on SHA.
    const atual = { ...antigo, commit: SHA }
    await v.antesDeAtualizar([atual], byId)
    expect(v.anterior(skill.key)?.commit).toBe(SHA)
    expect(await v.conferir([atual], byId)).toBe(true)
    expect(v.anterior(skill.key)?.commit).toBe(NOVO)
    expect(criarVersoes({ ctx }).anterior(skill.key)?.commit).toBe(NOVO)
    // An update that changed something: the stored one stays.
    await v.antesDeAtualizar([atual], byId)
    expect(await v.conferir([{ ...atual, commit: '2'.repeat(40) }], byId)).toBe(false)
    expect(v.anterior(skill.key)?.commit).toBe(SHA)
  })

  test('pasta com pip: sem o pip de agora não dá para saber se é a mesma, e a versão fica', async () => {
    let falha = false
    const exec = { tool: async () => (falha ? { code: 1, out: '', err: 'sem uv' } : { code: 0, err: '', out: 'kokoro==0.9.1\nsoundfile==0.12.1\n' }) }
    const v = criarVersoes({ ctx: { data: tmp() }, exec: exec as never })
    await v.antesDeAtualizar([pasta], byId)
    falha = true
    expect(await v.conferir([pasta], byId)).toBe(false)
    falha = false
    expect(await v.conferir([pasta], byId)).toBe(true)
    expect(v.anterior(pasta.key)).toBeNull()
  })

  test('volta manual (plugin pela página): sai da lista quando a versão em uso fica igual à guardada', async () => {
    const ctx = { data: tmp() }
    const v = criarVersoes({ ctx })
    await v.antesDeAtualizar([{ ...plug, version: '1.0.0' }], byId)
    await v.antesDeAtualizar([{ ...plug, version: '1.1.0' }], byId)
    // On 1.2.0; the rollback to 1.1.0 ended as a manual step.
    expect(await v.conferir([{ ...plug, version: '1.2.0' }], byId)).toBe(false)
    expect(v.anterior(plug.key)?.version).toBe('1.1.0')
    // The user downloaded 1.1.0: the next read removes the used one and "Voltar" offers 1.0.0.
    expect(await v.conferir([{ ...plug, version: '1.1.0' }], byId)).toBe(true)
    expect(v.anterior(plug.key)?.version).toBe('1.0.0')
    expect(criarVersoes({ ctx }).anterior(plug.key)?.version).toBe('1.0.0')
  })

  test('a versão sendo guardada para uma atualização não sai numa leitura no meio', async () => {
    let solta: (() => void) | null = null
    const exec = { tool: () => new Promise((r) => (solta = () => r({ code: 0, err: '', out: 'kokoro==0.9.1\n' }))) }
    const v = criarVersoes({ ctx: { data: tmp() }, exec: exec as never })
    const plugAtual = { ...plug, version: '1.0.0' }
    // Stores the plugin (right away) and waits for the folder's pip.
    const guardando = v.antesDeAtualizar([plugAtual, pasta], byId)
    await new Promise((r) => setTimeout(r, 10))
    expect(await v.conferir([plugAtual], byId)).toBe(false)
    solta!()
    await guardando
    expect(v.anterior(plug.key)?.version).toBe('1.0.0')
  })

  test('uma atualização guardada no meio da conferência não sai por causa da leitura de antes dela', async () => {
    let segura: Promise<void> | null = null
    const exec = { tool: async () => (await segura, { code: 0, err: '', out: 'kokoro==0.9.2\nsoundfile==0.12.1\n' }) }
    const v = criarVersoes({ ctx: { data: tmp() }, exec: exec as never })
    await v.antesDeAtualizar([pasta, { ...plug, version: '0.9.0' }], byId)
    const plugAtual = { ...plug, version: '1.0.0' }
    // The read (plugin on 1.0.0) waits for the folder's pip; meanwhile, the plugin update stores 1.0.0.
    let soltar: (() => void) | null = null
    segura = new Promise((r) => (soltar = r))
    const conferindo = v.conferir([pasta, plugAtual], byId)
    await new Promise((r) => setTimeout(r, 10))
    segura = null
    await v.antesDeAtualizar([plugAtual], byId)
    soltar!()
    await conferindo
    expect(v.anterior(plug.key)?.version).toBe('1.0.0')
  })

  test('pasta com pip já lido diferente: não lê o pip de novo até o .venv mudar', async () => {
    const dir = tmp()
    const sp = join(dir, '.venv', 'lib', 'python3.12', 'site-packages')
    mkdirSync(sp, { recursive: true })
    const aqui: Entry = { ...pasta, path: dir }
    let kv = '0.9.1'
    let leituras = 0
    const exec = { tool: async () => (leituras++, { code: 0, err: '', out: `kokoro==${kv}\nsoundfile==0.12.1\n` }) }
    const v = criarVersoes({ ctx: { data: tmp() }, exec: exec as never })
    await v.antesDeAtualizar([aqui], byId)
    // Updated to 0.9.2: the first read sees a different pip and the following ones do not even call uv.
    kv = '0.9.2'
    leituras = 0
    utimesSync(sp, new Date(1_000_000), new Date(1_000_000))
    expect(await v.conferir([aqui], byId)).toBe(false)
    expect(await v.conferir([aqui], byId)).toBe(false)
    expect(leituras).toBe(1)
    expect(v.anterior(aqui.key)?.pip?.kokoro).toBe('0.9.1')
    // The user went back to 0.9.1 outside the app: site-packages changed, the pip is read again and the stored one leaves.
    kv = '0.9.1'
    utimesSync(sp, new Date(2_000_000), new Date(2_000_000))
    expect(await v.conferir([aqui], byId)).toBe(true)
    expect(leituras).toBe(2)
    expect(v.anterior(aqui.key)).toBeNull()
  })

  test('novidades por commit começam no commit em uso, não no guardado de antes da última atualização', async () => {
    const v = criarVersoes({ ctx: { data: tmp() } })
    await v.antesDeAtualizar([{ ...skill, itemId: 'x', commit: NOVO }], byId)
    const c = await novidades({ ...skill, commit: SHA }, byId.x, { status: 'atualizar', latest: '3333333' }, v.anterior(skill.key), undefined, 'pt')
    expect(c?.compare).toBe(`https://github.com/dono/x/compare/${SHA}...3333333`)
    const sem = await novidades({ ...skill, commit: undefined }, byId.x, { status: 'atualizar', latest: '3333333' }, v.anterior(skill.key), undefined, 'pt')
    expect(sem?.compare).toBe(`https://github.com/dono/x/compare/${NOVO}...3333333`)
  })

  test('novidades da tarefa terminada (Fila): começam na versão guardada antes da atualização', async () => {
    const v = criarVersoes({ ctx: { data: tmp() } })
    // On NOVO, updated to SHA: the stored one is NOVO and the one in use, SHA.
    await v.antesDeAtualizar([{ ...skill, itemId: 'x', commit: NOVO }], byId)
    const depois = { ...skill, commit: SHA }
    const feita = await novidades(depois, byId.x, { status: 'atualizado' }, v.anterior(skill.key), undefined, 'pt')
    expect(feita?.compare).toBe(`https://github.com/dono/x/compare/${NOVO}...HEAD`)
    // Before the check runs again, the status still says "atualizar" to the version already in use.
    const aindaVelha = await novidades(depois, byId.x, { status: 'atualizar', latest: SHA.slice(0, 7) }, v.anterior(skill.key), undefined, 'pt')
    expect(aindaVelha?.compare).toBe(`https://github.com/dono/x/compare/${NOVO}...${SHA.slice(0, 7)}`)
    // With no stored version, the one in use counts.
    expect((await novidades(depois, byId.x, { status: 'atualizado' }, null, undefined, 'pt'))?.compare).toBe(`https://github.com/dono/x/compare/${SHA}...HEAD`)
  })

  test('novidades por versão: o "de" segue a mesma regra', async () => {
    const v = criarVersoes({ ctx: { data: tmp() } })
    await v.antesDeAtualizar([{ ...plug, version: '1.0.0' }], byId)
    const pendente = await novidades({ ...plug, version: '1.1.0' }, byId.x, { status: 'atualizar', latest: '1.2.0' }, v.anterior(plug.key), undefined, 'pt')
    expect(pendente?.from).toBe('1.1.0')
    const feita = await novidades({ ...plug, version: '1.1.0' }, byId.x, { status: 'atualizado', latest: '1.1.0' }, v.anterior(plug.key), undefined, 'pt')
    expect(feita?.from).toBe('1.0.0')
  })
})

describe('versões anteriores no agente (fila e leitura do que está instalado)', () => {
  const C0 = 'a'.repeat(40)
  const C1 = 'b'.repeat(40)
  const C2 = 'c'.repeat(40)
  const KEY = 'skill:x'

  /** The agent in a fake home, with an empty PATH (no real command runs) and skill x on some commit. */
  function agente(casa: string, o: { npmLs?: () => Promise<void> | null } = {}) {
    const ctx = createEnv({ home: casa, os: 'linux', env: {} })
    const real = createExec({ os: ctx.os, env: {}, home: casa, path: mkdtempSync(join(tmpdir(), 'sa-path-')) })
    // With `npmLs`, the read of the programs (the fake `npm ls`) waits for the promise it returns.
    const exec: typeof real = !o.npmLs
      ? real
      : {
          ...real,
          has: (cmd: string) => cmd === 'npm' || real.has(cmd),
          tool: async (cmd, args = [], opts) => (cmd === 'npm' && args[0] === 'ls' ? (await o.npmLs!(), { code: 0, out: '{}', err: '' }) : real.tool(cmd, args, opts)),
        }
    let avisar: (() => void) | null = null
    const c = createController({
      ctx, here: casa, settings: createSettings(ctx), registry: createRegistry(ctx), lang: () => 'pt', version: '0.0.0', emit: () => {},
      fetch: async () => new Response('', { status: 404 }), openUrl: () => {}, trash: async () => false, exec, onChanged: () => avisar?.(),
    })
    /** Waits for the end of what comes after the next job (the rescan). */
    const depoisDaTarefa = () => new Promise<void>((r) => (avisar = r))
    return { c, ctx, depoisDaTarefa }
  }
  function skillNoCommit(casa: string, commit: string) {
    const dir = join(casa, '.claude', 'skills', 'x')
    mkdirSync(join(dir, '.git'), { recursive: true })
    writeFileSync(join(dir, 'SKILL.md'), '---\nname: x\ndescription: teste\n---\n')
    writeFileSync(join(dir, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/dono/x.git\n')
    writeFileSync(join(dir, '.git', 'HEAD'), commit + '\n')
  }
  /** Stores versions C0 and C1 (C1 on top), as two updates done. */
  async function comHistorico(c: ReturnType<typeof agente>['c'], casa: string) {
    skillNoCommit(casa, C0)
    await c.rescan()
    await c.versoes.antesDeAtualizar(c.entries, c.index.byId)
    skillNoCommit(casa, C1)
    await c.rescan()
    await c.versoes.antesDeAtualizar(c.entries, c.index.byId)
  }

  test('atualização que termina sem mudar o commit: a guardada sai e a útil volta ao topo', async () => {
    const casa = tmp()
    const { c, depoisDaTarefa } = agente(casa)
    await comHistorico(c, casa)
    expect(c.versoes.anterior(KEY)?.commit).toBe(C1)
    // A read in the middle, with the job still in the queue, does not touch the stored one.
    let soltar: (() => void) | null = null
    c.jobs.add({ kind: 'update', title: 'x', targets: [KEY], steps: [{ k: 'fn', label: 'git pull', run: () => new Promise((r) => (soltar = () => r({ ok: false }))) }] })
    await new Promise((r) => setTimeout(r, 20))
    await c.rescan()
    expect(c.versoes.anterior(KEY)?.commit).toBe(C1)
    const fim = depoisDaTarefa()
    soltar!()
    await fim
    expect(c.versoes.anterior(KEY)?.commit).toBe(C0)
  })

  test('atualização cancelada na fila: a guardada sai assim que ela sai da fila', async () => {
    const casa = tmp()
    const { c, depoisDaTarefa } = agente(casa)
    await comHistorico(c, casa)
    let soltar: (() => void) | null = null
    c.jobs.add({ kind: 'enable', title: 'outra', steps: [{ k: 'fn', label: 'espera', run: () => new Promise((r) => (soltar = () => r({ ok: true }))) }] })
    const job = c.jobs.add({ kind: 'update', title: 'x', targets: [KEY], steps: [{ k: 'fn', label: 'git pull', run: () => ({ ok: true }) }] })
    await new Promise((r) => setTimeout(r, 20))
    const fim = depoisDaTarefa()
    expect(c.jobs.cancel(job.id)).toBe(true)
    await fim
    expect(c.versoes.anterior(KEY)?.commit).toBe(C0)
    soltar!()
  })

  test('atualização que termina no meio de uma leitura: a versão guardada antes dela fica', async () => {
    const casa = tmp()
    let segura: Promise<void> | null = null
    const { c, depoisDaTarefa } = agente(casa, { npmLs: () => segura })
    await comHistorico(c, casa)
    let soltarTarefa: (() => void) | null = null
    c.jobs.add({ kind: 'update', title: 'x', targets: [KEY], steps: [{ k: 'fn', label: 'git pull', run: () => new Promise((r) => (soltarTarefa = () => (skillNoCommit(casa, C2), r({ ok: true })))) }] })
    await new Promise((r) => setTimeout(r, 20))
    // Scan: the read sees the skill on C1 and waits for `npm ls`; meanwhile, the update goes to C2 and finishes.
    let soltarNpm: (() => void) | null = null
    segura = new Promise((r) => (soltarNpm = r))
    const lendo = c.rescan()
    await new Promise((r) => setTimeout(r, 20))
    const fim = depoisDaTarefa()
    soltarTarefa!()
    await new Promise((r) => setTimeout(r, 20))
    segura = null
    soltarNpm!()
    await lendo
    await fim
    expect(c.entries.find((e) => e.key === KEY)?.commit).toBe(C2)
    expect(c.versoes.anterior(KEY)?.commit).toBe(C1)
  })

  test('o agente reiniciou com a atualização perdida: a primeira leitura tira a guardada', async () => {
    const casa = tmp()
    await comHistorico(agente(casa).c, casa)
    const { c } = agente(casa)
    expect(c.versoes.anterior(KEY)?.commit).toBe(C1)
    await c.rescan()
    expect(c.versoes.anterior(KEY)?.commit).toBe(C0)
  })

  test('volta com resultado ok: só a versão usada sai (a leitura depois dela não tira mais uma)', async () => {
    const casa = tmp()
    const { c, depoisDaTarefa } = agente(casa)
    await comHistorico(c, casa)
    skillNoCommit(casa, C2)
    await c.rescan()
    const fim = depoisDaTarefa()
    c.jobs.add({ kind: 'rollback', title: 'x', targets: [KEY], steps: [{ k: 'header', key: KEY, label: 'x' }, { k: 'fn', label: 'git reset', run: () => (skillNoCommit(casa, C1), { ok: true }) }] })
    await fim
    expect(c.versoes.anterior(KEY)?.commit).toBe(C0)
  })

  test('volta feita pela pessoa: a leitura seguinte tira a versão já em uso', async () => {
    const casa = tmp()
    const { c } = agente(casa)
    await comHistorico(c, casa)
    // Really updated from C1 to C2: the stored one stays.
    skillNoCommit(casa, C2)
    await c.rescan()
    expect(c.versoes.anterior(KEY)?.commit).toBe(C1)
    // The user went back to C1 outside the app: "Voltar" now offers C0.
    skillNoCommit(casa, C1)
    await c.rescan()
    expect(c.versoes.anterior(KEY)?.commit).toBe(C0)
  })
})
