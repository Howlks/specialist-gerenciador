// What the terminal and the connector say has to be what the program takes: the example of `specialist.json`, the names
// of the profiles, the library folder, and a plan that opens nothing on a dry run.
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { prereqSteps } from '@specialist-agent/core/prereqs'
import { DEFAULT_PROFILE_IDS, LIBRARY_FOLDER, checkProjectManifest, type Catalog as ContextCatalog } from 'specialist-context'
import { loadCliCatalog } from '../src/context.ts'
import { printHelp } from '../src/help.ts'
import { MANIFEST_EXAMPLE } from '../src/manifest-example.ts'
import { TOOLS } from '../src/mcp/tools.ts'

const { catalog } = loadCliCatalog()
afterEach(() => vi.restoreAllMocks())

function helpOf(topic: 'project' | 'library' | 'mcp' | null) {
  const lines: string[] = []
  vi.spyOn(console, 'log').mockImplementation((line = '') => void lines.push(String(line)))
  printHelp(topic, { version: '1', catalog })
  return lines.join('\n')
}

describe('the documented formats are the ones the program reads', () => {
  it('the specialist.json of the help passes the check of `project --check`', () => {
    const r = checkProjectManifest(MANIFEST_EXAMPLE, catalog as unknown as ContextCatalog)
    expect(r.problems).toEqual([])
    expect(r.manifest?.items.map((i) => i.id)).toEqual(['emil', 'context7'])
    expect(helpOf('project')).toContain(MANIFEST_EXAMPLE)
  })

  it('the profiles named by the connector and by the help exist', () => {
    const tool = TOOLS.find((t) => t.name === 'activate_profile')!
    for (const id of DEFAULT_PROFILE_IDS) expect(tool.description).toContain(id)
    for (const text of [tool.description, tool.short]) expect(text).not.toMatch(/\b(dados|jogos|reversa)\b/)
    expect(helpOf(null)).not.toMatch(/\bprofile\b.*\b(dados|jogos|reversa)\b/)
  })

  it('the help of library names the folder the library really uses', () => {
    expect(helpOf('library')).toContain(`~/.specialist-agent/${LIBRARY_FOLDER}`)
  })

  it('the docs give the connector command of Windows and claim no limit of an old npm version', () => {
    for (const file of ['README.md', 'README.pt-BR.md', '../../docs/APP.md']) {
      const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
      expect(text, file).toContain('claude mcp add --scope user specialist-agent -- cmd /c npx -y specialist-agent mcp')
      expect(text, file).not.toMatch(/3\.2\.0[^\n]*(current npm release|versão atual no npm)/)
    }
    expect(helpOf('mcp')).toContain('-- cmd /c npx -y specialist-agent mcp')
  })

  it('a missing eSpeak NG or Docker: the plan does not claim it already opened the page, since a dry run opens nothing', () => {
    const texts = (['win', 'linux'] as const).flatMap((os) => prereqSteps(['espeak', 'docker'], os, { has: () => false })).flatMap((s) => (s.type === 'msg' ? [s.text] : []))
    expect(texts.some((t) => t.includes('eSpeak NG'))).toBe(true)
    for (const t of texts) expect(t).not.toMatch(/\babri\b/i)
  })
})
