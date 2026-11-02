import { describe, expect, it } from 'vitest'
import {
  comSetup,
  escolher,
  escolhidos,
  instaladosPorItem,
  mesclar,
  mesmoConteudo,
  normalizarPerfil,
  perfilVazio,
  salvarDispositivo,
  salvarEnvioWeb,
  type Dispositivo,
} from '../src/perfil.ts'

const t = (s: number) => new Date(Date.UTC(2026, 10, 1, 12, 0, s))
const pc = (id: string, s: number, itemIds: string[]): Dispositivo => ({
  id,
  nome: 'PC ' + id,
  so: 'win',
  vistoEm: t(s).toISOString(),
  instalados: Object.fromEntries(itemIds.map((i) => [`skill:${i}`, { chave: `skill:${i}`, nome: i, tipo: 'skill', itemId: i, ativo: true }])),
})

describe('perfil', () => {
  it('escolhas: o que mudou por último vence, nos dois sentidos', () => {
    const base = perfilVazio(t(0))
    const site = escolher(base, ['ollama', 'comfyui'], true, t(1))
    const app = escolher(escolher(base, ['ollama'], true, t(2)), ['ollama'], false, t(3))
    const a = mesclar(site, app)
    const b = mesclar(app, site)
    expect(escolhidos(a)).toEqual(['comfyui'])
    expect(mesmoConteudo(a, b)).toBe(true)
    expect(mesmoConteudo(mesclar(a, a), a)).toBe(true)
  })

  it('comSetup marca o que saiu da lista', () => {
    const p = comSetup(comSetup(perfilVazio(t(0)), ['a1', 'b2', 'c3'], t(1)), ['b2'], t(2))
    expect(escolhidos(p)).toEqual(['b2'])
    expect(p.escolhas.a1).toEqual({ on: false, em: t(2).toISOString() })
  })

  it('aparelhos: cada um fica com o retrato mais novo', () => {
    const a = salvarDispositivo(perfilVazio(t(0)), pc('casa1234', 5, ['ollama']), t(5))
    const b = salvarDispositivo(perfilVazio(t(0)), pc('casa1234', 9, ['ollama', 'comfyui']), t(9))
    const c = salvarDispositivo(perfilVazio(t(0)), pc('trab5678', 7, ['ollama']), t(7))
    const junto = mesclar(mesclar(a, b), c)
    expect(Object.keys(junto.dispositivos).sort()).toEqual(['casa1234', 'trab5678'])
    expect(Object.keys(junto.dispositivos.casa1234!.instalados)).toHaveLength(2)
    expect(instaladosPorItem(junto).get('ollama')?.map((d) => d.id).sort()).toEqual(['casa1234', 'trab5678'])
  })

  it('normalizar descarta o que não serve e limpa marcas velhas', () => {
    const p = normalizarPerfil(
      {
        atualizadoEm: 'ontem',
        escolhas: { ok1: { on: true, em: t(1).toISOString() }, 'NAO VALE': { on: true, em: t(1).toISOString() }, velho: { on: false, em: '2020-01-01T00:00:00Z' } },
        dispositivos: { x: { so: 'win', vistoEm: t(1).toISOString() }, abcdef12: { so: 'dos', vistoEm: t(1).toISOString() }, casa1234: { so: 'mac', vistoEm: t(1).toISOString(), instalados: { k: { nome: 'n', tipo: 'skill', itemId: 'Ruim!' } } } },
        web: { minha: { on: true, em: t(1).toISOString(), itemId: 'ok1' } },
        idioma: { valor: 'fr', em: t(1).toISOString() },
      },
      t(10),
    )
    expect(Object.keys(p.escolhas)).toEqual(['ok1'])
    expect(Object.keys(p.dispositivos)).toEqual(['casa1234'])
    expect(p.dispositivos.casa1234!.instalados.k!.itemId).toBeUndefined()
    expect(p.web.minha!.itemId).toBe('ok1')
    expect(p.idioma).toBeUndefined()
    expect(normalizarPerfil('lixo').escolhas).toEqual({})
  })

  it('envio para a web registra e não grava de novo à toa', () => {
    const a = salvarEnvioWeb(perfilVazio(t(0)), 'pdf-tools', { itemId: 'pdf', on: true }, t(1))
    expect(salvarEnvioWeb(a, 'pdf-tools', { itemId: 'pdf', on: true }, t(2))).toBe(a)
    expect(salvarEnvioWeb(a, 'pdf-tools', { itemId: 'pdf', on: false }, t(3)).web['pdf-tools']!.on).toBe(false)
  })
})
