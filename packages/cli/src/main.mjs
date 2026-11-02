#!/usr/bin/env node
// Entrada do terminal do Specialist Agent.
const major = Number(process.versions.node.split('.')[0])
if (major < 18) {
  console.error('O specialist-agent precisa do Node.js 18 ou mais novo. Baixe em https://nodejs.org')
  process.exit(1)
}

const { run } = await import('./commands.mjs')

try {
  process.exitCode = (await run(process.argv.slice(2))) ?? 0
} catch (err) {
  console.error(`  Algo deu errado: ${err && err.message ? err.message : err}`)
  process.exitCode = 1
}
