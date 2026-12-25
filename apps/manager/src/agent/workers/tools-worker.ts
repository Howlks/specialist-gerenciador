// Runs one task of tools.ts in a separate thread, with the agent's full PATH.
import { parentPort, workerData } from 'node:worker_threads'
import { runTool, type ToolTask } from '../tools.ts'

const { task, path, pathKey } = workerData as { task: ToolTask; path?: string; pathKey?: string }
if (path && pathKey) process.env[pathKey] = path
parentPort?.postMessage({ value: await runTool(task) })
