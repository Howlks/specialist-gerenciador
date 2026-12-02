// The window as an installed app (PWA): keeps the "Instalar" invite of the browser and registers the service worker,
// which lets the window open even with the agent stopped (then it explains how to start it).

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let installPrompt: InstallPrompt | null = null
const listener = new Set<() => void>()
const notify = () => listener.forEach((fn) => fn())

/** Is it already open as an installed app (its own window)? */
const installed = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches

export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt = e as InstallPrompt
    notify()
  })
  window.addEventListener('appinstalled', () => {
    installPrompt = null
    notify()
  })
}

export const canInstall = () => !!installPrompt && !installed()

export function onInstallChange(fn: () => void): () => void {
  listener.add(fn)
  return () => {
    listener.delete(fn)
  }
}

export async function installAsApp(): Promise<boolean> {
  if (!installPrompt) return false
  const c = installPrompt
  await c.prompt()
  const { outcome } = await c.userChoice
  installPrompt = null
  notify()
  return outcome === 'accepted'
}

export function registerServiceWorker() {
  const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost'
  if (!('serviceWorker' in navigator) || !local) return
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
}
