// Thread separada para ler o histórico do Claude Code sem travar a janela.
import { parentPort, workerData } from 'node:worker_threads'
import { createUsage } from './usage.mjs'

const { ctx, windows = [7, 30, 90] } = workerData
const usage = createUsage(ctx)
let last = 0
usage.refresh({
  onProgress: ({ done, total }) => {
    const now = Date.now()
    if (now - last > 250 || done === total) {
      last = now
      parentPort.postMessage({ type: 'progress', done, total })
    }
  },
})
const totals = Object.fromEntries(windows.map((d) => [d, usage.totals(d)]))
parentPort.postMessage({ type: 'done', totals })
