// The window as an installed app (PWA): keeps the "Instalar" invite of the browser and registers the service worker,
// which lets the window open even with the agent stopped (then it explains how to start it).

interface ConviteInstalar extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let convite: ConviteInstalar | null = null
const quemOuve = new Set<() => void>()
const avisar = () => quemOuve.forEach((fn) => fn())

/** Is it already open as an installed app (its own window)? */
const instalado = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches

export function ouvirInstalacao() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    convite = e as ConviteInstalar
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    convite = null
    avisar()
  })
}

export const podeInstalar = () => !!convite && !instalado()

export function aoMudarInstalacao(fn: () => void): () => void {
  quemOuve.add(fn)
  return () => {
    quemOuve.delete(fn)
  }
}

export async function instalarComoApp(): Promise<boolean> {
  if (!convite) return false
  const c = convite
  await c.prompt()
  const { outcome } = await c.userChoice
  convite = null
  avisar()
  return outcome === 'accepted'
}

export function registrarServiceWorker() {
  const local = location.hostname === '127.0.0.1' || location.hostname === 'localhost'
  if (!('serviceWorker' in navigator) || !local) return
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
}
