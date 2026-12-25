#!/usr/bin/env node
// Builds the specialist-agent package (npm and GitHub Release): the terminal and the local agent in a single file,
// the agent threads, the manager window (apps/manager), the icons and the catalog.
//
//   dist/specialist-agent.mjs   terminal, MCP connector and the agent
//   dist/hw-worker.mjs          thread that reads the GPU
//   dist/usage-worker.mjs       thread that counts skill usage
//   dist/tools-worker.mjs       thread that compares the projects
//   dist/interface/             the window (React), served by the agent on 127.0.0.1
//   dist/icons/                 shortcut icons
//   dist/catalog.json           the bundled catalog
//   dist/tips.json              the bundled community tips (the agent downloads newer ones later)
//   dist/sbom.cdx.json          the bill of materials (CycloneDX): each third-party package and font inside the files above
//   dist/licencas/              the bundled licenses: OFL for the fonts, the third-party packages bundled in the window and
//                               in the .mjs files (TERCEIROS.txt), CC BY for the catalog and the brand note
import { build } from 'esbuild'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build as viteBuild } from 'vite'
import { buildAppFeed } from '../../../scripts/feed-app.mjs'
import { proOwner } from '../src/pro/owner.ts'
import { bundledPackages, fontLicenses, thirdPartyText } from './licenses.mjs'
import { sbom } from './sbom.mjs'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(PKG, '..', '..')
const MANAGER = join(ROOT, 'apps', 'manager')
const DIST = join(PKG, 'dist')
const config = JSON.parse(readFileSync(join(ROOT, 'data', 'config.json'), 'utf8'))

rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })

// The manager window. Its output lists the modules it bundled (for the third-party licenses).
const windowBuild = await viteBuild({ configFile: join(MANAGER, 'vite.config.ts'), logLevel: 'warn', build: { outDir: join(DIST, 'interface'), emptyOutDir: true } })

// The terminal and the agent. Sign in with Google: the client ID comes from the config; the secret, only from the build environment variable.
const nodeBuild = await build({
  metafile: true,
  entryPoints: {
    'specialist-agent': join(PKG, 'src', 'main.ts'),
    'hw-worker': join(MANAGER, 'src', 'agent', 'workers', 'hw-worker.ts'),
    'usage-worker': join(MANAGER, 'src', 'agent', 'workers', 'usage-worker.ts'),
    'tools-worker': join(MANAGER, 'src', 'agent', 'workers', 'tools-worker.ts'),
  },
  outdir: DIST,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  legalComments: 'none',
  // The Sigstore library (apps/manager/src/agent/signing.ts) is CommonJS and calls require() for Node's own modules.
  banner: { js: "import { createRequire as saNodeRequire } from 'node:module'; const require = saNodeRequire(import.meta.url);" },
  logLevel: 'warning',
  define: {
    __SA_GOOGLE_CLIENT_ID__: JSON.stringify(String(config.account?.googleClientIdDesktop || '')),
    __SA_GOOGLE_SECRET__: JSON.stringify(String(process.env.SA_GOOGLE_DESKTOP_SECRET || '')),
    // Pro only opens with pro.enabled = true; its repository lives in the sponsored account (funding.githubSponsors).
    // Filling in Sponsors only to receive donations does not turn Pro on.
    __SA_SPONSORS__: JSON.stringify(proOwner(config)),
    // Affiliates, support and courses for the first use without internet (the agent downloads the new feed later).
    __SA_FEED__: JSON.stringify(buildAppFeed({ config, programs: JSON.parse(readFileSync(join(ROOT, 'data', 'affiliates.json'), 'utf8')) })),
  },
})

mkdirSync(join(DIST, 'icons'), { recursive: true })
for (const n of ['icon.png', 'icon.ico']) copyFileSync(join(MANAGER, 'build', n), join(DIST, 'icons', n))
copyFileSync(join(ROOT, 'catalog', 'catalog.json'), join(DIST, 'catalog.json'))
// catalog/tips.json comes from the data build (scripts/data.mjs). A package built without it, as the install test does,
// ships tips turned off: the agent reads that as no tips and downloads the site's copy later.
const TIPS = join(ROOT, 'catalog', 'tips.json')
if (existsSync(TIPS)) copyFileSync(TIPS, join(DIST, 'tips.json'))
else writeFileSync(join(DIST, 'tips.json'), JSON.stringify({ version: 1, generatedAt: '', enabled: false, repository: '', tips: [] }) + '\n')
copyFileSync(join(ROOT, 'LICENSE'), join(PKG, 'LICENSE'))
// The window carries the brand fonts (SIL OFL 1.1), which require the license text alongside: each family needs its own
// OFL file, or the build stops. The catalog is CC BY 4.0.
const LICENSES = join(DIST, 'licencas')
const FONTS = join(ROOT, 'packages', 'brand', 'fonts')
mkdirSync(LICENSES, { recursive: true })
const fonts = fontLicenses(FONTS)
for (const n of fonts) copyFileSync(join(FONTS, n), join(LICENSES, n))
for (const n of ['LICENSE-CONTENT.md', 'BRAND.md']) copyFileSync(join(ROOT, n), join(LICENSES, n))
// Both builds strip the license comments: every third-party package they bundled goes in TERCEIROS.txt, with its version
// and license text, taken from the modules each build reports. A bundled package without a license file stops the build.
const windowModules = [windowBuild]
  .flat()
  .flatMap((out) => ('output' in out ? out.output : []))
  .flatMap((item) => (item.type === 'chunk' ? item.moduleIds || Object.keys(item.modules) : []))
const nodeModules = Object.keys(nodeBuild.metafile.inputs)
const packages = bundledPackages([...windowModules, ...nodeModules])
writeFileSync(join(LICENSES, 'TERCEIROS.txt'), thirdPartyText(packages))
// The same list as a machine-readable bill of materials.
const own = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'))
writeFileSync(join(DIST, 'sbom.cdx.json'), JSON.stringify(sbom(own, packages, fonts), null, 1) + '\n')
console.log('Pacote pronto em packages/cli/dist.')
