// Runs one task of tools.ts in a separate thread, with the agent's full PATH.
import { parentPort, workerData } from 'node:worker_threads'
import { runTool, type ToolTask } from '../tools.ts'

const { task, path, pathKey } = workerData as { task: ToolTask; path?: string; pathKey?: string }
if (path && pathKey) process.env[pathKey] = path
// Any message from the agent is "stop". The wait for it does not keep the thread alive.
const stop = new AbortController()
parentPort?.once('message', () => stop.abort())
parentPort?.unref()
parentPort?.postMessage({ value: await runTool(task, undefined, { signal: stop.signal }) })
