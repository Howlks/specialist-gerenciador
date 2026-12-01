// Runs in a separate thread: detecting the GPU can take a few seconds and must not freeze the window.
import { homedir } from 'node:os'
import { parentPort, workerData } from 'node:worker_threads'
import { detectHardware, discoLivreGB } from '@specialist-agent/core/node/hardware'
import { hasPrereq } from '@specialist-agent/core/node/prereqs'
import { PRE_ORDER } from '@specialist-agent/core/prereqs'
import type { Hardware, OS, PC } from '../../shared/types.ts'

const { os, path, pathKey, base } = (workerData || {}) as { os: OS; path?: string; pathKey?: string; base?: string }
if (path && pathKey) process.env[pathKey] = path

let pc: PC
try {
  pc = detectHardware({ os })
} catch (e) {
  pc = { os, brand: '', vram: null, ram: null, name: '', source: 'erro', note: String((e as Error).message || e) }
}
const prereqs: Record<string, boolean | null> = {}
for (const id of PRE_ORDER) {
  try {
    prereqs[id] = hasPrereq(id, os)
  } catch {
    prereqs[id] = null
  }
}
// Free space on the disk of the base folder, where the items are installed (for the "roda no meu PC" filter).
const discoLivre = discoLivreGB(base || homedir())
parentPort?.postMessage({ pc, prereqs, discoLivre } satisfies Hardware)
