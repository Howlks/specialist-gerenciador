// The bill of materials of the package (core/packaging.md): only what went into the bundles, the same list as TERCEIROS.txt.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bundledPackages, thirdPartyText } from '../scripts/licenses.mjs'
import { sbom } from '../scripts/sbom.mjs'
import { tempFolder } from './temp-folder.ts'

const OWN = { name: 'specialist-agent', version: '9.9.9', license: 'MIT AND CC-BY-4.0 AND OFL-1.1' }

function installed(packages: Record<string, object>): string {
  const root = tempFolder('sa-sbom-')
  for (const [name, json] of Object.entries(packages)) {
    const dir = join(root, 'node_modules', ...name.split('/'))
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify(json))
    writeFileSync(join(dir, 'LICENSE'), 'text')
  }
  return root
}

describe('sbom', () => {
  it('has each bundled package and font, not the build tools, and matches TERCEIROS.txt', () => {
    const root = installed({ 'lib-a': { version: '1.2.3', license: 'MIT' }, '@scope/lib-b': { version: '2.0.0', license: '(MIT OR Apache-2.0)' }, esbuild: { version: '0.1.0', license: 'MIT' } })
    const packages = bundledPackages([join(root, 'node_modules/lib-a/index.js'), join(root, 'node_modules/@scope/lib-b/x.js'), join(root, 'src/main.ts')])
    const bom = sbom(OWN, packages, ['OFL-Manrope.txt'])
    expect(bom).toMatchObject({ bomFormat: 'CycloneDX', specVersion: '1.6', metadata: { component: { purl: 'pkg:npm/specialist-agent@9.9.9', licenses: [{ expression: OWN.license }] } } })
    expect(bom.components).toEqual([
      { type: 'library', 'bom-ref': 'pkg:npm/%40scope/lib-b@2.0.0', name: '@scope/lib-b', version: '2.0.0', purl: 'pkg:npm/%40scope/lib-b@2.0.0', licenses: [{ expression: '(MIT OR Apache-2.0)' }] },
      { type: 'library', 'bom-ref': 'pkg:npm/lib-a@1.2.3', name: 'lib-a', version: '1.2.3', purl: 'pkg:npm/lib-a@1.2.3', licenses: [{ license: { id: 'MIT' } }] },
      { type: 'file', 'bom-ref': 'font:Manrope', name: 'Manrope', licenses: [{ license: { id: 'OFL-1.1' } }] },
    ])
    expect(bom.dependencies[0]!.dependsOn).toHaveLength(3)
    const text = thirdPartyText(packages)
    for (const c of bom.components.filter((x) => x.type === 'library')) expect(text).toContain(`${c.name} ${c.version}`)
    expect(JSON.stringify(sbom(OWN, packages, ['OFL-Manrope.txt']))).toBe(JSON.stringify(bom))
  })

  it('a bundled package without a license stops the build', () => {
    const root = installed({ x: { version: '1.0.0' } })
    expect(() => sbom(OWN, bundledPackages([join(root, 'node_modules/x/i.js')]), [])).toThrow(/bundled package x has no version or license/)
  })
})
