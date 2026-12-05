// A connector's tools listed before install (connector-tools.md): the format both validations check, the build's
// estimate, the public catalog passing the list through, and the measurement the manager reads after install.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { estimateTokens, fullMcpCost, measurementKey } from 'specialist-context'
import { validateCatalog } from '../src/catalog.ts'
import { MAX_TOOL_DESC, MAX_TOOLS, connectorToolsProblems, toolDesc, toolNamesDiffer } from '../src/connector-tools.ts'
import { connectorMeasurements, listedToolsTokens } from '../src/node/connector-tools.ts'
import { validateCatalog as validateBuild } from '../../../scripts/validate.mjs'
import { buildPublicCatalog } from '../../../scripts/public-catalog.mjs'
import { tempFolder } from './temp-folder.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const source = JSON.parse(readFileSync(join(ROOT, 'data', 'catalogo.json'), 'utf8'))
const NOW = Date.parse('2026-12-05T12:00:00Z')
const tool = (name: string, extra: Record<string, unknown> = {}) => ({ name, desc: `Faz ${name}`, descEn: `Does ${name}`, ...extra })
const listed = (extra: Record<string, unknown> = {}) => ({ tools: [tool('browser_click'), tool('browser_type')], toolsCheckedAt: '2026-12-01', toolsSource: 'author', ...extra })
const problems = (fields: Record<string, unknown>) => connectorToolsProblems({ kind: 'mcp', ...fields }, 'item x', NOW)

describe('the format of a tool list (R1, R2, R3)', () => {
  it('a full list passes, and an item without the fields has nothing to check', () => {
    expect(problems(listed())).toEqual([])
    expect(problems({})).toEqual([])
    expect(problems(listed({ tools: [tool('a.b-c_9', { descEn: undefined })] }))).toEqual([])
  })

  it('refuses a bad name, a repeated name, an unknown key and a description over the limit', () => {
    expect(problems(listed({ tools: [tool('has space')] })).join()).toContain('nome inválido')
    expect(problems(listed({ tools: [tool('x'.repeat(65))] })).join()).toContain('nome inválido')
    expect(problems(listed({ tools: [tool('a'), tool('a')] })).join()).toContain('nome repetido')
    expect(problems(listed({ tools: [tool('a', { schema: {} })] })).join()).toContain('"schema"')
    expect(problems(listed({ tools: [tool('a', { desc: 'x'.repeat(MAX_TOOL_DESC + 1) })] })).join()).toContain('"desc"')
    expect(problems(listed({ tools: [tool('a', { desc: 'x'.repeat(MAX_TOOL_DESC) })] }))).toEqual([])
    expect(problems(listed({ tools: [tool('a', { descEn: '' })] })).join()).toContain('"descEn"')
    expect(problems(listed({ tools: [tool('a', { desc: '  ' })] })).join()).toContain('"desc"')
  })

  it(`refuses an empty list and more than ${MAX_TOOLS} tools`, () => {
    expect(problems(listed({ tools: [] })).join()).toContain('lista')
    const many = Array.from({ length: MAX_TOOLS + 1 }, (_, n) => tool(`t${n}`))
    expect(problems(listed({ tools: many })).join()).toContain(`${MAX_TOOLS + 1} ferramentas`)
    expect(problems(listed({ tools: many.slice(0, MAX_TOOLS) }))).toEqual([])
  })

  it('the date is a real day, not in the future; the source is the author; the extra fields only come with a list', () => {
    expect(problems(listed({ toolsCheckedAt: '2026-12-06' }))).toEqual([])
    expect(problems(listed({ toolsCheckedAt: '2026-12-08' })).join()).toContain('futuro')
    expect(problems(listed({ toolsCheckedAt: '2026-02-30' })).join()).toContain('não é uma data válida')
    expect(problems(listed({ toolsCheckedAt: '01/12/2026' })).join()).toContain('AAAA-MM-DD')
    expect(problems(listed({ toolsCheckedAt: undefined })).join()).toContain('toolsCheckedAt')
    expect(problems(listed({ toolsSource: 'measured' })).join()).toContain('toolsSource')
    expect(problems(listed({ toolsTok: -1 })).join()).toContain('toolsTok')
    expect(problems({ toolsCheckedAt: '2026-12-01' }).join()).toContain('só com "tools"')
    expect(problems({ toolsTok: 3 }).join()).toContain('só com "tools"')
  })

  it('a list only on an MCP connector: a skill, a plugin or an app with one is refused', () => {
    for (const kind of ['skill', 'plugin', 'app']) expect(problems(listed({ kind })).join()).toContain('só num conector MCP')
    expect(problems({ kind: 'plugin' })).toEqual([])
  })

  it('the core validation and the build validation both refuse a bad list; the build also wants the English description', () => {
    const copy = structuredClone(source)
    const n = copy.itens.findIndex((m: { kind: string }) => m.kind === 'mcp')
    const at = `item ${n + 1} (`
    const id = copy.itens[n].id
    Object.assign(copy.itens[n], listed({ tools: [tool('bad name')], toolsCheckedAt: '2999-01-01' }))
    const core = validateCatalog(copy, { checkFuture: true }).filter((e) => e.startsWith(at))
    expect(core.join()).toContain('nome inválido')
    expect(core.join()).toContain('futuro')
    // The bundled catalog is read without the future check, as `atualizadoEm`: a clock behind never refuses it.
    expect(validateCatalog(copy).filter((e) => e.startsWith(at)).join()).not.toContain('futuro')
    const build = validateBuild({ catalogo: copy, estatisticas: null }).filter((e: string) => e.startsWith(`item ${id}`))
    expect(build.join()).toContain('nome inválido')
    expect(build.join()).toContain('futuro')
    Object.assign(copy.itens[n], listed({ tools: [tool('ok', { descEn: undefined })] }))
    expect(validateCatalog(copy).filter((e) => e.startsWith(at))).toEqual([])
    expect(validateBuild({ catalogo: copy, estatisticas: null }).filter((e: string) => e.startsWith(`item ${id}`)).join()).toContain('falta "descEn"')
  })

  it('both validations refuse a list on an item that is not an MCP connector', () => {
    const copy = structuredClone(source)
    const n = copy.itens.findIndex((m: { kind: string }) => m.kind !== 'mcp')
    const id = copy.itens[n].id
    Object.assign(copy.itens[n], listed())
    expect(validateCatalog(copy).filter((e) => e.startsWith(`item ${n + 1} (`)).join()).toContain('só num conector MCP')
    expect(validateBuild({ catalogo: copy, estatisticas: null }).filter((e: string) => e.startsWith(`item ${id}`)).join()).toContain('só num conector MCP')
  })

  it('the English description falls back to the Portuguese one', () => {
    expect(toolDesc({ name: 'a', desc: 'Clica' }, true)).toBe('Clica')
    expect(toolDesc({ name: 'a', desc: 'Clica', descEn: 'Clicks' }, true)).toBe('Clicks')
    expect(toolDesc({ name: 'a', desc: 'Clica', descEn: 'Clicks' }, false)).toBe('Clica')
  })
})

describe('the estimate and the public catalog (R4)', () => {
  it('estimateTokens of each name and English description, with no schema', () => {
    const tools = [tool('browser_click'), { name: 'only_pt', desc: 'Só em português' }]
    expect(listedToolsTokens(tools)).toBe(estimateTokens('browser_click') + estimateTokens('Does browser_click') + estimateTokens('only_pt') + estimateTokens('Só em português'))
  })

  it('the public catalog passes the list through, writes toolsTok and drops one written by hand', () => {
    const catalogo = structuredClone(source)
    const item = catalogo.itens.find((m: { kind: string }) => m.kind === 'mcp')
    Object.assign(item, listed({ toolsTok: 99999 }))
    const other = catalogo.itens.find((m: { kind: string; tools?: unknown }) => m.kind === 'skill' && !m.tools)
    other.toolsTok = 5
    const stats = JSON.parse(readFileSync(join(ROOT, 'data', 'estatisticas.json'), 'utf8'))
    const config = JSON.parse(readFileSync(join(ROOT, 'data', 'config.json'), 'utf8'))
    const pub = buildPublicCatalog({ catalogo, estatisticas: stats, config, seguranca: { conteudo: {} }, revisao: {} })
    const out = pub.itens.find((m: { id: string }) => m.id === item.id)
    expect(out.tools).toEqual(item.tools)
    expect(out.toolsCheckedAt).toBe('2026-12-01')
    expect(out.toolsSource).toBe('author')
    expect(out.toolsTok).toBe(listedToolsTokens(item.tools))
    expect(pub.itens.find((m: { id: string }) => m.id === other.id).toolsTok).toBeUndefined()
    expect(validateCatalog(pub)).toEqual([])
  })
})

describe('the measured tools after install (R7)', () => {
  const config = { command: 'npx', args: ['-y', '@playwright/mcp@0.0.86'] }
  const measuredTools = [
    { name: 'browser_click', description: 'Click an element', inputSchema: { type: 'object', properties: { ref: { type: 'string' } } } },
    { name: 'browser_new', description: 'x'.repeat(400), inputSchema: { type: 'object' } },
  ]

  it('reads the measurement by the library key, with the full cost and the descriptions cut', () => {
    const dir = tempFolder('sa-connector-tools-')
    const file = join(dir, 'mcp-medidas.json')
    writeFileSync(file, JSON.stringify({ [measurementKey(config)]: { ferramentas: measuredTools, em: '2026-12-02T10:00:00.000Z', instrucoes: 'Use the browser tools.' } }))
    const m = connectorMeasurements(file)(config)
    expect(m?.at).toBe('2026-12-02T10:00:00.000Z')
    expect(m?.tokens).toBe(fullMcpCost(measuredTools) + estimateTokens('Use the browser tools.'))
    expect(m?.tools.map((t) => t.name)).toEqual(['browser_click', 'browser_new'])
    expect(m?.tools[1]!.description.length).toBe(MAX_TOOL_DESC)
    expect(m?.tools[1]!.description.endsWith('…')).toBe(true)
    expect(connectorMeasurements(file)({ command: 'npx', args: ['other'] })).toBeNull()
  })

  it('a missing or unreadable file is nothing measured', () => {
    const dir = tempFolder('sa-connector-tools-')
    expect(connectorMeasurements(join(dir, 'none.json'))(config)).toBeNull()
    writeFileSync(join(dir, 'bad.json'), '{ not json')
    expect(connectorMeasurements(join(dir, 'bad.json'))(config)).toBeNull()
  })

  it('the measured list differs when a name is on one side only, never by the order', () => {
    expect(toolNamesDiffer([{ name: 'a' }, { name: 'b' }], [{ name: 'b' }, { name: 'a' }])).toBe(false)
    expect(toolNamesDiffer([{ name: 'a' }], [{ name: 'a' }, { name: 'b' }])).toBe(true)
    expect(toolNamesDiffer([{ name: 'a' }, { name: 'c' }], [{ name: 'a' }, { name: 'b' }])).toBe(true)
    expect(toolNamesDiffer(undefined, [{ name: 'a' }])).toBe(true)
  })
})
