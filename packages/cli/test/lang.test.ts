import { describe, expect, it } from 'vitest'
import { langOf } from '../src/lang'

describe('the language of the terminal', () => {
  it('follows SA_LANG, then the locale variables, then the system', () => {
    expect(langOf({ SA_LANG: 'en', LANG: 'pt_BR.UTF-8' })).toBe('en')
    expect(langOf({ LC_ALL: 'pt_BR.UTF-8', LANG: 'en_US.UTF-8' })).toBe('pt')
    expect(langOf({ LANG: 'de_DE.UTF-8' })).toBe('en')
    expect(langOf({}, () => 'pt-BR')).toBe('pt')
    expect(langOf({}, () => 'en-US')).toBe('en')
  })
})
