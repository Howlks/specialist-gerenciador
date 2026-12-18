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
  it('reads install, remove and disable with ids, combos and SA- codes', () => {
    expect(readLink('specialist-agent://install?ids=ollama,context7', index)).toEqual({ action: 'install', targets: ['ollama', 'context7'], ids: ['ollama', 'context7'] })
    expect(readLink('specialist-agent://remove/?ids=ollama', index)?.action).toBe('remove')
    expect(readLink('SPECIALIST-AGENT://DISABLE?ids=Ollama', index)).toEqual({ action: 'disable', targets: ['ollama'], ids: ['ollama'] })
    const combo = readLink('specialist-agent://install?ids=combo%3Aia-local', index)
    expect(combo?.ids).toEqual(index.packById['ia-local']!.mods)
    const code = encodeSetup(['ollama', 'n8n'])
    expect(readLink(`specialist-agent://install?ids=${code},ollama`, index)?.ids).toEqual(['ollama', 'n8n'])
  })

  it('buildLink and readLink agree', () => {
    const link = buildLink('install', ['combo:metodo', 'ollama'])
    expect(link).toBe('specialist-agent://install?ids=combo%3Ametodo,ollama')
    expect(readLink(link, index)?.targets).toEqual(['combo:metodo', 'ollama'])
  })

  it('refuses what is not on the allowlist', () => {
    const bad = [
      '',
      'https://install?ids=ollama',
      'specialist-agent://apagar?ids=ollama',
      'specialist-agent://delete?ids=ollama',
      'specialist-agent://instalar?ids=ollama',
      'specialist-agent://remover?ids=ollama',
      'specialist-agent://desligar?ids=ollama',
      'specialist-agent://install',
      'specialist-agent://install?ids=',
      'specialist-agent://install?ids=nao-existe-xyz',
      'specialist-agent://install?ids=ollama&cmd=calc',
      'specialist-agent://install?ids=ollama&ids=n8n',
      'specialist-agent://install/outro?ids=ollama',
      'specialist-agent://user:x@install?ids=ollama',
      'specialist-agent://install:99?ids=ollama',
      'specialist-agent://install?ids=ollama#x',
      'specialist-agent://install?ids=ollama" agent uninstall --all-data "',
      'specialist-agent://install?ids=ollama%20--all-data',
      'specialist-agent://install?ids=combo:nao-existe',
      'specialist-agent://install?ids=PLUG-' + encodeSetup(['ollama']).slice(3),
      'specialist-agent://install?ids=' + encodeSetup(['ollama', 'nao-existe-xyz']),
      'specialist-agent://install?ids=../../etc',
      'specialist-agent://install?ids=' + 'a'.repeat(3000),
      'specialist-agent://install?ids=' + Array.from({ length: 61 }, () => 'ollama').join(','),
      'specialist-agent://constructor?ids=ollama',
      'specialist-agent://__proto__?ids=ollama',
    ]
    for (const r of bad) expect(readLink(r, index), r).toBeNull()
    expect(readLink(42, index)).toBeNull()
  })

  it('manager path for each action, with the English parameter names (window-parameters.ts)', () => {
    expect(requestPath({ action: 'install', ids: ['ollama', 'n8n'] })).toBe('/?install=ollama,n8n')
    expect(requestPath({ action: 'remove', ids: ['ollama'] })).toBe('/?remove=ollama')
    expect(requestPath({ action: 'disable', ids: ['context7'] })).toBe('/?disable=context7')
    const many = catalog.items.slice(0, 40).map((m) => m.id)
    const route = requestPath({ action: 'install', ids: many })
    expect(route.startsWith('/?code=SA-')).toBe(true)
    expect(decodeCode(decodeURIComponent(route.slice('/?code='.length)))).toEqual(many)
  })
})
