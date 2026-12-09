// Separate thread to read the Claude Code history without freezing the window.
import { parentPort, workerData } from 'node:worker_threads'
import { createUsage } from '../usage.ts'

const { ctx, windows = [7, 30, 90] } = workerData as { ctx: { projectsDir: string; usageFile: string }; windows?: number[] }
const usage = createUsage(ctx)
let last = 0
usage.refresh({
  onProgress: ({ done, total }) => {
    const now = Date.now()
    if (now - last > 250 || done === total) {
      last = now
      parentPort?.postMessage({ type: 'progress', done, total })
    }
  },
})
parentPort?.postMessage({ type: 'done', totals: Object.fromEntries(windows.map((d) => [d, usage.totals(d)])), agentFolders: usage.agentFolders(), projectFolders: usage.projectFolders() })
