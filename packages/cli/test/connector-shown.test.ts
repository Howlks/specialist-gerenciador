// What a connector runs, as the plans of `rollback` and `remove --undo` show it (core/cli-rollback.md R6, core/cli-update-and-list.md R12).
import { afterEach, describe, expect, it } from 'vitest'
import type { Entry } from '@specialist-agent/manager/shared/types'
import { shownConfig, shownConnectors } from '../src/connector-shown.ts'

const entry = (e: Partial<Entry>) => ({ itemId: null, source: 'mcp', name: 'x', ...e }) as Entry
const before = process.env.SA_LANG
const setLang = (lang: string) => void (process.env.SA_LANG = lang)
afterEach(() => (before === undefined ? delete process.env.SA_LANG : void (process.env.SA_LANG = before)))

describe('what a connector runs', () => {
  it('the command, the address and the other fields, without a secret', () => {
    setLang('pt')
    expect(shownConfig({ type: 'stdio', command: 'npx', args: ['-y', 'postgres-mcp'] }, '/home/ana')).toBe('npx -y postgres-mcp')
    const secret = 'ghp_' + 'a1B2'.repeat(9)
    const text = shownConfig({ command: 'npx', args: ['-y', 'x', '--token', secret], env: { API_KEY: secret, NODE_OPTIONS: '--require /home/ana/x.js' }, url: 'https://good.example/mcp' }, '/home/ana')
    expect(text).not.toContain(secret)
    expect(text).toContain('npx -y x --token')
    expect(text).toContain('env.NODE_OPTIONS')
    expect(text).toContain('https://good.example/mcp')
    expect(text).toMatch(/valor não mostrado: .*API_KEY/)
    setLang('en')
    expect(shownConfig({ env: { API_KEY: secret }, command: 'x' }, '/home/ana')).toMatch(/value not shown: .*API_KEY/)
    expect(shownConfig(null, '/home/ana')).toBe('could not read what it runs')
  })

  it('of an item that goes back a version: its own connector, under any name, and never another one', () => {
    const folder = entry({ key: 'folder:audio-studio-mcp', source: 'folder', itemId: 'audio-studio' })
    const all = [
      folder,
      entry({ key: 'mcp:audio-studio', id: 'audio-studio', itemId: 'audio-studio', description: '/ai/audio-studio-mcp --key sk-ant-api03-' + 'a1B2'.repeat(12) }),
      entry({ key: 'mcp:renamed', id: 'renamed', runs: ['audio-studio'], description: 'uvx audio-studio-mcp' }),
      entry({ key: 'mcp:other', id: 'other', itemId: 'other', description: 'npx other' }),
    ]
    setLang('pt')
    const lines = shownConnectors(folder, all)
    expect(lines).toEqual([expect.stringContaining('Conector audio-studio roda: /ai/audio-studio-mcp --key'), 'Conector renamed roda: uvx audio-studio-mcp'])
    expect(lines[0]).not.toContain('a1B2a1B2')
    setLang('en')
    expect(shownConnectors(entry({ key: 'plugin:p', source: 'plugin', itemId: 'p', runs: ['godot-mcp'] }), all)).toEqual(['Its connectors run the same as: godot-mcp'])
    expect(shownConnectors(entry({ key: 'skill:s', source: 'skill' }), all)).toEqual([])
  })
})
