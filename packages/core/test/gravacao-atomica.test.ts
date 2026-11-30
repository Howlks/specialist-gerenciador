// Gravação de arquivos do controlador: temporário e troca de nome, sem sobra no disco. Tudo em pasta temporária.
import { cpSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gravarJson, gravarTexto, mover } from '../src/node/controlador/arquivos.ts'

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
    gravarJson(arquivo, { token: 'x' }, { modo: 0o600 })
    expect(statSync(arquivo).mode & 0o777).toBe(0o600)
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

  it('a sobra de uma cópia que o processo deixou ao cair sai antes da nova cópia', () => {
    const { de, para } = montar()
    mkdirSync(`${para}.sa-movendo`, { recursive: true })
    writeFileSync(join(`${para}.sa-movendo`, 'lixo.txt'), 'de antes')
    mover(de, para, { renomear: outroDisco, copiar: (a, b) => cpSync(a, b, { recursive: true }) })
    expect(readdirSync(para).sort()).toEqual(['SKILL.md', 'rules'])
    expect(readdirSync(dirname(para))).toEqual(['minha-skill'])
  })

  it('destino que já existe continua recusado, sem mexer em nada', () => {
    const { de, para } = montar()
    mkdirSync(para, { recursive: true })
    expect(() => mover(de, para, { renomear: outroDisco })).toThrow(/já existe/)
    expect(readFileSync(join(de, 'SKILL.md'), 'utf8')).toBe('inteira')
  })
})