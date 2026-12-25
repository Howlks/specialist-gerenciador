// What the terminal shows of names and messages other people wrote (core/cli-commands.md).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fail, forTerminal, say } from '../src/ui.ts'

const ESC = String.fromCharCode(27)
const at = (...codes: number[]) => String.fromCodePoint(...codes)

describe('text for the terminal', () => {
  afterEach(() => vi.restoreAllMocks())

  it('keeps the colors of this program, the tab and the line breaks', () => {
    const line = `${ESC}[1mbold${ESC}[0m\tand ${ESC}[36mcyan${ESC}[0m\nnext: ação, 日本語`
    expect(forTerminal(line)).toBe(line)
    expect(forTerminal('one\r\ntwo')).toBe('one\ntwo')
  })

  it('shows as its code anything that erases a line, moves the cursor, writes the clipboard or is invisible', () => {
    expect(forTerminal(`a${ESC}[2K\rb`)).toBe('a<U+001B>[2K<U+000D>b')
    expect(forTerminal(`${ESC}]52;c;eA==${at(7)}`)).toBe('<U+001B>]52;c;eA==<U+0007>')
    expect(forTerminal(`${at(0x9b)}2J`)).toBe('<U+009B>2J')
    expect(forTerminal(`x${at(0x202e)}y${at(0x200b)}z${at(0xe0041)}`)).toBe('x<U+202E>y<U+200B>z<U+E0041>')
  })

  it('say and fail pass every line through it', () => {
    const out = vi.spyOn(console, 'log').mockImplementation(() => {})
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    say(`name ${ESC}[2A`)
    fail(`name ${ESC}[2A`)
    expect(out.mock.calls[0]![0]).toBe('name <U+001B>[2A')
    expect(err.mock.calls[0]![0]).toContain('name <U+001B>[2A')
  })
})
