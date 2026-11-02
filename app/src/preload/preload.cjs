// Ponte segura entre a janela e o app. A janela só enxerga estas funções.
const { contextBridge, ipcRenderer } = require('electron')

const call = (name) => (...args) => ipcRenderer.invoke('sa:' + name, ...args)
const EVENTS = ['state', 'job', 'progress', 'hw', 'usage', 'request', 'catalog', 'feed']

contextBridge.exposeInMainWorld('sa', {
  boot: call('boot'),
  scan: call('scan'),
  check: call('check'),
  plan: call('plan'),
  install: call('install'),
  update: call('update'),
  toggle: call('toggle'),
  remove: call('remove'),
  cancel: call('cancel'),
  answer: call('answer'),
  clearJobs: call('clearJobs'),
  usage: call('usage'),
  hw: call('hw'),
  details: call('details'),
  settings: call('settings'),
  mark: call('mark'),
  open: call('open'),
  copy: call('copy'),
  pickFolder: call('pickFolder'),
  decode: call('decode'),
  dismissRequest: call('dismissRequest'),
  webList: call('webList'),
  webExport: call('webExport'),
  webForget: call('webForget'),
  on(event, fn) {
    if (!EVENTS.includes(event)) return () => {}
    const h = (_e, data) => fn(data)
    ipcRenderer.on('sa:' + event, h)
    return () => ipcRenderer.removeListener('sa:' + event, h)
  },
})
