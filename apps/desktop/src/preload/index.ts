// Ponte segura entre a janela e o app. A janela só enxerga estas funções, em window.sa.
import { contextBridge, ipcRenderer } from 'electron'
import { CALLS, EVENTS, channel, type SaApi, type SaEvent } from '../shared/api'

const calls = Object.fromEntries(CALLS.map((name) => [name, (...args: unknown[]) => ipcRenderer.invoke(channel(name), ...args)]))

const api = {
  ...calls,
  on(event: SaEvent, fn: (data: unknown) => void) {
    if (!(EVENTS as readonly string[]).includes(event)) return () => {}
    const h = (_e: unknown, data: unknown) => fn(data)
    ipcRenderer.on(channel(event), h)
    return () => ipcRenderer.removeListener(channel(event), h)
  },
} as unknown as SaApi

contextBridge.exposeInMainWorld('sa', api)
