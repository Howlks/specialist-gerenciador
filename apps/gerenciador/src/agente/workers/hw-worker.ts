// Roda numa thread separada: detectar a placa de vídeo pode levar alguns segundos e não pode travar a janela.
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
// Espaço livre no disco da pasta base, onde os itens são instalados (para o filtro "roda no meu PC").
const discoLivre = discoLivreGB(base || homedir())
parentPort?.postMessage({ pc, prereqs, discoLivre } satisfies Hardware)
