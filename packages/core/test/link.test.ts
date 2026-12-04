// specialist-agent:// links from the site: only actions, parameters and targets on the allowlist.
import { describe, expect, it } from 'vitest'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { indexCatalog } from '../src/catalog.ts'
import { decodeCode, encodeSetup } from '../src/codes.ts'
import { requestPath, readLink, buildLink } from '../src/link.ts'
import { loadCatalog } from '../src/node/catalog.ts'

const CATALOG_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json')
const { catalog } = loadCatalog({ path: CATALOG_PATH, cachePath: null })
const index = indexCatalog(catalog)

describe('links specialist-agent://', () => {
  it('reads instalar, remover and desligar with ids, combos and SA- codes', () => {
    expect(readLink('specialist-agent://instalar?ids=ollama,context7', index)).toEqual({ acao: 'instalar', alvos: ['ollama', 'context7'], ids: ['ollama', 'context7'] })
    expect(readLink('specialist-agent://remover/?ids=ollama', index)?.acao).toBe('remover')
    expect(readLink('SPECIALIST-AGENT://DESLIGAR?ids=Ollama', index)).toEqual({ acao: 'desligar', alvos: ['ollama'], ids: ['ollama'] })
    const combo = readLink('specialist-agent://instalar?ids=combo%3Aia-local', index)
    expect(combo?.ids).toEqual(index.packById['ia-local']!.mods)
    const code = encodeSetup(['ollama', 'n8n'])
    expect(readLink(`specialist-agent://instalar?ids=${code},ollama`, index)?.ids).toEqual(['ollama', 'n8n'])
  })

  it('buildLink and readLink agree', () => {
    const link = buildLink('instalar', ['combo:metodo', 'ollama'])
    expect(link).toBe('specialist-agent://instalar?ids=combo%3Ametodo,ollama')
    expect(readLink(link, index)?.alvos).toEqual(['combo:metodo', 'ollama'])
  })

  it('refuses what is not on the allowlist', () => {
    const bad = [
      '',
      'https://instalar?ids=ollama',
      'specialist-agent://apagar?ids=ollama',
      'specialist-agent://instalar',
      'specialist-agent://instalar?ids=',
      'specialist-agent://instalar?ids=nao-existe-xyz',
      'specialist-agent://instalar?ids=ollama&cmd=calc',
      'specialist-agent://instalar?ids=ollama&ids=n8n',
      'specialist-agent://instalar/outro?ids=ollama',
      'specialist-agent://user:x@instalar?ids=ollama',
      'specialist-agent://instalar:99?ids=ollama',
      'specialist-agent://instalar?ids=ollama#x',
      'specialist-agent://instalar?ids=ollama" agent uninstall --all-data "',
      'specialist-agent://instalar?ids=ollama%20--all-data',
      'specialist-agent://instalar?ids=combo:nao-existe',
      'specialist-agent://instalar?ids=PLUG-' + encodeSetup(['ollama']).slice(3),
      'specialist-agent://instalar?ids=' + encodeSetup(['ollama', 'nao-existe-xyz']),
      'specialist-agent://instalar?ids=../../etc',
      'specialist-agent://instalar?ids=' + 'a'.repeat(3000),
      'specialist-agent://instalar?ids=' + Array.from({ length: 61 }, () => 'ollama').join(','),
    ]
    for (const r of bad) expect(readLink(r, index), r).toBeNull()
    expect(readLink(42, index)).toBeNull()
  })

  it('manager path for each action', () => {
    expect(requestPath({ acao: 'instalar', ids: ['ollama', 'n8n'] })).toBe('/?instalar=ollama,n8n')
    expect(requestPath({ acao: 'remover', ids: ['ollama'] })).toBe('/?remover=ollama')
    expect(requestPath({ acao: 'desligar', ids: ['context7'] })).toBe('/?desligar=context7')
    const many = catalog.itens.slice(0, 40).map((m) => m.id)
    const route = requestPath({ acao: 'instalar', ids: many })
    expect(route.startsWith('/?codigo=SA-')).toBe(true)
    expect(decodeCode(decodeURIComponent(route.slice('/?codigo='.length)))).toEqual(many)
  })
})
