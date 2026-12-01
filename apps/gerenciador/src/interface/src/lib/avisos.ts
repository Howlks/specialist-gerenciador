// Browser notifications when a job finishes and the window is in the background.
// The permission is requested on the click that starts a job (the browser only asks after a click): the request goes out
// before the first await of the action, otherwise the browser no longer ties it to the gesture of the user.

const temAvisos = () => typeof window !== 'undefined' && 'Notification' in window

/** The current permission; 'sem' when the browser has no notifications. */
export type PermissaoAvisos = NotificationPermission | 'sem'
export const permissaoAvisos = (): PermissaoAvisos => (temAvisos() ? Notification.permission : 'sem')

/** Requests the permission, if not decided yet, and returns the answer. Call it on the click, before any await. */
export function pedirAvisos(): Promise<PermissaoAvisos> {
  if (!temAvisos() || Notification.permission !== 'default') return Promise.resolve(permissaoAvisos())
  try {
    return Promise.resolve(Notification.requestPermission()).catch(() => 'denied' as const)
  } catch {
    return Promise.resolve('denied')
  }
}

/** Before starting a job: requests the permission only with "Avisar quando uma tarefa terminar" on. */
export function comAvisos(ligado: boolean) {
  if (ligado) void pedirAvisos()
}

export function avisar(titulo: string, corpo: string) {
  if (!temAvisos() || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  try {
    new Notification(titulo, { body: corpo, icon: '/icones/icone-192.png', tag: 'specialist-agent' })
  } catch {
    // some browsers only notify through the service worker: the toast in the window stays
  }
}
