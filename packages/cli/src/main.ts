#!/usr/bin/env node
// Specialist Agent terminal entry point.
import { say as tx } from './lang.ts'

const major = Number(process.versions.node.split('.')[0])
if (major < 20) {
  console.error(tx('O specialist-agent precisa do Node.js 20 ou mais novo. Baixe em https://nodejs.org', 'specialist-agent needs Node.js 20 or newer. Get it at https://nodejs.org'))
  process.exit(1)
}

const { onlyProgramsFromPath } = await import('./program-search.ts')
onlyProgramsFromPath()

const { run } = await import('./run.ts')

try {
  process.exitCode = (await run(process.argv.slice(2))) ?? 0
} catch (err) {
  console.error(tx(`  Algo deu errado: ${err instanceof Error ? err.message : String(err)}`, `  Something went wrong: ${err instanceof Error ? err.message : String(err)}`))
  process.exitCode = 1
}
