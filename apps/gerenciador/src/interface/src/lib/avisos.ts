// Avisos do navegador quando uma tarefa termina e a janela está em segundo plano.
// A permissão é pedida no clique que começa uma tarefa (o navegador só pergunta depois de um clique): o pedido sai
// antes do primeiro await da ação, senão o navegador já não o liga ao gesto da pessoa.

const temAvisos = () => typeof window !== 'undefined' && 'Notification' in window

/** A permissão de agora; 'sem' quando o navegador não tem avisos. */
export type PermissaoAvisos = NotificationPermission | 'sem'
export const permissaoAvisos = (): PermissaoAvisos => (temAvisos() ? Notification.permission : 'sem')

/** Pede a permissão, se ainda não foi decidida, e devolve a resposta. Chame no clique, antes de qualquer await. */
export function pedirAvisos(): Promise<PermissaoAvisos> {
  if (!temAvisos() || Notification.permission !== 'default') return Promise.resolve(permissaoAvisos())
  try {
    return Promise.resolve(Notification.requestPermission()).catch(() => 'denied' as const)
  } catch {
    return Promise.resolve('denied')
  }
}

/** Antes de começar uma tarefa: pede a permissão só com "Avisar quando uma tarefa terminar" ligado. */
export function comAvisos(ligado: boolean) {
  if (ligado) void pedirAvisos()
}

export function avisar(titulo: string, corpo: string) {
  if (!temAvisos() || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  try {
    new Notification(titulo, { body: corpo, icon: '/icones/icone-192.png', tag: 'specialist-agent' })
  } catch {
    // alguns navegadores só avisam pelo service worker: fica o toast na janela
  }
}
