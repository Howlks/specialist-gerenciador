// Roda numa thread separada: detectar a placa de vídeo pode levar alguns segundos e não pode travar a janela.
import { parentPort, workerData } from 'node:worker_threads'
import { detectHardware } from '../../core/cli/hardware.mjs'
import { PRE_ORDER, hasPrereq } from '../../core/cli/prereqs.mjs'

const { os, path, pathKey } = workerData || {}
if (path && pathKey) process.env[pathKey] = path

let pc = null
try {
  pc = detectHardware({ os })
} catch (e) {
  pc = { os, brand: '', vram: null, ram: null, name: '', source: 'erro', note: String(e.message || e) }
}
const prereqs = {}
for (const id of PRE_ORDER) {
  try {
    prereqs[id] = hasPrereq(id, os)
  } catch {
    prereqs[id] = null
  }
}
parentPort.postMessage({ pc, prereqs })
