// The bridge to the agent. In the preview and in screenshots (no agent), uses the demo with sample data.
import type { SaApi } from '../../../shared/api'
import { createHttpApi } from './http'

export async function loadApi(): Promise<SaApi> {
  if (__SA_DEMO__) return (await import('./demo')).createDemoApi()
  return createHttpApi()
}
