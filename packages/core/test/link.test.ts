// specialist-agent:// links from the site: only actions, parameters and targets on the allowlist.
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { indexCatalog } from '../src/catalog.ts'
import { decodeCode, encodeSetup } from '../src/codes.ts'
import { LEGACY_LINK_ACTIONS, requestPath, readLink, buildLink } from '../src/link.ts'
import { loadCatalog } from '../src/node/catalog.ts'

const CATALOG_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json')
const { catalog } = loadCatalog({ path: CATALOG_PATH, cachePath: null })
const index = indexCatalog(catalog)

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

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

  it('manager path for each action, with the 3.2.0 parameter names until the cutover (window-parameters.ts)', () => {
    expect(requestPath({ action: 'install', ids: ['ollama', 'n8n'] })).toBe('/?instalar=ollama,n8n')
    expect(requestPath({ action: 'remove', ids: ['ollama'] })).toBe('/?remover=ollama')
    expect(requestPath({ action: 'disable', ids: ['context7'] })).toBe('/?desligar=context7')
    const many = catalog.itens.slice(0, 40).map((m) => m.id)
    const route = requestPath({ action: 'install', ids: many })
    expect(route.startsWith('/?codigo=SA-')).toBe(true)
    expect(decodeCode(decodeURIComponent(route.slice('/?codigo='.length)))).toEqual(many)
  })
})

describe('the 3.2.0 action names (hidden compatibility)', () => {
  // The full list, written out: removing or changing an old name has to change this test too.
  const OLD = { instalar: 'install', remover: 'remove', desligar: 'disable' }

  it('the table holds exactly the old names, and each one reads as its English action', () => {
    expect(LEGACY_LINK_ACTIONS).toEqual(OLD)
    for (const [pt, en] of Object.entries(OLD)) {
      expect(readLink(`specialist-agent://${pt}?ids=ollama`, index)).toEqual({ action: en, targets: ['ollama'], ids: ['ollama'] })
      expect(readLink(`specialist-agent://${pt.toUpperCase()}/?ids=combo%3Aia-local`, index)?.action).toBe(en)
    }
  })

  it('an old link gets the same limits as an English one', () => {
    for (const r of ['specialist-agent://instalar', 'specialist-agent://instalar?ids=ollama&cmd=calc', 'specialist-agent://instalar?ids=nao-existe-xyz', 'specialist-agent://user:x@remover?ids=ollama']) expect(readLink(r, index), r).toBeNull()
  })

  it('buildLink writes the old name only when asked (the site, which every installed agent must read)', () => {
    expect(buildLink('install', ['combo:metodo', 'ollama'], { legacy: true })).toBe('specialist-agent://instalar?ids=combo%3Ametodo,ollama')
    expect(buildLink('remove', ['ollama'], { legacy: true })).toBe('specialist-agent://remover?ids=ollama')
    expect(buildLink('disable', ['ollama'], { legacy: true })).toBe('specialist-agent://desligar?ids=ollama')
    expect(readLink(buildLink('remove', ['ollama'], { legacy: true }), index)?.action).toBe('remove')
  })

  // It reads every source file of the repository: on a busy machine that passes the default 5 seconds.
  it('no other source file writes an old link: only packages/core/src/link.ts names the old actions', { timeout: 30000 }, () => {
    const SCANNED = /^(apps|packages)\/[^/]+\/(src|public|scripts)\/|^scripts\/|^\.github\/|^plugins\/|^\.claude-plugin\/|^(?:(?:apps|packages)\/[^/]+\/)?README\.md$|^docs\/APP\.md$/
    const OLD_LINK = /specialist-agent:\/\/(?:instalar|remover|desligar)\b/i
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && SCANNED.test(f) && f !== 'packages/core/src/link.ts' && /\.(tsx?|mjs|js|json|ya?ml|md|ps1|sh|html)$/.test(f) && existsSync(join(ROOT, f)))
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((f) => OLD_LINK.test(readFileSync(join(ROOT, f), 'utf8')))).toEqual([])
  })
})