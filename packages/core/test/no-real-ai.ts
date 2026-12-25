// The `globalSetup` of core, cli and manager: the stand-ins of the AI programs come first in the PATH the tests inherit.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { installPrograms } from './ai-stand-ins.ts'

export default function setup(): () => void {
  const root = mkdtempSync(join(tmpdir(), 'sa-programs-'))
  Object.assign(process.env, installPrograms(root, process.env))
  return () => rmSync(root, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 })
}
