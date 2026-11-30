// Gravação de arquivos do controlador: temporário e troca de nome, sem sobra no disco. Tudo em pasta temporária.
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, fsyncSync, linkSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErroMudouNoMeio, ErroOrigemFicou, gravarConfig, gravarJson, gravarTexto, listarPastas, mover } from '../src/node/controlador/arquivos.ts'
import { criarControlador } from '../src/node/controlador/controlador.ts'
import { montarCasa } from './casa-falsa.ts'

// O node:fs de verdade, com espiões em algumas chamadas: os testes veem a ordem delas e tiram uma do caminho.
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>()
  return { ...real, chmodSync: vi.fn(real.chmodSync), fsyncSync: vi.fn(real.fsyncSync), openSync: vi.fn(real.openSync), readFileSync: vi.fn(real.readFileSync), renameSync: vi.fn(real.renameSync), rmSync: vi.fn(real.rmSync) }
})
const fsReal = await vi.importActual<typeof import('node:fs')>('node:fs')

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-gravacao-'))
const velho = (arquivo: string, segundos: number) => {
  const quando = new Date(Date.now() - segundos * 1000)
  utimesSync(arquivo, quando, quando)
}

describe('gravarTexto: temporário e troca de nome', () => {
  it('troca o arquivo inteiro: um link para o arquivo de antes continua com o conteúdo de antes', () => {
    const dir = tmp()
    const arquivo = join(dir, 'dados.json')
    writeFileSync(arquivo, 'antes')
    linkSync(arquivo, join(dir, 'link'))
    gravarTexto(arquivo, 'depois')
    expect(readFileSync(arquivo, 'utf8')).toBe('depois')
    expect(readFileSync(join(dir, 'link'), 'utf8')).toBe('antes')
    expect(readdirSync(dir).sort()).toEqual(['dados.json', 'link'])
  })

  it('se a troca de nome falha, o temporário sai e o erro sobe', () => {
    const dir = tmp()
    // O destino é uma pasta com conteúdo: a troca de nome falha em qualquer sistema.
    const arquivo = join(dir, 'ocupado')
    mkdirSync(arquivo)
    writeFileSync(join(arquivo, 'dentro.txt'), 'x')
    expect(() => gravarTexto(arquivo, 'novo')).toThrow()
    expect(readdirSync(dir)).toEqual(['ocupado'])
    expect(readFileSync(join(arquivo, 'dentro.txt'), 'utf8')).toBe('x')
  })

  it('a gravação seguinte apaga o temporário órfão de outro processo com mais de 1 minuto', () => {
    const dir = tmp()
    const arquivo = join(dir, 'dados.json')
    const orfaos = [`${arquivo}.999991.sa-tmp`, `${arquivo}.999992.tmp`]
    const recente = `${arquivo}.999993.sa-tmp`
    // Não são temporários deste arquivo: ficam.
    const alheios = [join(dir, 'dados.json.bak'), join(dir, 'outro.json.999991.sa-tmp'), join(dir, 'dados.json.abc.tmp')]
    for (const f of [...orfaos, recente, ...alheios]) writeFileSync(f, '{"pela met')
    for (const f of [...orfaos, ...alheios]) velho(f, 300)
    gravarJson(arquivo, { a: 1 })
    expect(readdirSync(dir).sort()).toEqual(['dados.json', 'dados.json.999993.sa-tmp', 'dados.json.abc.tmp', 'dados.json.bak', 'outro.json.999991.sa-tmp'])
    expect(JSON.parse(readFileSync(arquivo, 'utf8'))).toEqual({ a: 1 })
  })

  it.skipIf(process.platform === 'win32')('o temporário já nasce com o modo pedido', () => {
    const dir = tmp()
    const arquivo = join(dir, 'segredo.json')
    // Sem o chmod de depois da gravação, o modo só pode vir da criação do temporário.
    vi.mocked(chmodSync).mockImplementationOnce(() => undefined)
    gravarJson(arquivo, { token: 'x' }, { modo: 0o600 })
    expect(statSync(arquivo).mode & 0o777).toBe(0o600)
  })

  it('o texto vai para o disco (fsync) antes da troca de nome', () => {
    const dir = tmp()
    const arquivo = join(dir, 'dados.json')
    for (const espiao of [openSync, fsyncSync, renameSync]) vi.mocked(espiao).mockClear()
    gravarJson(arquivo, { a: 1 })
    const temporario = `${arquivo}.${process.pid}.sa-tmp`
    expect(vi.mocked(renameSync).mock.calls).toEqual([[temporario, arquivo]])
    // O fsync é do temporário (o descritor que o openSync devolveu) e vem antes da troca de nome.
    expect(vi.mocked(openSync).mock.calls.map((c) => c[0])).toEqual([temporario])
    expect(vi.mocked(fsyncSync).mock.calls).toEqual([[vi.mocked(openSync).mock.results[0]!.value]])
    expect(vi.mocked(fsyncSync).mock.invocationCallOrder[0]!).toBeLessThan(vi.mocked(renameSync).mock.invocationCallOrder[0]!)
    expect(JSON.parse(readFileSync(arquivo, 'utf8'))).toEqual({ a: 1 })
  })

  it('se o fsync falha, a troca de nome não acontece, o temporário sai e o arquivo de antes fica', () => {
    const dir = tmp()
    const arquivo = join(dir, 'dados.json')
    writeFileSync(arquivo, 'antes')
    vi.mocked(fsyncSync).mockImplementationOnce(() => {
      throw Object.assign(new Error('EIO'), { code: 'EIO' })
    })
    expect(() => gravarTexto(arquivo, 'depois')).toThrow('EIO')
    expect(readFileSync(arquivo, 'utf8')).toBe('antes')
    expect(readdirSync(dir)).toEqual(['dados.json'])
  })
})

describe('mover para outro disco', () => {
  const erro = (code: string) => Object.assign(new Error(code), { code })
  /** Trocar de nome entre pastas diferentes falha como entre dois discos (EXDEV); na mesma pasta, funciona. */
  const outroDisco = (de: string, para: string) => {
    if (dirname(de) !== dirname(para)) throw erro('EXDEV')
    renameSync(de, para)
  }
  /** Copia um arquivo e para, como num disco que encheu. */
  const copiaQueFalha = (_de: string, para: string) => {
    mkdirSync(para, { recursive: true })
    writeFileSync(join(para, 'SKILL.md'), 'pela met')
    throw erro('ENOSPC')
  }
  function montar() {
    const raiz = tmp()
    const de = join(raiz, 'origem', 'minha-skill')
    mkdirSync(join(de, 'rules'), { recursive: true })
    writeFileSync(join(de, 'SKILL.md'), 'inteira')
    writeFileSync(join(de, 'rules', 'a.md'), 'regra')
    return { de, para: join(raiz, 'biblioteca', 'minha-skill') }
  }

  it('copia e só então tira a origem', () => {
    const { de, para } = montar()
    mover(de, para, { renomear: outroDisco })
    expect(readFileSync(join(para, 'rules', 'a.md'), 'utf8')).toBe('regra')
    expect(existsSync(de)).toBe(false)
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  // No Windows, com o Node 22.18 ou 24.3, o fs.cpSync derruba o processo neste caminho: com ele, este teste nem termina.
  it('copia num caminho com acento e espaço (a pasta do usuário João Sá)', () => {
    const raiz = join(tmp(), 'João Sá')
    const de = join(raiz, '.claude', 'skills', 'minha skill')
    mkdirSync(join(de, 'regras ç'), { recursive: true })
    writeFileSync(join(de, 'SKILL.md'), 'inteira')
    writeFileSync(join(de, 'regras ç', 'á.md'), 'regra')
    const para = join(raiz, '.specialist-agent', 'disabled', 'skills', 'minha skill')
    mover(de, para, { renomear: outroDisco })
    expect(readFileSync(join(para, 'regras ç', 'á.md'), 'utf8')).toBe('regra')
    expect(existsSync(de)).toBe(false)
  })

  it('cópia que falha no meio não deixa nada no destino, a origem fica inteira e a tentativa seguinte passa', () => {
    const { de, para } = montar()
    expect(() => mover(de, para, { renomear: outroDisco, copiar: copiaQueFalha })).toThrow('ENOSPC')
    expect(readdirSync(dirname(para))).toEqual([])
    expect(readFileSync(join(de, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readFileSync(join(de, 'rules', 'a.md'), 'utf8')).toBe('regra')
    mover(de, para, { renomear: outroDisco })
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(existsSync(de)).toBe(false)
  })

  /** A pasta parcial de um `mover` para `para`, como a de outro processo (`pid`). */
  const parcialDe = (para: string, pid: number) => join(dirname(para), `.minha-skill.${pid}.1.sa-movendo`)
  /** O pid de um processo que já terminou. */
  const pidMorto = () => spawnSync(process.execPath, ['-e', '']).pid

  it('a sobra de uma cópia que o processo deixou ao cair sai antes da nova cópia', () => {
    const { de, para } = montar()
    const sobra = parcialDe(para, pidMorto())
    mkdirSync(sobra, { recursive: true })
    writeFileSync(join(sobra, 'lixo.txt'), 'de antes')
    mover(de, para, { renomear: outroDisco, copiar: (a, b) => cpSync(a, b, { recursive: true }) })
    expect(readdirSync(para).sort()).toEqual(['SKILL.md', 'rules'])
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  it('a cópia parcial de um processo que ainda existe não é apagada', () => {
    const { de, para } = montar()
    const emCurso = parcialDe(para, process.ppid)
    mkdirSync(emCurso, { recursive: true })
    writeFileSync(join(emCurso, 'SKILL.md'), 'pela met')
    mover(de, para, { renomear: outroDisco })
    expect(readFileSync(join(emCurso, 'SKILL.md'), 'utf8')).toBe('pela met')
    expect(readdirSync(para).sort()).toEqual(['SKILL.md', 'rules'])
  })

  it('dois movers para o mesmo destino: o segundo, que falha, não apaga a cópia em andamento do primeiro', () => {
    const { de, para } = montar()
    let segundo = ''
    // A cópia do primeiro mover para no meio; outro mover do mesmo item começa, falha e limpa a sua parte.
    const copiaComOutroNoMeio = (a: string, b: string) => {
      mkdirSync(b, { recursive: true })
      writeFileSync(join(b, 'SKILL.md'), readFileSync(join(a, 'SKILL.md'), 'utf8'))
      try {
        mover(de, para, { renomear: outroDisco, copiar: copiaQueFalha })
      } catch (e) {
        segundo = (e as Error).message
      }
      cpSync(join(a, 'rules'), join(b, 'rules'), { recursive: true })
    }
    mover(de, para, { renomear: outroDisco, copiar: copiaComOutroNoMeio })
    expect(segundo).toBe('ENOSPC')
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readFileSync(join(para, 'rules', 'a.md'), 'utf8')).toBe('regra')
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
    expect(existsSync(de)).toBe(false)
  })

  it('o destino que outro processo criou durante a cópia não é trocado, e a origem fica', () => {
    const { de, para } = montar()
    const copiaEOutroTermina = (a: string, b: string) => {
      cpSync(a, b, { recursive: true })
      mkdirSync(para)
      writeFileSync(join(para, 'SKILL.md'), 'do outro processo')
    }
    expect(() => mover(de, para, { renomear: outroDisco, copiar: copiaEOutroTermina })).toThrow(/já existe/)
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('do outro processo')
    expect(readFileSync(join(de, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  it('a cópia parcial tem nome oculto: não aparece como pasta na listagem enquanto a cópia corre', () => {
    const { de, para } = montar()
    let durante: string[] = []
    let noDisco: string[] = []
    mover(de, para, {
      renomear: outroDisco,
      copiar: (a, b) => {
        cpSync(a, b, { recursive: true })
        durante = listarPastas(dirname(para))
        noDisco = readdirSync(dirname(para))
      },
    })
    expect(durante).toEqual([])
    expect(noDisco).toHaveLength(1)
    expect(noDisco[0]).toMatch(/^\.minha-skill\.\d+\.\d+\.sa-movendo$/)
    expect(listarPastas(dirname(para))).toEqual(['minha-skill'])
  })

  it('destino que já existe continua recusado, sem mexer em nada', () => {
    const { de, para } = montar()
    mkdirSync(para, { recursive: true })
    expect(() => mover(de, para, { renomear: outroDisco })).toThrow(/já existe/)
    expect(readFileSync(join(de, 'SKILL.md'), 'utf8')).toBe('inteira')
  })

  it('origem que não sai depois do destino completo: ErroOrigemFicou, com o destino inteiro e a sobra citada', () => {
    const { de, para } = montar()
    let e: unknown
    try {
      mover(de, para, { renomear: outroDisco, apagarOrigem: origemPresa })
    } catch (x) {
      e = x
    }
    expect(e).toBeInstanceOf(ErroOrigemFicou)
    expect(e).toMatchObject({ origem: de, destino: para, causa: 'EPERM' })
    expect((e as Error).message).toContain(`apague ${de} à mão`)
    expect(readFileSync(join(para, 'SKILL.md'), 'utf8')).toBe('inteira')
    expect(readFileSync(join(para, 'rules', 'a.md'), 'utf8')).toBe('regra')
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  it('a cópia vai para o disco (fsync) antes de a origem sair', () => {
    const { de, para } = montar()
    for (const espiao of [openSync, fsyncSync]) vi.mocked(espiao).mockClear()
    let fsyncsAntes = -1
    const apagarOrigem = (p: string) => {
      fsyncsAntes = vi.mocked(fsyncSync).mock.calls.length
      fsReal.rmSync(p, { recursive: true, force: true })
    }
    mover(de, para, { renomear: outroDisco, apagarOrigem })
    const abertos = vi.mocked(openSync).mock.calls.map((c) => String(c[0]))
    const naCopia = (fim: string) => abertos.some((p) => /\.minha-skill\.\d+\.\d+\.sa-movendo/.test(p) && p.endsWith(fim))
    expect(naCopia('SKILL.md')).toBe(true)
    expect(naCopia(join('rules', 'a.md'))).toBe(true)
    // No Mac e no Linux, as pastas também: as da cópia e a do destino, depois da troca de nome.
    if (process.platform !== 'win32') expect(abertos).toContain(dirname(para))
    // Um fsync por caminho aberto, todos antes de a origem sair.
    expect(fsyncsAntes).toBe(abertos.length)
    expect(vi.mocked(fsyncSync).mock.calls).toHaveLength(abertos.length)
    expect(readFileSync(join(para, 'rules', 'a.md'), 'utf8')).toBe('regra')
    expect(existsSync(de)).toBe(false)
  })
})

/** Apaga parte da origem e para, como o rmSync do Windows com um terminal aberto numa subpasta dela (EPERM). */
function origemPresa(de: string): never {
  fsReal.rmSync(join(de, 'SKILL.md'))
  throw Object.assign(new Error('EPERM'), { code: 'EPERM' })
}

describe('guardar e devolver em outro disco, com a origem em uso', () => {
  const EXDEV = () => Object.assign(new Error('EXDEV'), { code: 'EXDEV' })
  afterEach(() => {
    vi.mocked(renameSync).mockImplementation(fsReal.renameSync)
    vi.mocked(rmSync).mockImplementation(fsReal.rmSync)
  })
  /** A troca de nome que sai de `origem` falha como entre dois discos; o rmSync de `origem` para no meio. */
  function presa(origem: string) {
    vi.mocked(renameSync).mockImplementation((de, para) => {
      if (String(de) === origem) throw EXDEV()
      fsReal.renameSync(de, para)
    })
    vi.mocked(rmSync).mockImplementation((p, o) => {
      if (String(p) === origem) origemPresa(origem)
      fsReal.rmSync(p, o)
    })
  }
  function montar() {
    const casa = montarCasa()
    const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog: null, agora: () => new Date('2026-11-09T12:00:00Z') })
    const item = ctl.universo('claude').find((i) => i.id === 'claude:skill:remotion-video')!
    return { casa, bib: ctl.biblioteca, item, origem: join(casa.home, '.claude', 'skills', 'remotion-video') }
  }

  it('guardar: a anotação fica (a skill está inteira na biblioteca) e o erro cita a sobra', () => {
    const t = montar()
    presa(t.origem)
    expect(() => t.bib.guardar(t.item)).toThrow(ErroOrigemFicou)
    const [g, ...outros] = t.bib.ler().guardados
    expect(outros).toEqual([])
    expect(g!.id).toBe('claude:skill:remotion-video')
    expect(readFileSync(join(g!.para!, 'rules', 'timing.md'), 'utf8')).toBe('Use frames, not seconds.')
    expect(existsSync(join(g!.para!, 'SKILL.md'))).toBe(true)
    expect(readdirSync(dirname(g!.para!))).toEqual(['remotion-video'])
  })

  it('devolver: a skill volta inteira, a anotação sai e o erro cita a sobra na biblioteca', () => {
    const t = montar()
    const g = t.bib.guardar(t.item)
    presa(g.para!)
    let e: unknown
    try {
      t.bib.devolver(g)
    } catch (x) {
      e = x
    }
    expect(e).toBeInstanceOf(ErroOrigemFicou)
    expect(e).toMatchObject({ origem: g.para, destino: t.origem })
    expect(t.bib.ler().guardados).toEqual([])
    expect(readFileSync(join(t.origem, 'rules', 'timing.md'), 'utf8')).toBe('Use frames, not seconds.')
    expect(existsSync(join(t.origem, 'SKILL.md'))).toBe(true)
  })
})
describe('arquivo de outra ferramenta que mudou entre a leitura e a gravação', () => {
  const ler = (p: string) => readFileSync(p, 'utf8')

  it('gravarConfig com o texto lido: grava se o arquivo ainda é o mesmo, recusa se mudou, sem cópia nem temporário', () => {
    const dir = tmp()
    const arquivo = join(dir, '.claude.json')
    writeFileSync(arquivo, '{"a":1}')
    gravarConfig(arquivo, '{"a":2}', new Set(), { esperado: '{"a":1}' })
    expect(ler(arquivo)).toBe('{"a":2}')
    expect(ler(arquivo + '.sa-bak')).toBe('{"a":1}')
    // Outro programa gravou depois da leitura: a mudança não entra e o arquivo fica como o outro deixou.
    writeFileSync(arquivo, '{"a":2,"doClaude":true}')
    expect(() => gravarConfig(arquivo, '{"a":3}', new Set(), { esperado: '{"a":2}' })).toThrow(ErroMudouNoMeio)
    expect(() => gravarConfig(arquivo, '{"a":3}', new Set(), { esperado: '{"a":2}' })).toThrow(arquivo)
    expect(ler(arquivo)).toBe('{"a":2,"doClaude":true}')
    expect(ler(arquivo + '.sa-bak')).toBe('{"a":1}')
    expect(readdirSync(dir).sort()).toEqual(['.claude.json', '.claude.json.sa-bak'])
  })

  it('arquivo que não existia na leitura e apareceu, ou que existia e sumiu, também recusa', () => {
    const dir = tmp()
    const arquivo = join(dir, 'mcp.json')
    gravarConfig(arquivo, '{}', new Set(), { esperado: null })
    expect(ler(arquivo)).toBe('{}')
    expect(() => gravarConfig(arquivo, '{"x":1}', new Set(), { esperado: null })).toThrow(ErroMudouNoMeio)
    expect(ler(arquivo)).toBe('{}')
    const sumiu = join(dir, 'sumiu.json')
    expect(() => gravarTexto(sumiu, '{"x":1}', { esperado: '{}' })).toThrow(ErroMudouNoMeio)
    expect(existsSync(sumiu)).toBe(false)
  })

  /** Um controlador em que outro programa regrava o arquivo logo depois de a biblioteca ler (uma vez só). */
  function comIntruso(arquivo: (home: string) => string, novo: (antes: string) => string) {
    const casa = montarCasa()
    const alvo = arquivo(casa.home)
    let armado = false
    let gravado = ''
    const agora = () => {
      if (armado) {
        armado = false
        gravado = novo(ler(alvo))
        writeFileSync(alvo, gravado)
      }
      return new Date('2026-11-09T12:00:00Z')
    }
    const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog: null, agora })
    const item = (id: string) => ctl.universo(id.split(':')[0] as 'claude').find((i) => i.id === id)!
    return { casa, ctl, alvo, item, armar: () => (armado = true), gravado: () => gravado }
  }
  const comChave = (antes: string) => JSON.stringify({ ...JSON.parse(antes), oauthAccount: { doClaude: true } }, null, 2) + '\n'

  it('guardar um conector (json): a mudança do outro programa fica, o conector não sai e nada sobra na biblioteca', () => {
    const t = comIntruso((home) => join(home, '.claude.json'), comChave)
    const item = t.item('claude:mcp:playwright')
    t.armar()
    expect(() => t.ctl.biblioteca.guardar(item)).toThrow(ErroMudouNoMeio)
    expect(ler(t.alvo)).toBe(t.gravado())
    expect(JSON.parse(ler(t.alvo)).mcpServers.playwright).toBeDefined()
    expect(t.ctl.biblioteca.ler().guardados).toEqual([])
    expect(existsSync(join(t.casa.home, '.specialist-agent', 'biblioteca', 'claude', 'mcp', 'playwright.json'))).toBe(false)
    // Sem ninguém no meio, a tentativa seguinte passa e leva a mudança do outro programa junto.
    t.ctl.biblioteca.guardar(t.item('claude:mcp:playwright'))
    const depois = JSON.parse(ler(t.alvo))
    expect(depois.mcpServers.playwright).toBeUndefined()
    expect(depois.oauthAccount).toEqual({ doClaude: true })
  })

  it('guardar um plugin (flag do settings.json) e um conector do Codex (toml): mesma recusa', () => {
    const s = comIntruso((home) => join(home, '.claude', 'settings.json'), comChave)
    const plugin = s.item('claude:plugin:vid@mkt')
    s.armar()
    expect(() => s.ctl.biblioteca.guardar(plugin)).toThrow(ErroMudouNoMeio)
    expect(ler(s.alvo)).toBe(s.gravado())
    expect(s.ctl.biblioteca.ler().guardados).toEqual([])

    const c = comIntruso((home) => join(home, '.codex', 'config.toml'), (antes) => antes + '\n# linha do Codex\n')
    const conector = c.item('codex:mcp:blender')
    c.armar()
    expect(() => c.ctl.biblioteca.guardar(conector)).toThrow(ErroMudouNoMeio)
    expect(ler(c.alvo)).toBe(c.gravado())
    expect(c.ctl.biblioteca.ler().guardados).toEqual([])
  })

  describe('fora de guardar: devolver, criar, atualizarConector e removerCriados', () => {
    afterEach(() => void vi.mocked(readFileSync).mockImplementation(fsReal.readFileSync))

    /**
     * Outro programa grava no arquivo logo depois da n-ésima leitura dele pela biblioteca (uma vez só): a última
     * leitura antes da mudança. Devolve o texto que o outro programa deixou.
     */
    function intrusoNaLeitura(alvo: string, n: number, novo: (antes: string | null) => string): () => string | null {
      let faltam = n
      let gravado: string | null = null
      const lerDeVerdade = fsReal.readFileSync as (...args: unknown[]) => string | Buffer
      vi.mocked(readFileSync).mockImplementation(((...args: unknown[]) => {
        const agora = args[0] === alvo && faltam > 0 && --faltam === 0
        let lido: string | null = null
        try {
          const r = lerDeVerdade(...args)
          lido = String(r)
          return r
        } finally {
          if (agora) {
            gravado = novo(lido)
            fsReal.writeFileSync(alvo, gravado)
          }
        }
      }) as typeof readFileSync)
      return () => gravado
    }
    function montar() {
      const casa = montarCasa()
      const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog: null, agora: () => new Date('2026-11-09T12:00:00Z') })
      const item = (id: string) => ctl.universo(id.split(':')[0] as 'claude').find((i) => i.id === id)!
      return { casa, ctl, bib: ctl.biblioteca, item }
    }
    const comLinha = (antes: string | null) => '# linha do Codex\n' + (antes ?? '')
    const comChaveOuNovo = (antes: string | null) => comChave(antes ?? '{}')
    const SA = ['mcpServers', 'specialist-agent']
    const NPX = { command: 'npx', args: ['-y', 'specialist-agent', 'mcp'] }

    it('devolver um conector (json), um plugin (flag) e um conector do Codex (toml): recusa e o item continua guardado', () => {
      const casos = [
        { id: 'claude:mcp:playwright', arquivo: ['.claude.json'], novo: comChaveOuNovo },
        { id: 'claude:plugin:vid@mkt', arquivo: ['.claude', 'settings.json'], novo: comChaveOuNovo },
        { id: 'codex:mcp:blender', arquivo: ['.codex', 'config.toml'], novo: comLinha },
      ]
      for (const caso of casos) {
        const t = montar()
        const alvo = join(t.casa.home, ...caso.arquivo)
        const g = t.bib.guardar(t.item(caso.id))
        const gravado = intrusoNaLeitura(alvo, 1, caso.novo)
        expect(() => t.bib.devolver(g), caso.id).toThrow(ErroMudouNoMeio)
        expect(ler(alvo), caso.id).toBe(gravado())
        expect(t.bib.ler().guardados.map((x) => x.id)).toEqual([caso.id])
        if (g.para) expect(existsSync(g.para), caso.id).toBe(true)
        // Sem ninguém no meio, a tentativa seguinte devolve e leva a mudança do outro programa junto.
        t.bib.devolver(g)
        expect(t.bib.ler().guardados).toEqual([])
        expect(ler(alvo), caso.id).toContain(caso.novo === comLinha ? '# linha do Codex' : '"doClaude": true')
      }
    })

    it('criar o registro do conector (json e toml, em arquivo que existe e em arquivo novo): recusa e nada é anotado', () => {
      const t = montar()
      const casos = [
        { ia: 'cursor' as const, alavanca: { modo: 'json' as const, arquivo: join(t.casa.home, '.cursor', 'mcp.json'), chave: SA }, novo: comChaveOuNovo },
        { ia: 'cursor' as const, alavanca: { modo: 'json' as const, arquivo: join(t.casa.home, '.cursor', 'novo.json'), chave: SA }, novo: comChaveOuNovo },
        { ia: 'codex' as const, alavanca: { modo: 'toml' as const, arquivo: join(t.casa.home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'specialist-agent'] }, novo: comLinha },
        { ia: 'codex' as const, alavanca: { modo: 'toml' as const, arquivo: join(t.casa.home, '.codex', 'novo.toml'), tabela: ['mcp_servers', 'specialist-agent'] }, novo: comLinha },
      ]
      for (const { ia, alavanca, novo } of casos) {
        const gravado = intrusoNaLeitura(alavanca.arquivo, 1, novo)
        expect(() => t.bib.criar({ ia, alavanca, valor: NPX }), alavanca.arquivo).toThrow(ErroMudouNoMeio)
        expect(ler(alavanca.arquivo), alavanca.arquivo).toBe(gravado())
        expect(existsSync(alavanca.arquivo + '.sa-bak'), alavanca.arquivo).toBe(false)
      }
      expect(t.bib.ler().criados).toEqual([])
    })

    it('atualizarConector: recusa e o manifesto continua com o registro de antes', () => {
      const t = montar()
      const cursor = { modo: 'json' as const, arquivo: join(t.casa.home, '.cursor', 'mcp.json'), chave: SA }
      const codex = { modo: 'toml' as const, arquivo: join(t.casa.home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'specialist-agent'] }
      const CMD = { command: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp'] }
      t.bib.criar({ ia: 'cursor', alavanca: cursor, valor: NPX })
      t.bib.criar({ ia: 'codex', alavanca: codex, valor: NPX })
      for (const [ia, alavanca, novo] of [['cursor', cursor, comChaveOuNovo], ['codex', codex, comLinha]] as const) {
        const gravado = intrusoNaLeitura(alavanca.arquivo, 1, novo)
        expect(() => t.bib.atualizarConector(ia, { alavanca, valor: CMD }), ia).toThrow(ErroMudouNoMeio)
        expect(ler(alavanca.arquivo), ia).toBe(gravado())
        expect(ler(alavanca.arquivo), ia).not.toContain('"cmd"')
      }
      expect(t.bib.ler().criados.map((c) => c.valor)).toEqual([NPX, NPX])
    })

    it('removerCriados: não regrava nem apaga o arquivo em que outro programa gravou depois da leitura', () => {
      const casos = [
        // O arquivo já existia: sairia só o registro, por regravação.
        { ia: 'cursor' as const, alavanca: (home: string) => ({ modo: 'json' as const, arquivo: join(home, '.cursor', 'mcp.json'), chave: SA }), novo: comChaveOuNovo },
        { ia: 'codex' as const, alavanca: (home: string) => ({ modo: 'toml' as const, arquivo: join(home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'specialist-agent'] }), novo: comLinha },
        // O arquivo é do Specialist Agent e ficaria vazio: seria apagado, com a mudança do outro programa dentro.
        { ia: 'cursor' as const, alavanca: (home: string) => ({ modo: 'json' as const, arquivo: join(home, '.cursor', 'novo.json'), chave: SA }), novo: comChaveOuNovo },
        { ia: 'codex' as const, alavanca: (home: string) => ({ modo: 'toml' as const, arquivo: join(home, '.codex', 'novo.toml'), tabela: ['mcp_servers', 'specialist-agent'] }), novo: comLinha },
      ]
      for (const caso of casos) {
        const t = montar()
        const alavanca = caso.alavanca(t.casa.home)
        expect(t.bib.criar({ ia: caso.ia, alavanca, valor: NPX })).toBe(true)
        // A primeira leitura é a conferência de que dá para ler; a segunda, a de antes da mudança.
        const gravado = intrusoNaLeitura(alavanca.arquivo, 2, caso.novo)
        expect(() => t.bib.removerCriados(caso.ia), alavanca.arquivo).toThrow(ErroMudouNoMeio)
        expect(existsSync(alavanca.arquivo), alavanca.arquivo).toBe(true)
        expect(ler(alavanca.arquivo), alavanca.arquivo).toBe(gravado())
        expect(ler(alavanca.arquivo), alavanca.arquivo).toContain('specialist-agent')
        expect(t.bib.ler().criados).toHaveLength(1)
        // Sem ninguém no meio, sai o registro e fica a mudança do outro programa.
        expect(t.bib.removerCriados(caso.ia).removidos).toHaveLength(1)
        expect(ler(alavanca.arquivo), alavanca.arquivo).not.toContain('specialist-agent')
        expect(ler(alavanca.arquivo), alavanca.arquivo).toContain(caso.novo === comLinha ? '# linha do Codex' : '"doClaude": true')
      }
    })
  })
})