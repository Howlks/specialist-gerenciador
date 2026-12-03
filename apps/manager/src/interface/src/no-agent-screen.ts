// Screen for when the window opens without the agent (stopped) or without the session (opened outside the shortcut).
// Built without React: it appears even if the rest does not load.
import type { ErrorCode } from './api/http'

const TEXTS = {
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

export function noAgentScreen(root: HTMLElement, code: ErrorCode) {
  const en = !(navigator.languages || [navigator.language]).some((l) => /^pt\b/i.test(l))
  const t = TEXTS[en ? 'en' : 'pt']
  const [title, text, button] = t[code]
  document.title = 'Specialist Agent'
  root.replaceChildren()
  const box = document.createElement('div')
  box.className = 'sem-agente'
  const h = document.createElement('h1')
  h.textContent = title
  const p = document.createElement('p')
  p.textContent = text
  const hint = document.createElement('p')
  hint.className = 'sem-agente-dica'
  hint.textContent = t.terminal + ' '
  const cmd = document.createElement('code')
  cmd.textContent = 'specialist-agent abrir'
  hint.appendChild(cmd)
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = button
  b.addEventListener('click', () => location.reload())
  box.append(h, p, hint, b)
  root.appendChild(box)
}
