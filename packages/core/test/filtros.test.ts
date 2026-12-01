// Filters, search and sort against the real catalog: the same rule as the site and the manager.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  DESCONHECIDO, FACETAS, alternar, deParams, distancia, entradasDeItens, entradasDePacks, faltaDisco, filtrar, filtroVazio, filtrosAtivos,
  paraParams, pontuar, temFiltroNaUrl, valoresDaFaceta, type Entrada, type Filtro,
} from '../src/filtros.ts'
import type { Catalog } from '../src/types.ts'

const CATALOGO = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), 'utf8')) as Catalog
const ITENS = entradasDeItens(CATALOGO)
const PACKS = entradasDePacks(CATALOGO, ITENS)
const AGORA = Date.parse(CATALOGO.atualizadoEm || '2026-11-09')
const ctx = { agora: AGORA, limiteEstrelas: CATALOGO.limiteEstrelas }
const um = (id: string) => ITENS.find((e) => e.id === id)!
const ids = (l: readonly Entrada[]) => l.map((e) => e.id)
const com = (mudanca: Partial<Filtro>): Filtro => ({ ...filtroVazio(), novos: true, ...mudanca })

describe('atributos de cada item', () => {
  it('saem dos dados: IA, uso, rede, acesso, placa e tamanho', () => {
    const fd = um('frontend-design').atr
    expect(fd.alvo).toEqual(['claude-code', 'claude-app'])
    expect(fd.rede).toEqual(['online'])
    expect(fd.acesso).toEqual(['claude'])
    expect(fd.gpu).toEqual(['nenhuma'])
    expect(fd.uso).toContain('web')
    expect(fd.tamanhoMb).toBeGreaterThan(0)

    const supa = um('supabase-mcp').atr
    expect(supa.alvo).toEqual(expect.arrayContaining(['claude-code', 'cursor', 'codex', 'chatgpt']))
    expect(supa.uso).toContain('dados')
    expect(supa.acesso).toEqual(['conta'])

    const ollama = um('ollama').atr
    expect(ollama.alvo).toEqual(['outra'])
    expect(ollama.uso).toContain('local')
    expect(ollama.rede).toEqual(['offline'])
    expect(ollama.acesso).toEqual(['livre'])
    // Program that downloads models: the real size is not the repository's, so it stays without a value.
    expect(ollama.tamanho).toEqual([DESCONHECIDO])

    expect(um('fooocus').atr.tamanhoMb).toBe(40 * 1024)
    expect(um('fooocus').atr.tamanho).toEqual(['mais1g'])
    expect(um('wan22').atr.gpu).toEqual(expect.arrayContaining(['nvidia']))
    expect(um('wan22').atr.gpu).not.toContain('amd')
    expect(um('ghidra').atr.uso).toContain('seguranca')
    expect(um('x64dbg').atr.uso).toContain('seguranca')
    expect(um('chrome-devtools').atr.uso).not.toContain('seguranca')
    expect(um('ida-mcp').atr.acesso).toEqual(['pago'])
    expect(um('frontend-design').atr.midia).toEqual(expect.arrayContaining(['video', 'video-pt', 'video-en']))
  })

  it('o que o catálogo não diz fica "não informado", nunca inventado', () => {
    const semLicenca = ITENS.find((e) => !CATALOGO.itens.find((m) => m.id === e.id)!.gh.licenca)!
    expect(semLicenca.atr.licenca).toEqual([DESCONHECIDO])
    // Program without models and without Claude: cannot know whether it needs internet or an account.
    expect(um('godot').atr.rede).toEqual([DESCONHECIDO])
    expect(um('godot').atr.acesso).toEqual([DESCONHECIDO])
    // No ChatGPT without a remote server in the data.
    expect(ITENS.filter((e) => e.atr.alvo.includes('chatgpt')).map((e) => e.id)).toEqual(['supabase-mcp'])
  })

  it('pack: soma o que tem, cruza onde roda, fica com o pior nível de segurança', () => {
    const rev = PACKS.find((p) => p.id === 'reversa-pc')!.atr
    expect(rev.uso).toContain('seguranca')
    const itens = CATALOGO.pacotes.find((p) => p.id === 'reversa-pc')!.mods.map(um)
    expect(rev.so).toEqual(['win', 'mac', 'linux'].filter((o) => itens.every((e) => e.atr.so.includes(o))))
    expect(rev.estrelas).toBe(itens.reduce((n, e) => n + e.atr.estrelas, 0))
    const local = PACKS.find((p) => p.id === 'ia-local')!.atr
    expect(local.rede).toEqual(['offline'])
  })
})

describe('busca', () => {
  it('aguenta erro de digitação, acento e o começo da palavra', () => {
    const buscar = (q: string) => ids(filtrar(ITENS, com({ q }), ctx).lista)
    expect(buscar('olama')[0]).toBe('ollama')
    expect(buscar('blendr')).toContain('blender')
    expect(buscar('superpowres')[0]).toBe('superpowers')
    expect(buscar('dublagem').length).toBeGreaterThan(3)
    expect(buscar('seguranca')).toEqual(buscar('segurança'))
    expect(buscar('godo')).toEqual(expect.arrayContaining(['godot', 'godot-mcp']))
    expect(buscar('zzqxj')).toEqual([])
  })
  it('procura no nome, na descrição e nas etiquetas, e o nome pesa mais', () => {
    expect(pontuar(um('ollama').busca, 'ollama')).toBeGreaterThan(pontuar(um('open-webui').busca, 'ollama'))
    expect(ids(filtrar(ITENS, com({ q: 'transcribe' }), ctx).lista)).toContain('whisper')
    expect(ids(filtrar(ITENS, com({ q: 'Python' }), ctx).lista).length).toBeGreaterThan(10)
    expect(distancia('blendr', 'blender')).toBe(1)
    expect(distancia('ab', 'ba')).toBe(1)
  })
})

describe('filtro e contagens', () => {
  it('valores do mesmo grupo somam; grupos diferentes se cruzam', () => {
    const skills = filtrar(ITENS, com({ f: { tipo: ['skill'] } }), ctx).lista
    const skillsEPlugins = filtrar(ITENS, com({ f: { tipo: ['skill', 'plugin'] } }), ctx).lista
    expect(skillsEPlugins.length).toBeGreaterThan(skills.length)
    const jogos = filtrar(ITENS, com({ f: { tipo: ['skill'], uso: ['jogos'] } }), ctx).lista
    expect(jogos.every((e) => e.atr.tipo.includes('skill') && e.atr.uso.includes('jogos'))).toBe(true)
  })
  it('a conta de cada valor é o que aparece ao marcar só ele, mantendo os outros grupos', () => {
    const f = com({ f: { tipo: ['skill'], so: ['win'] } })
    const r = filtrar(ITENS, f, ctx)
    for (const tipo of ['skill', 'plugin', 'mcp']) {
      const marcado = filtrar(ITENS, { ...f, f: { ...f.f, tipo: [tipo] } }, ctx).lista.length
      expect(r.contagens.f.tipo[tipo], tipo).toBe(marcado)
    }
    for (const so of ['win', 'mac', 'linux']) expect(r.contagens.f.so[so], so).toBe(filtrar(ITENS, { ...f, f: { ...f.f, so: [so] } }, ctx).lista.length)
    expect(r.contagens.dias[0]).toBe(r.lista.length)
  })
  it('estrelas de/até, atualizado há pouco, apoio e os novos escondidos', () => {
    const r = filtrar(ITENS, com({ estrelasMin: 1000, estrelasMax: 20000 }), ctx).lista
    expect(r.every((e) => e.atr.estrelas >= 1000 && e.atr.estrelas <= 20000)).toBe(true)
    const semana = filtrar(ITENS, com({ dias: 7 }), ctx).lista
    expect(semana.every((e) => AGORA - e.atr.push <= 7 * 864e5)).toBe(true)
    const padrao = filtrar(ITENS, { ...filtroVazio() }, ctx)
    expect(padrao.lista.every((e) => e.atr.estrelas >= CATALOGO.limiteEstrelas)).toBe(true)
    expect(padrao.lista.length + padrao.contagens.novos).toBe(ITENS.length)
  })
  it('cabe no PC e situação no computador vêm do contexto', () => {
    const naoCabe = (id: string) => id === 'wan22'
    const r = filtrar(ITENS, com({ cabe: true }), { ...ctx, naoCabe })
    expect(ids(r.lista)).not.toContain('wan22')
    expect(r.contagens.cabe).toBe(ITENS.length - 1)
    const estado = (id: string) => (id === 'ollama' ? 'atualizar' : id === 'superpowers' ? 'instalado' : null)
    expect(ids(filtrar(ITENS, com({ f: { estado: ['atualizar'] } }), { ...ctx, estado }).lista)).toEqual(['ollama'])
    expect(ids(filtrar(ITENS, com({ f: { estado: ['instalado'] } }), { ...ctx, estado }).lista).sort()).toEqual(['ollama', 'superpowers'])
    expect(filtrar(ITENS, com({ f: { estado: ['nao'] } }), { ...ctx, estado }).lista).toHaveLength(ITENS.length - 2)
    const packs = filtrar(PACKS, com({ cabe: true }), { ...ctx, naoCabe })
    expect(packs.lista.every((p) => !p.itens.includes('wan22'))).toBe(true)
  })
  it('falta de disco só quando o tamanho e o espaço livre são conhecidos', () => {
    expect(faltaDisco(um('fooocus').atr, 20)).toBe(true)
    expect(faltaDisco(um('fooocus').atr, 80)).toBe(false)
    expect(faltaDisco(um('fooocus').atr, null)).toBe(false)
    expect(faltaDisco(um('ollama').atr, 1)).toBe(false)
  })
})

describe('ordem', () => {
  it('relevância, estrelas, atualizado, tamanho e nome', () => {
    const lista = (ordem: Filtro['ordem'], q = '') => filtrar(ITENS, com({ ordem, q }), { ...ctx, lang: 'en' }).lista
    const est = lista('estrelas')
    expect(est.every((e, i) => !i || est[i - 1]!.atr.estrelas >= e.atr.estrelas)).toBe(true)
    const tam = lista('tamanho').filter((e) => e.atr.tamanhoMb != null)
    expect(tam.every((e, i) => !i || tam[i - 1]!.atr.tamanhoMb! <= e.atr.tamanhoMb!)).toBe(true)
    expect(lista('tamanho').at(-1)!.atr.tamanhoMb).toBeNull()
    const upd = lista('atualizado')
    expect(upd.every((e, i) => !i || upd[i - 1]!.atr.push >= e.atr.push)).toBe(true)
    const nomes = lista('nome').map((e) => e.nomeEn)
    expect(nomes).toEqual([...nomes].sort((a, b) => a.localeCompare(b, 'en')))
    expect(lista('relevancia', 'godot')[0]!.id).toMatch(/^godot/)
  })
})

describe('endereço', () => {
  it('vai e volta pela URL, sem perder os outros parâmetros', () => {
    let f = com({ q: 'voz', estrelasMin: 500, dias: 30, cabe: true, ordem: 'tamanho' })
    f = alternar(alternar(alternar(f, 'tipo', 'app'), 'so', 'win'), 'licenca', 'MIT')
    const p = paraParams(f, new URLSearchParams('lang=en&item=ollama'))
    expect(p.get('lang')).toBe('en')
    expect(p.get('item')).toBe('ollama')
    expect(temFiltroNaUrl(p)).toBe(true)
    expect(deParams(p)).toEqual(f)
    expect(filtrosAtivos(f)).toBe(7)
    expect(alternar(f, 'tipo', 'app').f.tipo).toBeUndefined()
    expect(paraParams(filtroVazio()).toString()).toBe('')
  })
  it('valor desconhecido ou fora do formato fica de fora', () => {
    const f = deParams(new URLSearchParams('ia=cursor,nada&so=win,<script>&emin=-5&ordem=xyz&placa=amd'))
    expect(f.f.alvo).toEqual(['cursor'])
    expect(f.f.so).toEqual(['win'])
    expect(f.f.gpu).toEqual(['amd'])
    expect(f.estrelasMin).toBe(0)
    expect(f.ordem).toBe('relevancia')
  })
})

describe('valores de cada grupo', () => {
  it('fixos na ordem, e licença e linguagem pelas mais comuns, com "não informado" no fim', () => {
    expect(valoresDaFaceta('so', ITENS)).toEqual(['win', 'mac', 'linux'])
    const lic = valoresDaFaceta('licenca', ITENS)
    expect(lic[0]).toBe('MIT')
    expect(lic.at(-1)).toBe(DESCONHECIDO)
    expect(valoresDaFaceta('linguagem', ITENS)).toContain('Python')
    expect(valoresDaFaceta('tipo', ITENS, CATALOGO)).toEqual(expect.arrayContaining(Object.keys(CATALOGO.tipos)))
    for (const k of FACETAS) expect(Array.isArray(valoresDaFaceta(k, ITENS, CATALOGO)), k).toBe(true)
  })
  it('rápido: o catálogo inteiro, com busca e contagens, em poucos milissegundos', () => {
    // The best of 10 rounds: the machine busy with other things does not break the test.
    let melhor = Infinity
    for (let i = 0; i < 10; i++) {
      const t = performance.now()
      filtrar(ITENS, com({ q: 'blendr videos dublagm', f: { so: ['win'] } }), ctx)
      melhor = Math.min(melhor, performance.now() - t)
    }
    expect(melhor).toBeLessThan(30)
  })
})

describe('nomes dos filtros', () => {
  it('todo grupo e todo valor fixo têm português e inglês diferentes do código', async () => {
    const { rotuloGrupo, rotuloValor, rotuloOrdem, rotuloDias } = await import('../src/filtros-textos.ts')
    const { VALORES_FIXOS, ORDENS, PASSOS_DIAS } = await import('../src/filtros.ts')
    for (const k of FACETAS) expect([rotuloGrupo(k, 'pt'), rotuloGrupo(k, 'en')].every(Boolean), k).toBe(true)
    for (const [k, vs] of Object.entries(VALORES_FIXOS)) for (const v of vs!) {
      const pt = rotuloValor(k as never, v, 'pt')
      const en = rotuloValor(k as never, v, 'en')
      expect(pt && en && (pt !== v || ['win', 'mac', 'linux', 'cursor', 'codex', 'nvidia', 'amd', 'intel'].includes(v)), `${k}.${v}`).toBeTruthy()
    }
    for (const o of ORDENS) expect(rotuloOrdem(o, 'en')).not.toBe(rotuloOrdem(o, 'pt'))
    expect(rotuloValor('licenca', 'MIT', 'en')).toBe('MIT')
    expect(rotuloValor('linguagem', DESCONHECIDO, 'en')).toBe('Not stated')
    expect(PASSOS_DIAS.map((d) => rotuloDias(d, 'pt'))).toContain('Últimos 30 dias')
  })
})
