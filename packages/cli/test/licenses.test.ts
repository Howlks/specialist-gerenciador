// The licenses the package build ships: the third-party packages that esbuild and Vite bundle, and the font licenses.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { bundledPackages, fontLicenses, licenseFileOf, packageOf, thirdPartyText } from '../scripts/licenses.mjs'
import { tempFolder } from './temp-folder.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const put = (file: string, text = 'x') => (mkdirSync(dirname(file), { recursive: true }), writeFileSync(file, text))

describe('third-party packages bundled in the package', () => {
  it('finds the package of each bundled module: plain, scoped, nested, from Vite and relative to the build folder', () => {
    expect(packageOf('/r/node_modules/react/index.js')).toEqual({ name: 'react', dir: '/r/node_modules/react' })
    expect(packageOf('C:\\r\\node_modules\\@scope\\pkg\\lib\\a.js')).toEqual({ name: '@scope/pkg', dir: 'C:/r/node_modules/@scope/pkg' })
    expect(packageOf('/r/node_modules/a/node_modules/b/x.js')?.name).toBe('b')
    expect(packageOf('\0/r/node_modules/scheduler/index.js?commonjs-proxy')?.name).toBe('scheduler')
    expect(packageOf('../../node_modules/react-dom/client.js', resolve('/repo/packages/cli'))).toEqual({ name: 'react-dom', dir: resolve('/repo/node_modules/react-dom').replace(/\\/g, '/') })
    // The repository's own packages and plain source files are not third-party.
    expect(packageOf('/r/node_modules/@specialist-agent/core/src/x.ts')).toBeNull()
    expect(packageOf('/r/packages/core/src/x.ts')).toBeNull()
    expect([...bundledPackages(['/r/node_modules/b/1.js', '/r/node_modules/a/1.js', '/r/node_modules/b/2.js']).keys()]).toEqual(['a', 'b'])
  })

  it('writes each package with its version and license, and stops the build when one has no license file', () => {
    const nm = join(tempFolder('sa-licencas-'), 'node_modules')
    put(join(nm, 'com-licenca', 'package.json'), JSON.stringify({ version: '1.2.3' }))
    put(join(nm, 'com-licenca', 'License.md'), 'MIT License\n\nCopyright (c) Alguém')
    put(join(nm, 'sem-licenca', 'package.json'), JSON.stringify({ version: '0.1.0' }))
    put(join(nm, 'sem-licenca', 'README.md'), 'nothing here')
    expect(licenseFileOf(join(nm, 'com-licenca'))).toBe(join(nm, 'com-licenca', 'License.md'))
    const text = thirdPartyText(bundledPackages([join(nm, 'com-licenca', 'index.js')]))
    expect(text).toContain('dist/interface')
    expect(text).toContain('.mjs')
    expect(text).toContain('com-licenca 1.2.3\n\nMIT License')
    expect(() => thirdPartyText(bundledPackages([join(nm, 'com-licenca', 'a.js'), join(nm, 'sem-licenca', 'a.js')]))).toThrow(/sem-licenca/)
  })

  it('a package published without its license file takes the one of its sibling, only with the same license', () => {
    const nm = join(tempFolder('sa-licencas-'), 'node_modules')
    const verify = join(nm, '@sigstore', 'verify')
    put(join(verify, 'package.json'), JSON.stringify({ version: '4.1.5', license: 'Apache-2.0' }))
    const text = () => thirdPartyText(bundledPackages([join(verify, 'dist', 'index.js')]))
    expect(text).toThrow(/@sigstore\/verify/)
    put(join(nm, '@sigstore', 'core', 'package.json'), JSON.stringify({ version: '4.0.2', license: 'MIT' }))
    put(join(nm, '@sigstore', 'core', 'LICENSE'), 'Apache License')
    expect(text).toThrow(/@sigstore\/verify/)
    put(join(nm, '@sigstore', 'core', 'package.json'), JSON.stringify({ version: '4.0.2', license: 'Apache-2.0' }))
    expect(text()).toContain('@sigstore/verify 4.1.5\n\nApache License')
  })
})

describe('font licenses', () => {
  it('each font family needs its own OFL file', () => {
    const fonts = tempFolder('sa-fontes-')
    for (const n of ['figtree-latin-400-normal.woff2', 'figtree-latin-ext-400-normal.woff2', 'jetbrains-mono-latin-400-normal.woff2', 'unbounded-latin-500-normal.woff2', 'OFL-Figtree.txt', 'OFL-JetBrainsMono.txt', 'OFL-Unbounded.txt']) put(join(fonts, n))
    expect(fontLicenses(fonts).sort()).toEqual(['OFL-Figtree.txt', 'OFL-JetBrainsMono.txt', 'OFL-Unbounded.txt'])
    // One family loses its license while the others keep theirs: the build stops and names the family.
    const missing = tempFolder('sa-fontes-')
    for (const n of ['figtree-latin-400-normal.woff2', 'unbounded-latin-500-normal.woff2', 'OFL-Figtree.txt']) put(join(missing, n))
    expect(() => fontLicenses(missing)).toThrow(/unbounded/)
  })

  it('the brand fonts of the repository all have their license', () => {
    expect(fontLicenses(join(ROOT, 'packages', 'brand', 'fonts')).length).toBeGreaterThan(0)
  })
})
