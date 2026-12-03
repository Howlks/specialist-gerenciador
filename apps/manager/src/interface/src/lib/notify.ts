// Browser notifications when a job finishes and the window is in the background.
// The permission is requested on the click that starts a job (the browser only asks after a click): the request goes out
// before the first await of the action, otherwise the browser no longer ties it to the gesture of the user.

const hasNotifications = () => typeof window !== 'undefined' && 'Notification' in window

/** The current permission; 'sem' when the browser has no notifications. */
export type NotifyPermission = NotificationPermission | 'sem'
export const notifyPermission = (): NotifyPermission => (hasNotifications() ? Notification.permission : 'sem')

/** Requests the permission, if not decided yet, and returns the answer. Call it on the click, before any await. */
export function requestNotify(): Promise<NotifyPermission> {
  if (!hasNotifications() || Notification.permission !== 'default') return Promise.resolve(notifyPermission())
  try {
    return Promise.resolve(Notification.requestPermission()).catch(() => 'denied' as const)
  } catch {
    return Promise.resolve('denied')
  }
}

/** Before starting a job: requests the permission only with "Avisar quando uma tarefa terminar" on. */
export function withNotify(enabled: boolean) {
  if (enabled) void requestNotify()
}

export function notify(title: string, body: string) {
  if (!hasNotifications() || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  try {
    new Notification(title, { body: body, icon: '/icones/icone-192.png', tag: 'specialist-agent' })
  } catch {
    // some browsers only notify through the service worker: the toast in the window stays
  }
}
