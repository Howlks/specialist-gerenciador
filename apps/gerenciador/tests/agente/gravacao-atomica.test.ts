// Writing the agent's files: temporary file and rename, with nothing left on disk. All in a temporary folder.
import { existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { atualizarCarregador, confirmarVersao, criarAtualizacao } from '../../src/agente/atualizacao'
import { garantirToken, gravarEstado, lerEstado, limparProcesso } from '../../src/agente/estado'
import { ErroConfig, TENTATIVAS_DE_EDITAR, editConfig, emOperacao, listDirs, moveDir, writeJson } from '../../src/agente/files'
import { criarLog } from '../../src/agente/log'
import { createOps } from '../../src/agente/ops'
import { ErroOrigemFicou } from '@specialist-agent/core/node/controlador/arquivos'
import { sha256 } from '../../src/agente/pacote'
import { criarRpc } from '../../src/agente/rpc'
import { criarJanelas } from '../../src/agente/servidor'
import { arquivoVersoes, criarVersoes } from '../../src/agente/versoes'
import type { Entry } from '../../src/shared/types'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-gravacao-'))
const velho = (arquivo: string, segundos: number) => {
  const quando = new Date(Date.now() - segundos * 1000)
  utimesSync(arquivo, quando, quando)
}
/** A link to the current file: writing over it changes the link; a rename leaves the link with the previous content. */
const fotoPorLink = (arquivo: string) => {
  const link = arquivo + '.link'
  linkSync(arquivo, link)
  return () => readFileSync(link, 'utf8')
}

const rmLink = (arquivo: string) => rmSync(arquivo + '.link')

/** .tgz in npm format, to test without depending on the system's tar. */
function criarTgz(arquivos: Record<string, string>): Buffer {
  const blocos: Buffer[] = []
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const corpo = Buffer.from(conteudo)
    const cab = Buffer.alloc(512)
    cab.write(nome, 0, 100)
    cab.write('0000644\0', 100)
    cab.write('0000000\0', 108)
    cab.write('0000000\0', 116)
    cab.write(corpo.length.toString(8).padStart(11, '0') + '\0', 124)
    cab.write('00000000000\0', 136)
    cab.write('        ', 148)
    cab.write('0', 156)
    cab.write('ustar\0', 257)
    cab.write('00', 263)
    let soma = 0
    for (const b of cab) soma += b
    cab.write(soma.toString(8).padStart(6, '0') + '\0 ', 148)
    blocos.push(cab, corpo, Buffer.alloc((512 - (corpo.length % 512)) % 512))
  }
  blocos.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(blocos))
}

describe('writeJson: temporário sem sobra', () => {
  test('troca o arquivo inteiro e não deixa temporário', () => {
    const dir = tmp()
    const arquivo = join(dir, 'registry.json')
    writeFileSync(arquivo, '{"antes":true}')
    const antes = fotoPorLink(arquivo)
    writeJson(arquivo, { depois: true })
    expect(JSON.parse(readFileSync(arquivo, 'utf8'))).toEqual({ depois: true })
    expect(antes()).toBe('{"antes":true}')
    expect(readdirSync(dir).sort()).toEqual(['registry.json', 'registry.json.link'])
  })

  test('se a troca de nome falha, o temporário sai', () => {
    const dir = tmp()
    const arquivo = join(dir, 'ocupado.json')
    mkdirSync(arquivo)
    writeFileSync(join(arquivo, 'dentro.txt'), 'x')
    expect(() => writeJson(arquivo, { a: 1 })).toThrow()
    expect(readdirSync(dir)).toEqual(['ocupado.json'])
  })

  test('o temporário que um processo caído deixou sai na gravação seguinte do arquivo', () => {
    const dir = tmp()
    const arquivo = join(dir, 'status.json')
    // The previous name (.tmp) and the current one (.sa-tmp), both older than 1 minute.
    for (const f of [`${arquivo}.999991.tmp`, `${arquivo}.999992.sa-tmp`]) {
      writeFileSync(f, '{"versao": 1, "it')
      velho(f, 300)
    }
    // Recent: it may belong to another process writing right now. It stays.
    writeFileSync(`${arquivo}.999993.tmp`, '{')
    writeJson(arquivo, { versao: 1 })
    expect(readdirSync(dir).sort()).toEqual(['status.json', 'status.json.999993.tmp'])
  })
})

describe('arquivos do agente gravados por temporário e troca de nome', () => {
  test('agente.json: o código secreto, a porta e o processo trocam o arquivo inteiro, com modo 600', () => {
    const dir = tmp()
    const arquivo = join(dir, 'agente.json')
    const token = garantirToken(arquivo)
    const criado = readFileSync(arquivo, 'utf8')
    let antes = fotoPorLink(arquivo)
    gravarEstado(arquivo, { porta: 4873, pid: 123 })
    expect(antes()).toBe(criado)
    expect(lerEstado(arquivo)).toMatchObject({ token, porta: 4873, pid: 123 })
    const comProcesso = readFileSync(arquivo, 'utf8')
    rmLink(arquivo)
    antes = fotoPorLink(arquivo)
    limparProcesso(arquivo, 123)
    expect(antes()).toBe(comProcesso)
    expect(lerEstado(arquivo)?.pid).toBeUndefined()
    if (process.platform !== 'win32') expect(statSync(arquivo).mode & 0o777).toBe(0o600)
    expect(readdirSync(dir).sort()).toEqual(['agente.json', 'agente.json.link'])
  })

  test('janelas.json: chave nova troca o arquivo inteiro, com modo 600', () => {
    const dir = tmp()
    const arquivo = join(dir, 'janelas.json')
    const primeira = criarJanelas(arquivo).nova()
    const criado = readFileSync(arquivo, 'utf8')
    const antes = fotoPorLink(arquivo)
    const janelas = criarJanelas(arquivo)
    const segunda = janelas.nova()
    expect(antes()).toBe(criado)
    expect(janelas.vale(primeira) && janelas.vale(segunda)).toBe(true)
    expect(criarJanelas(arquivo).vale(segunda)).toBe(true)
    if (process.platform !== 'win32') expect(statSync(arquivo).mode & 0o777).toBe(0o600)
    expect(readdirSync(dir).sort()).toEqual(['janelas.json', 'janelas.json.link'])
  })

  test('atual.json e iniciar.mjs: confirmar a versão e regravar o carregador trocam o arquivo inteiro', () => {
    const dir = tmp()
    const atual = join(dir, 'atual.json')
    writeFileSync(atual, '{"versao":"3.3.0","anterior":"3.2.0","prova":1,"provaEm":1}\n')
    const antes = fotoPorLink(atual)
    confirmarVersao(dir, '3.3.0')
    expect(antes()).toContain('"prova":1')
    expect(JSON.parse(readFileSync(atual, 'utf8'))).toEqual({ versao: '3.3.0', anterior: '3.2.0' })

    const carregador = join(dir, 'iniciar.mjs')
    writeFileSync(carregador, 'velho')
    const velho = fotoPorLink(carregador)
    expect(atualizarCarregador(dir, 'novo')).toBe(true)
    expect(velho()).toBe('velho')
    expect(readFileSync(carregador, 'utf8')).toBe('novo')
  })

  test('instalar a versão nova e desfazer a troca gravam o atual.json por troca de nome', async () => {
    const dir = tmp()
    const atual = join(dir, 'atual.json')
    writeFileSync(atual, '{"versao":"3.2.0"}\n')
    const pacote = criarTgz({ 'package/dist/specialist-agent.mjs': 'export {}', 'package/package.json': '{"version":"3.3.0"}' })
    const url = 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz'
    const feed = { app: { versao: '3.3.0', agente: { url, sha256: sha256(pacote) } } }
    const fetchFalso = (async (u: string) => (String(u).endsWith('app.json') ? new Response(JSON.stringify(feed)) : new Response(pacote, { headers: { 'content-length': String(pacote.length) } }))) as unknown as typeof fetch
    let ocupado = false
    const a = criarAtualizacao({ versao: '3.2.0', dir, auto: () => false, fetch: fetchFalso, emit: () => undefined, log: criarLog({ dir: null }), reiniciar: () => undefined, ocupado: () => ocupado })
    await a.check()
    await a.download()
    let antes = fotoPorLink(atual)
    expect(a.install()).toBe(true)
    expect(antes()).toBe('{"versao":"3.2.0"}\n')
    const trocado = readFileSync(atual, 'utf8')
    expect(JSON.parse(trocado)).toEqual({ versao: '3.3.0', anterior: '3.2.0', prova: 0 })
    // A job started before the restart: the swap is undone, also by rename.
    rmLink(atual)
    antes = fotoPorLink(atual)
    ocupado = true
    await new Promise((r) => setTimeout(r, 400))
    expect(antes()).toBe(trocado)
    expect(readFileSync(atual, 'utf8')).toBe('{"versao":"3.2.0"}\n')
    expect(readdirSync(dir).filter((n) => n.includes('tmp'))).toEqual([])
  })
})
describe('versoes-anteriores.json que não dá para gravar', () => {
  const can = { toggle: true, update: true, remove: true, open: true }
  const skill: Entry = { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit: '9f2c1ab3d4e5f60718293a4b5c6d7e8f90a1b2c3', path: '/casa/.claude/skills/roblox-game', can }
  /** In place of the file there is a folder with content: the rename fails on any system. */
  const comPedra = () => {
    const ctx = { data: tmp() }
    const pedra = arquivoVersoes(ctx)
    mkdirSync(pedra)
    writeFileSync(join(pedra, 'dentro.txt'), 'x')
    return { ctx, pedra, tirar: () => rmSync(pedra, { recursive: true }) }
  }

  test('a versão guardada segue valendo, a falha fica à mostra e a gravação seguinte leva tudo', async () => {
    const { ctx, pedra, tirar } = comPedra()
    const v = criarVersoes({ ctx })
    expect(v.naoGravado()).toBeNull()
    await v.antesDeAtualizar([skill], {})
    expect(v.anterior(skill.key)?.commit).toBe(skill.commit)
    expect(v.naoGravado()).toMatchObject({ arquivo: pedra })
    expect(v.naoGravado()!.erro).not.toBe('')
    tirar()
    await v.antesDeAtualizar([{ ...skill, commit: '1'.repeat(40) }], {})
    expect(v.naoGravado()).toBeNull()
    expect(JSON.parse(readFileSync(pedra, 'utf8')).anteriores[skill.key].map((x: { commit: string }) => x.commit)).toEqual(['1'.repeat(40), skill.commit])
  })

  test('ignorar uma versão sem conseguir gravar dá erro e não fica valendo', () => {
    const { ctx } = comPedra()
    const v = criarVersoes({ ctx })
    expect(() => v.ignorar(skill.key, '2.0.0')).toThrow(/versoes-anteriores\.json/)
    expect(v.ignoradas()).toEqual({})
  })

  test('a tarefa de atualizar começa com o aviso, no log, de que o Voltar versão vale só até reiniciar', async () => {
    const { ctx, pedra } = comPedra()
    const jobs: { steps: { k: string; label?: string; lenient?: boolean; run?: (log: (t: string) => void) => unknown }[] }[] = []
    const montar = (lang: string) => {
      const c = {
        index: { byId: {} },
        versoes: criarVersoes({ ctx }),
        entryByKey: (k: string) => (k === skill.key ? skill : null),
        ops: { updateSteps: (e: Entry) => [{ k: 'header', key: e.key, label: e.name }, { k: 'exec', file: 'git', args: ['pull'] }] },
        jobs: { add: (j: (typeof jobs)[number]) => (jobs.push(j), { id: '1', ...j }) },
        pendingRequest: null,
      }
      const rpc = criarRpc({ c, ctx: {}, settings: { get: () => ({ lang }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => lang } as never)
      return rpc.chamar('update', [[skill.key]], { idiomas: [], confirmado: true })
    }
    await montar('pt')
    const aviso = jobs[0]!.steps[0]!
    expect(aviso).toMatchObject({ k: 'fn', lenient: true })
    expect(jobs[0]!.steps.slice(1).map((s) => s.k)).toEqual(['header', 'exec'])
    const linhas: string[] = []
    await aviso.run!((t) => linhas.push(t))
    expect(linhas.join('')).toContain(pedra)
    expect(linhas.join('')).toContain('até o agente reiniciar')
    // In English, the warning comes out in English.
    await montar('en')
    const emIngles: string[] = []
    await jobs[1]!.steps[0]!.run!((t) => emIngles.push(t))
    expect(emIngles.join('')).toContain('until the agent restarts')
  })

  test('gravando bem, a tarefa de atualizar não tem aviso', async () => {
    const ctx = { data: tmp() }
    const jobs: { steps: { k: string }[] }[] = []
    const c = {
      index: { byId: {} },
      versoes: criarVersoes({ ctx }),
      entryByKey: (k: string) => (k === skill.key ? skill : null),
      ops: { updateSteps: (e: Entry) => [{ k: 'header', key: e.key, label: e.name }, { k: 'exec', file: 'git', args: ['pull'] }] },
      jobs: { add: (j: (typeof jobs)[number]) => (jobs.push(j), { id: '1', ...j }) },
      pendingRequest: null,
    }
    const rpc = criarRpc({ c, ctx: {}, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    await rpc.chamar('update', [[skill.key]], { idiomas: [], confirmado: true })
    expect(jobs[0]!.steps.map((s) => s.k)).toEqual(['header', 'exec'])
  })
})
describe('moveDir para outro disco (desligar e ligar uma skill)', () => {
  const erro = (code: string) => Object.assign(new Error(code), { code })
  const outroDisco = (de: string, para: string) => {
    if (dirname(de) !== dirname(para)) throw erro('EXDEV')
    renameSync(de, para)
  }

  test('cópia que falha no meio não deixa pasta pela metade: a origem fica e a tentativa seguinte não bate em "destino já existe"', () => {
    const raiz = tmp()
    const de = join(raiz, 'skills', 'roblox')
    const para = join(raiz, 'disabled', 'skills', 'roblox')
    mkdirSync(de, { recursive: true })
    writeFileSync(join(de, 'SKILL.md'), 'inteira')
    const copiaQueFalha = (_de: string, destino: string) => {
      mkdirSync(destino, { recursive: true })
      writeFileSync(join(destino, 'SKILL.md'), 'pela met')
      throw erro('ENOSPC')
    }
    expect(() => moveDir(de, para, { renomear: outroDisco, copiar: copiaQueFalha })).toThrow('ENOSPC')
    expect(readdirSync(dirname(para))).toEqual([])
    expect(readFileSync(join(de, 'SKILL.md'), 'utf8')).toBe('inteira')
    moveDir(de, para, { renomear: outroDisco })
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(existsSync(de)).toBe(false)
    expect(() => moveDir(para, para)).toThrow('destino já existe')
  })

  test('a cópia em andamento não aparece como skill na lista de pastas', () => {
    const raiz = tmp()
    const de = join(raiz, 'skills', 'roblox')
    const para = join(raiz, 'disabled', 'skills', 'roblox')
    mkdirSync(de, { recursive: true })
    writeFileSync(join(de, 'SKILL.md'), 'inteira')
    let durante: string[] = ['não rodou']
    let noDisco: string[] = []
    const copiar = (_de: string, destino: string) => {
      mkdirSync(destino, { recursive: true })
      writeFileSync(join(destino, 'SKILL.md'), 'inteira')
      durante = listDirs(dirname(para))
      noDisco = readdirSync(dirname(para))
    }
    moveDir(de, para, { renomear: outroDisco, copiar })
    expect(noDisco).toHaveLength(1)
    expect(durante).toEqual([])
    expect(listDirs(dirname(para))).toEqual(['roblox'])
  })

  test('origem em uso depois da cópia: ErroOrigemFicou com a skill inteira no destino, e o passo diz o que apagar', async () => {
    const raiz = tmp()
    const de = join(raiz, 'skills', 'roblox')
    const para = join(raiz, 'disabled', 'skills', 'roblox')
    mkdirSync(join(de, 'sub'), { recursive: true })
    writeFileSync(join(de, 'SKILL.md'), 'inteira')
    writeFileSync(join(de, 'sub', 'a.md'), 'regra')
    // Like Windows rmSync with a terminal open in sub: deletes part of it and stops with EPERM.
    const origemPresa = (p: string) => {
      rmSync(join(p, 'SKILL.md'))
      throw erro('EPERM')
    }
    let e: unknown
    try {
      moveDir(de, para, { renomear: outroDisco, apagarOrigem: origemPresa })
    } catch (x) {
      e = x
    }
    expect(e).toBeInstanceOf(ErroOrigemFicou)
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readFileSync(join(para, 'sub', 'a.md'), 'utf8')).toBe('regra')

    const setSkill = () => {
      throw e
    }
    const ops = createOps({ ctx: {} as never, claude: { setSkill } as never, exec: { has: () => false } as never, trash: async () => true, registry: {} as never })
    for (const [lang, texto] of [['pt', `apague ${de} à mão`], ['en', `delete ${de} by hand`]] as const) {
      const linhas: string[] = []
      const passo = ops.toggleSteps({ source: 'skill', id: 'roblox', key: 'skill:roblox', name: 'roblox' } as Entry, false, { lang })[1]!
      expect(await passo.run!((l) => void linhas.push(l), {} as never)).toEqual({ ok: false })
      expect(linhas).toHaveLength(1)
      expect(linhas[0]).toContain(texto)
      expect(linhas[0]).toContain(para)
    }
  })
})
describe('editConfig: o Claude Code grava no arquivo entre a leitura e a gravação', () => {
  const ler = (p: string) => readFileSync(p, 'utf8')
  const montar = () => {
    const dir = tmp()
    const arquivo = join(dir, '.claude.json')
    writeFileSync(arquivo, JSON.stringify({ numStartups: 3, mcpServers: { playwright: { command: 'npx' }, postgres: { command: 'npx' } } }, null, 2) + '\n')
    return { dir, arquivo }
  }
  /** What Claude Code would write in the middle: the current file with one more key. */
  const intruso = (arquivo: string, chave: string) => writeFileSync(arquivo, JSON.stringify({ ...JSON.parse(ler(arquivo)), [chave]: true }, null, 2) + '\n')
  const tirarPlaywright = (data: Record<string, unknown>) => delete (data.mcpServers as Record<string, unknown>).playwright

  test('a mudança é refeita sobre o arquivo novo: a do Claude Code fica e a nossa entra', () => {
    const { dir, arquivo } = montar()
    let vez = 0
    emOperacao(() =>
      editConfig(arquivo, (data) => {
        if (++vez === 1) intruso(arquivo, 'doClaude')
        tirarPlaywright(data)
      }),
    )
    expect(vez).toBe(2)
    expect(JSON.parse(ler(arquivo))).toEqual({ numStartups: 3, mcpServers: { postgres: { command: 'npx' } }, doClaude: true })
    // The previous copy is the one of the file that was actually swapped: already with Claude Code's change.
    expect(JSON.parse(ler(arquivo + '.sa-bak')).doClaude).toBe(true)
    expect(readdirSync(dir).sort()).toEqual(['.claude.json', '.claude.json.sa-bak'])
  })

  test('mudando a cada tentativa, para com o caminho no erro e o arquivo fica como o Claude Code deixou', () => {
    const { dir, arquivo } = montar()
    let vez = 0
    const mudar = (data: Record<string, unknown>) => {
      intruso(arquivo, 'vez' + ++vez)
      tirarPlaywright(data)
    }
    expect(() => editConfig(arquivo, mudar)).toThrow(ErroConfig)
    expect(vez).toBe(TENTATIVAS_DE_EDITAR)
    const ficou = JSON.parse(ler(arquivo))
    expect(ficou.mcpServers.playwright).toBeDefined()
    expect(ficou).toMatchObject({ vez1: true, vez2: true, vez3: true })
    expect(readdirSync(dir)).toEqual(['.claude.json'])
    expect(() => editConfig(arquivo, mudar)).toThrow(arquivo)
  })

  test('sem ninguém no meio, grava de primeira; arquivo ilegível para sem mudar nada', () => {
    const { arquivo } = montar()
    let vez = 0
    editConfig(arquivo, (data) => (vez++, tirarPlaywright(data)))
    expect(vez).toBe(1)
    expect(JSON.parse(ler(arquivo)).mcpServers).toEqual({ postgres: { command: 'npx' } })
    writeFileSync(arquivo, '{ "mcpServers": {}, }')
    expect(() => editConfig(arquivo, () => vez++)).toThrow(ErroConfig)
    expect(vez).toBe(1)
    expect(ler(arquivo)).toBe('{ "mcpServers": {}, }')
  })
})