// The "Origem dos pacotes" block (operations/package-provenance.md).
import { describe, expect, it } from 'vitest'
import { packagesText, readPackages } from '../src/package-provenance.ts'

const declared = (builtFrom?: string) => ({ package: 'npm:@a/b@1.0.0', provenance: 'declared', ...(builtFrom ? { builtFrom } : {}) })

describe('security.packages', () => {
  it('says the repository, whether it is the item own one, and what could not be read', () => {
    const line = (p: object, lang: 'pt' | 'en' = 'pt') => packagesText([p], 'Owner/Repo', lang)!.lines[0]!.text
    expect(line(declared('owner/repo'))).toBe('Construído a partir de owner/repo, o repositório deste projeto.')
    expect(line(declared('other/repo'))).toContain('um repositório diferente do deste projeto')
    expect(line(declared('other/repo'), 'en')).toBe("Built from other/repo, a different repository from this project's.")
    expect(line(declared())).toContain('não deu para ler')
    expect(line({ package: 'npm:x@1.0.0', provenance: 'absent' }, 'en')).toBe('npm does not say where it was built from.')
  })

  it('always says the signature was not checked, and never seguro or safe', () => {
    for (const lang of ['pt', 'en'] as const) {
      const t = JSON.stringify(packagesText([declared('a/b'), declared(), { package: 'npm:x@1', provenance: 'absent' }], 'a/b', lang))
      expect(t).toMatch(/não foi conferida|was not checked/)
      expect(t).not.toMatch(/\bsegur[oa]s?\b|\bsafe\b|\bsecure\b/i)
    }
  })

  it('drops an entry in another form, and gives null with none left', () => {
    expect(readPackages([null, 1, { package: 'x', provenance: 'declared' }, { package: 'npm:x@1', provenance: 'yes' }])).toEqual([])
    expect(readPackages([declared('<img src=x>')])[0]!.builtFrom).toBeNull()
    expect(packagesText(undefined, 'a/b', 'pt')).toBeNull()
  })
})
