// Licenses of what the package bundles: the third-party npm packages that esbuild and Vite put inside the files
// (their license comments are stripped, so the texts go in dist/licencas/TERCEIROS.txt) and the brand fonts (SIL OFL 1.1).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

/** File names accepted as a package license, compared without case. */
export const LICENSE_NAMES = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENCE.md', 'LICENCE.txt', 'LICENSE-MIT', 'LICENSE-MIT.txt']

/** Packages of this repository (workspaces): their license is the package's own. */
const OWN = /^(@specialist-agent\/|specialist-agent$)/

/**
 * The npm package of a bundled module: `{ name, dir }` from a path with `node_modules/<name>` or
 * `node_modules/@scope/<name>` (the innermost one), or null. Accepts the ids Vite gives (`\0` prefix, `?query`).
 */
export function packageOf(modulePath, base = process.cwd()) {
  const clean = String(modulePath).replace(/^\0+/, '').replace(/[?#].*$/, '')
  const slashed = clean.replace(/\\/g, '/')
  // A Windows path (C:/...) counts as absolute on any system, so the same module list reads the same everywhere.
  const p = isAbsolute(clean) || /^[A-Za-z]:\//.test(slashed) ? slashed : resolve(base, clean).replace(/\\/g, '/')
  const at = p.lastIndexOf('/node_modules/')
  if (at < 0) return null
  const parts = p.slice(at + '/node_modules/'.length).split('/')
  const name = parts[0]?.startsWith('@') ? (parts[1] ? `${parts[0]}/${parts[1]}` : '') : parts[0] || ''
  if (!name || OWN.test(name)) return null
  return { name, dir: p.slice(0, at) + '/node_modules/' + name }
}

/** The third-party packages among the bundled modules, by name (the first folder seen for each one). */
export function bundledPackages(modulePaths, base = process.cwd()) {
  const found = new Map()
  for (const m of modulePaths) {
    const pkg = packageOf(m, base)
    if (pkg && !found.has(pkg.name)) found.set(pkg.name, pkg.dir)
  }
  return new Map([...found].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/**
 * Packages published without their license file, and the sibling of the same repository whose file is the same text. The
 * sibling must be installed and declare the same license, or the build stops.
 */
const LICENSE_FROM = { '@sigstore/verify': '@sigstore/core' }

/** The license file of a bundled package: its own, or the sibling's of LICENSE_FROM. */
function licenseOf(name, dir) {
  const own = licenseFileOf(dir)
  if (own || !Object.hasOwn(LICENSE_FROM, name)) return own
  const sibling = join(dir.slice(0, dir.length - name.length), LICENSE_FROM[name])
  const spdx = (d) => (existsSync(join(d, 'package.json')) ? JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).license : undefined)
  return spdx(dir) && spdx(dir) === spdx(sibling) ? licenseFileOf(sibling) : null
}

/** The license file of a package folder, or null. */
export function licenseFileOf(dir) {
  const names = existsSync(dir) ? readdirSync(dir) : []
  for (const wanted of LICENSE_NAMES) {
    const hit = names.find((n) => n.toLowerCase() === wanted.toLowerCase())
    if (hit) return join(dir, hit)
  }
  return null
}

/** The text of TERCEIROS.txt. Throws, naming the package, when a bundled package has no license file. */
export function thirdPartyText(packages) {
  const blocks = [...packages].map(([name, dir]) => {
    const file = licenseOf(name, dir)
    if (!file) throw new Error(`falta o arquivo de licença do pacote ${name} (${dir}) / the bundled package ${name} has no license file`)
    const version = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version
    return `${name} ${version}\n\n${readFileSync(file, 'utf8').trim()}\n`
  })
  return (
    'Bibliotecas de terceiros empacotadas em dist/interface e nos arquivos .mjs de dist.\n' +
    'Third-party libraries bundled in dist/interface and in the .mjs files of dist.\n\n' +
    blocks.join('\n---\n\n')
  )
}

/** `jetbrains-mono-latin-400-normal.woff2` -> `jetbrainsmono`; `OFL-JetBrainsMono.txt` -> `jetbrainsmono`. */
const family = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/**
 * The OFL files to ship from the fonts folder. Each font family (the name of a .woff2 before `-latin`) needs its own
 * `OFL-<Family>.txt`; a missing one stops the build.
 */
export function fontLicenses(fontsDir) {
  const names = readdirSync(fontsDir)
  const ofl = names.filter((n) => /^OFL-.+\.txt$/.test(n))
  const licensed = new Set(ofl.map((n) => family(n.slice(4, -4))))
  const families = new Set(names.filter((n) => n.endsWith('.woff2')).map((n) => n.split('-latin')[0]))
  if (!families.size && !ofl.length) throw new Error(`faltam as fontes e os arquivos OFL-*.txt em ${fontsDir}`)
  for (const f of families) {
    if (!licensed.has(family(f))) throw new Error(`falta a licença OFL da fonte ${f} (OFL-<Família>.txt em ${fontsDir}) / the font ${f} has no OFL license`)
  }
  return ofl
}
