import { describe, expect, it } from 'vitest'
import { quoteArg } from '../src/ui.ts'

describe('quoteArg: a command shown to copy', () => {
  it('leaves a plain argument alone and quotes one with spaces', () => {
    expect(quoteArg('--yes')).toBe('--yes')
    expect(quoteArg('C:\\My Files\\x')).toBe('"C:\\My Files\\x"')
  })

  it('keeps a quote inside, and a backslash at the end, from closing the text early', () => {
    expect(quoteArg('say "hi"')).toBe('"say \\"hi\\""')
    expect(quoteArg('C:\\My Files\\')).toBe('"C:\\My Files\\\\"')
    expect(quoteArg('a b\\"c')).toBe('"a b\\\\\\"c"')
  })
})
