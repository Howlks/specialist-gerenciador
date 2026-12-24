// The bill of materials of the package, CycloneDX 1.6 in JSON (docs/specs/core/packaging.md): what went into the bundles,
// from the same list as TERCEIROS.txt, plus the brand fonts. No date and no random number: the same build gives the same file.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** `pkg:npm/%40scope/name@1.2.3` */
const purl = (name, version) => `pkg:npm/${name.startsWith('@') ? '%40' + name.slice(1) : name}@${version}`

/** A single SPDX id goes as `license.id`; a combination ("MIT AND CC-BY-4.0"), as an `expression`. */
const licenses = (spdx) => (typeof spdx !== 'string' || !spdx ? [] : [/^[\w.+-]+$/.test(spdx) ? { license: { id: spdx } } : { expression: spdx }])

/**
 * `own` is the package.json of specialist-agent, `packages` the map of bundledPackages (name to folder) and `fonts` the
 * OFL-<Family>.txt names. A bundled package without a version or a license in its package.json stops the build.
 */
export function sbom(own, packages, fonts) {
  const component = (name, dir) => {
    const p = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
    if (!p.version || typeof p.license !== 'string') throw new Error(`the bundled package ${name} has no version or license in its package.json (${dir})`)
    const ref = purl(name, p.version)
    return { type: 'library', 'bom-ref': ref, name, version: p.version, purl: ref, licenses: licenses(p.license) }
  }
  const root = purl(own.name, own.version)
  const libraries = [...packages].map(([name, dir]) => component(name, dir))
  const files = fonts.map((file) => ({ type: 'file', 'bom-ref': `font:${file.slice(4, -4)}`, name: file.slice(4, -4), licenses: licenses('OFL-1.1') }))
  const components = [...libraries, ...files]
  return {
    $schema: 'http://cyclonedx.org/schema/bom-1.6.schema.json',
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: { component: { type: 'application', 'bom-ref': root, name: own.name, version: own.version, purl: root, licenses: licenses(own.license) } },
    components,
    dependencies: [{ ref: root, dependsOn: components.map((c) => c['bom-ref']) }],
  }
}
