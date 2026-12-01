// Advanced use in the terminal: the --sim gate runs here, with executePlan replaced by a fake.
// No real install command runs in this test, not even if the gate breaks.
import { afterEach, describe, expect, it, vi } from 'vitest'

const execute = vi.hoisted(() => vi.fn(() => ({ ok: [], manual: [], skipped: [], failed: [] })))
vi.mock('../src/install/execute.ts', () => ({ executePlan: execute }))

const { cmdInstall } = await import('../src/commands/install.ts')

const output = () => {
  const lines: string[] = []
  const store = (...a: unknown[]) => void lines.push(a.map(String).join(' '))
  vi.spyOn(console, 'log').mockImplementation(store)
  vi.spyOn(console, 'error').mockImplementation(store)
  return () => lines.join('\n')
}

afterEach(() => {
  vi.restoreAllMocks()
  execute.mockClear()
})

describe('advanced use: --sim is not enough', () => {
  it('a flagged item with --sim and without --avancado: refuses and runs nothing', async () => {
    const text = output()
    expect(await cmdInstall(['universal-modder'], { sim: true })).toBe(1)
    expect(execute).not.toHaveBeenCalled()
    expect(text()).toMatch(/Uso avançado: leia antes de instalar[\s\S]*--sim --avancado/)
  })
  it('an item only in advanced-use packs (Ghidra) also asks for confirmation, with the pack warning', async () => {
    const text = output()
    expect(await cmdInstall(['ghidra'], { sim: true })).toBe(1)
    expect(execute).not.toHaveBeenCalled()
    expect(text()).toMatch(/Pack Programas do PC por dentro/)
  })
  it('with --sim --avancado, it goes on to the installation (here, the fake executePlan)', async () => {
    output()
    expect(await cmdInstall(['universal-modder'], { sim: true, avancado: true })).toBe(0)
    expect(execute).toHaveBeenCalledTimes(1)
  })
  it('a regular item with --sim installs without asking for --avancado', async () => {
    output()
    expect(await cmdInstall(['emil'], { sim: true })).toBe(0)
    expect(execute).toHaveBeenCalledTimes(1)
  })
})
