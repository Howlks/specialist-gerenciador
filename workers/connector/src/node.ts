// The hosted connector on this computer (docs/specs/core/hosted-connector.md R8): `npm run connector:local`, after
// `npm run connector:build`. Port SA_CONNECTOR_PORT or 8787.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { localOrigin, serve } from '../../shared/serve.ts'
import { createConnector, skillAsset } from './worker.ts'

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const read = (file: string) => JSON.parse(readFileSync(join(dist, file), 'utf8'))
const port = Number(process.env.SA_CONNECTOR_PORT) || 8787
await serve(createConnector({ ...read('data.json'), readSkill: async (id) => read(join('assets', skillAsset(id))), origin: localOrigin }), port)
console.log(`Connector at http://127.0.0.1:${port}/mcp`)
