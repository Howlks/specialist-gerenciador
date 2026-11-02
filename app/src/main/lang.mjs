// Idioma: português no Brasil (ou com o sistema em português), inglês no resto do mundo.
export const BR_ZONES = ['America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia', 'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe', 'America/Noronha', 'Brazil/East', 'Brazil/West', 'Brazil/Acre', 'Brazil/DeNoronha']

export function detectLang({ languages = [], timeZone = '' } = {}) {
  if (languages.some((l) => /^pt\b/i.test(String(l)))) return 'pt'
  if (BR_ZONES.includes(timeZone)) return 'pt'
  return 'en'
}

export const resolveLang = (setting, auto) => (setting === 'pt' || setting === 'en' ? setting : auto)

const PT = {
  prep: (x) => `Preparando o computador: ${x}`,
  update: (x) => `Atualizar ${x}`,
  updateMany: (n) => `Atualizar ${n} itens`,
  updating: (x) => `Atualizando ${x}`,
  install: (n) => (n === 1 ? 'Instalar 1 item' : `Instalar ${n} itens`),
  remove: (x) => `Remover ${x}`,
  enable: (x) => `Ativar ${x}`,
  disable: (x) => `Desativar ${x}`,
  pull: 'Baixando as mudanças do GitHub',
  deps: 'Atualizando as dependências',
  trash: 'Mover a pasta para a lixeira',
  unmark: 'Tirar a marca de instalado',
  uninstallApp: (x) => `Para desinstalar o ${x}, use a lista de programas do sistema. Abri a página para você.`,
  uninstallMac: (x) => `Para desinstalar o ${x}, arraste o app da pasta Aplicativos para o Lixo.`,
  terminal: 'Este passo precisa de senha. Copie o comando, cole num terminal e rode:',
  approval: 'O marketplace deste plugin quer rodar um comando para atualizar. Confira antes de aceitar.',
  notifyDone: (t) => `${t}: pronto.`,
  notifyError: (t) => `${t}: deu erro. Veja o log na Fila.`,
  notifyManual: (t) => `${t}: falta um passo seu.`,
  request: 'O site pediu para instalar estes itens. Confira e confirme.',
  tray: 'Specialist Agent',
}

const EN = {
  prep: (x) => `Getting the computer ready: ${x}`,
  update: (x) => `Update ${x}`,
  updateMany: (n) => `Update ${n} items`,
  updating: (x) => `Updating ${x}`,
  install: (n) => (n === 1 ? 'Install 1 item' : `Install ${n} items`),
  remove: (x) => `Remove ${x}`,
  enable: (x) => `Enable ${x}`,
  disable: (x) => `Disable ${x}`,
  pull: 'Pulling the changes from GitHub',
  deps: 'Updating dependencies',
  trash: 'Move the folder to the trash',
  unmark: 'Remove the installed mark',
  uninstallApp: (x) => `To uninstall ${x}, use the system's app list. I opened it for you.`,
  uninstallMac: (x) => `To uninstall ${x}, drag the app from Applications to the Trash.`,
  terminal: 'This step needs your password. Copy the command, paste it into a terminal and run it:',
  approval: "This plugin's marketplace wants to run a command to update. Check it before accepting.",
  notifyDone: (t) => `${t}: done.`,
  notifyError: (t) => `${t}: something failed. See the log in Activity.`,
  notifyManual: (t) => `${t}: one step is up to you.`,
  request: 'The website asked to install these items. Review and confirm.',
  tray: 'Specialist Agent',
}

// Textos dos passos de instalação do CLI, em inglês (o CLI usa português por padrão).
const OS_EN = { win: 'Windows', mac: 'Mac', linux: 'Linux' }
export const STEP_TX_EN = {
  noOs: (os) => 'no version for ' + OS_EN[os],
  noCmd: (os) => 'no install command for ' + OS_EN[os],
  linuxBrew: (name, line) => `On Linux, install ${name} with your distribution's package manager. On Mac the command is: ${line}`,
  opened: (name) => `I opened the ${name} page. `,
  openHint: 'Download and install it from there.',
}
export const PRE_TX_EN = {
  noWinget: (label) => `${label} is missing and winget was not found. Install "App Installer" from the Microsoft Store and try again.`,
  docker: 'Open Docker Desktop once before using it. It may ask you to restart the computer.',
  espeak: 'eSpeak NG is missing (used for some voices). I opened the page: download and install the .msi file.',
  before: (label) => `Install ${label} before using it.`,
  distro: (names) => `Install ${names} with your distribution's package manager.`,
  dockerLinux: 'Install Docker following the guide on the page I opened.',
}

export const texts = (lang) => (lang === 'en' ? EN : PT)
