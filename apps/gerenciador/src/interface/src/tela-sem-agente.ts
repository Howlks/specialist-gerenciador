// Screen for when the window opens without the agent (stopped) or without the session (opened outside the shortcut).
// Built without React: it appears even if the rest does not load.
import type { CodigoErro } from './api/http'

const TEXTOS = {
  pt: {
    'sem-agente': ['O agente está desligado', 'Abra o Specialist Agent pelo atalho do computador (menu Iniciar, Aplicativos ou Launchpad). Ele liga o agente e abre esta janela.', 'Tentar de novo'],
    'sem-sessao': ['Entre pelo atalho do Specialist Agent', 'Por segurança, esta janela só funciona quando aberta pelo atalho do computador ou pelo comando abaixo.', 'Tentar de novo'],
    erro: ['Algo deu errado', 'Abra o Specialist Agent de novo pelo atalho do computador.', 'Tentar de novo'],
    terminal: 'No terminal:',
  },
  en: {
    'sem-agente': ['The agent is off', 'Open Specialist Agent from your computer shortcut (Start menu, Applications or Launchpad). It starts the agent and opens this window.', 'Try again'],
    'sem-sessao': ['Open it from the Specialist Agent shortcut', 'For your safety, this window only works when opened from the computer shortcut or with the command below.', 'Try again'],
    erro: ['Something went wrong', 'Open Specialist Agent again from your computer shortcut.', 'Try again'],
    terminal: 'In a terminal:',
  },
} as const

export function telaSemAgente(root: HTMLElement, codigo: CodigoErro) {
  const en = !(navigator.languages || [navigator.language]).some((l) => /^pt\b/i.test(l))
  const t = TEXTOS[en ? 'en' : 'pt']
  const [titulo, texto, botao] = t[codigo]
  document.title = 'Specialist Agent'
  root.replaceChildren()
  const caixa = document.createElement('div')
  caixa.className = 'sem-agente'
  const h = document.createElement('h1')
  h.textContent = titulo
  const p = document.createElement('p')
  p.textContent = texto
  const dica = document.createElement('p')
  dica.className = 'sem-agente-dica'
  dica.textContent = t.terminal + ' '
  const cmd = document.createElement('code')
  cmd.textContent = 'specialist-agent abrir'
  dica.appendChild(cmd)
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = botao
  b.addEventListener('click', () => location.reload())
  caixa.append(h, p, dica, b)
  root.appendChild(caixa)
}
