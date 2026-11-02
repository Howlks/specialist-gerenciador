// Avisos do navegador quando uma tarefa termina e a janela está em segundo plano.
// A permissão é pedida no clique que começa uma tarefa (o navegador só pergunta depois de um clique).

const temAvisos = () => typeof window !== 'undefined' && 'Notification' in window

export function pedirAvisos() {
  if (temAvisos() && Notification.permission === 'default') void Notification.requestPermission().catch(() => 'denied')
}

export function avisar(titulo: string, corpo: string) {
  if (!temAvisos() || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  try {
    new Notification(titulo, { body: corpo, icon: '/icones/icone-192.png', tag: 'specialist-agent' })
  } catch {
    // alguns navegadores só avisam pelo service worker: fica o toast na janela
  }
}
