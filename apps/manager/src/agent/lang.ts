// Language: Portuguese in Brazil (or with the system in Portuguese), English in the rest of the world.
import type { PlanTexts } from '@specialist-agent/core/plan'
import type { PrereqTexts } from '@specialist-agent/core/prereqs'
import type { Lang, OS } from '../shared/types.ts'

export const BR_ZONES = ['America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia', 'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe', 'America/Noronha', 'Brazil/East', 'Brazil/West', 'Brazil/Acre', 'Brazil/DeNoronha']

export function detectLang({ languages = [], timeZone = '' }: { languages?: readonly string[]; timeZone?: string } = {}): Lang {
  if (languages.some((l) => /^pt\b/i.test(String(l)))) return 'pt'
  if (BR_ZONES.includes(timeZone)) return 'pt'
  return 'en'
}

export const resolveLang = (setting: string | undefined, auto: Lang): Lang => (setting === 'pt' || setting === 'en' ? setting : auto)

const PT = {
  prep: (x: string) => `Preparando o computador: ${x}`,
  update: (x: string) => `Atualizar ${x}`,
  updateMany: (n: number) => `Atualizar ${n} itens`,
  updating: (x: string) => `Atualizando ${x}`,
  install: (n: number) => (n === 1 ? 'Instalar 1 item' : `Instalar ${n} itens`),
  remove: (x: string) => `Remover ${x}`,
  enable: (x: string) => `Ativar ${x}`,
  disable: (x: string) => `Desativar ${x}`,
  rollback: (x: string) => `Voltar ${x} para a versão anterior`,
  rollbackPage: (x: string, v: string) => `Baixe a versão ${v} de ${x} na página do GitHub e instale por cima`,
  keepVersionWarning: 'Aviso: a versão de agora não ficou gravada',
  keepVersionFailed: (file: string, error: string) => `Não consegui gravar ${file} (${error}). O Voltar versão desta atualização vale só até o agente reiniciar.`,
  skillLeftBehind: (source: string, destination: string, error: string) =>
    `A skill foi inteira para ${destination}, mas ${source} não saiu (${error}); outro programa pode estar usando a pasta. Feche o que usa a pasta e apague ${source} à mão.`,
  pull: 'Baixando as mudanças do GitHub',
  fetchReleased: (c: string) => `Baixando do GitHub a versão analisada (${c})`,
  checkoutReleased: (c: string) => `Passando para a versão analisada (${c})`,
  checkoutLatest: 'Passando para a versão mais nova do GitHub',
  deps: 'Atualizando as dependências',
  copyAgents: 'Atualizando os agentes',
  agentKept: (path: string) => `O agente ${path} foi editado por você e ficou no lugar.`,
  trash: 'Mover a pasta para a lixeira',
  keptInOwnTrash: (where: string) =>
    `A lixeira do sistema não recebeu esta pasta (grande demais, disco sem lixeira ou lixeira fora de alcance). Ela ficou guardada em ${where}. Para liberar o espaço, apague de lá; para recuperar, mova de volta.`,
  unmark: 'Tirar a marca de instalado',
  uninstallApp: (x: string) => `Para desinstalar o ${x}, use a lista de programas do sistema. Abri a página para você.`,
  uninstallMac: (x: string) => `Para desinstalar o ${x}, arraste o app da pasta Aplicativos para o Lixo.`,
  uninstallLinux: (x: string) => `Para desinstalar o ${x}, use o gerenciador de programas ou de pacotes do sistema.`,
  terminal: 'Este passo precisa de senha. Copie o comando, cole num terminal e rode:',
  approval: 'O marketplace deste plugin quer rodar um comando para atualizar. Confira antes de aceitar.',
  notifyDone: (t: string) => `${t}: pronto.`,
  notifyError: (t: string) => `${t}: deu erro. Veja o log na Fila.`,
  notifyManual: (t: string) => `${t}: falta um passo seu.`,
  request: 'O site pediu para instalar estes itens. Confira e confirme.',
  updateReady: (v: string) => `A versão ${v} do Specialist Agent está pronta. Reinicie para atualizar.`,
  pickFolder: 'Escolha a pasta dos programas do Specialist Agent',
  claudeUpdate: 'Atualizar o Claude Code',
  claudeUpdateAdmin: 'Atualizar o Claude Code como administrador',
  pickReportFolder: 'Escolha a pasta onde salvar o relatório de segurança',
  pickSkillProject: 'Escolha a pasta do projeto onde criar a skill',
  settingOff: (x: string) => `Desligar ${x}`,
  settingOn: (x: string) => `Ligar ${x} de novo`,
  settingOffDone: (file: string) => `Tirei de ${file} e guardei no Specialist Agent. O resto do arquivo ficou igual.`,
  settingOnDone: (file: string, exact: boolean) =>
    exact ? `Voltou para ${file} exatamente como estava.` : `Voltou para ${file}, no mesmo lugar. O arquivo tinha mudado desde que desliguei, então o resto dele ficou como está agora.`,
  settingOnExists: (file: string) => `Já estava de volta em ${file}: não coloquei de novo.`,
  settingChanged: 'Isto mudou desde a última leitura. Abra a aba de novo e confira antes de mudar.',
  settingFailed: (file: string, why: string) => `Não consegui mudar ${file} (${why}). Não mudei nada nele.`,
  settingWhy: 'o arquivo não pôde ser lido, ou mudou desde a leitura',
}

export type Texts = typeof PT

const EN: Texts = {
  prep: (x) => `Getting the computer ready: ${x}`,
  update: (x) => `Update ${x}`,
  updateMany: (n) => `Update ${n} items`,
  updating: (x) => `Updating ${x}`,
  install: (n) => (n === 1 ? 'Install 1 item' : `Install ${n} items`),
  remove: (x) => `Remove ${x}`,
  enable: (x) => `Enable ${x}`,
  disable: (x) => `Disable ${x}`,
  rollback: (x) => `Roll ${x} back to the previous version`,
  rollbackPage: (x, v) => `Download version ${v} of ${x} from the GitHub page and install it over this one`,
  keepVersionWarning: 'Warning: the current version was not saved',
  keepVersionFailed: (file, error) => `Could not write ${file} (${error}). Rolling this update back only works until the agent restarts.`,
  skillLeftBehind: (source, destination, error) =>
    `The whole skill went to ${destination}, but ${source} was not removed (${error}); another program may be using the folder. Close it and delete ${source} by hand.`,
  pull: 'Pulling the changes from GitHub',
  fetchReleased: (c) => `Downloading the analyzed version (${c}) from GitHub`,
  checkoutReleased: (c) => `Switching to the analyzed version (${c})`,
  checkoutLatest: 'Switching to the newest version from GitHub',
  deps: 'Updating dependencies',
  copyAgents: 'Updating the agents',
  agentKept: (path) => `The agent ${path} was edited by you and stayed in place.`,
  trash: 'Move the folder to the trash',
  keptInOwnTrash: (where) =>
    `The system trash did not take this folder (too big, a drive without a trash, or a trash out of reach). It was kept in ${where}. To free the space, delete it from there; to restore it, move it back.`,
  unmark: 'Remove the installed mark',
  uninstallApp: (x) => `To uninstall ${x}, use the system's app list. I opened it for you.`,
  uninstallMac: (x) => `To uninstall ${x}, drag the app from Applications to the Trash.`,
  uninstallLinux: (x) => `To uninstall ${x}, use the system's software or package manager.`,
  terminal: 'This step needs your password. Copy the command, paste it into a terminal and run it:',
  approval: "This plugin's marketplace wants to run a command to update. Check it before accepting.",
  notifyDone: (t) => `${t}: done.`,
  notifyError: (t) => `${t}: something failed. See the log in Activity.`,
  notifyManual: (t) => `${t}: one step is up to you.`,
  request: 'The website asked to install these items. Review and confirm.',
  updateReady: (v) => `Specialist Agent ${v} is ready. Restart to update.`,
  pickFolder: 'Choose the folder for Specialist Agent apps',
  claudeUpdate: 'Update Claude Code',
  claudeUpdateAdmin: 'Update Claude Code as administrator',
  pickReportFolder: 'Choose the folder to save the security report in',
  pickSkillProject: 'Choose the project folder to create the skill in',
  settingOff: (x) => `Switch off ${x}`,
  settingOn: (x) => `Switch ${x} back on`,
  settingOffDone: (file) => `Took it out of ${file} and kept it in Specialist Agent. The rest of the file stayed the same.`,
  settingOnDone: (file, exact) =>
    exact ? `Back in ${file} exactly as it was.` : `Back in ${file}, in the same place. The file had changed since I switched it off, so the rest of it stays as it is now.`,
  settingOnExists: (file) => `It was already back in ${file}: I did not add it again.`,
  settingChanged: 'This changed since the last read. Open the tab again and check before changing it.',
  settingFailed: (file, why) => `Could not change ${file} (${why}). I changed nothing in it.`,
  settingWhy: 'the file could not be read, or it changed since the read',
}

// Texts of the core install steps, in English (the core uses Portuguese by default).
const OS_EN: Record<OS, string> = { win: 'Windows', mac: 'Mac', linux: 'Linux' }
export const STEP_TX_EN: PlanTexts = {
  blocked: 'blocked by curation',
  noOs: (os) => 'no version for ' + OS_EN[os],
  agents: (list) =>
    `Copy to ~/.claude/agents: ${list.map((a) => `${a.name} (${a.tools ? a.tools.join(', ') : 'every tool, the terminal included'}${a.model ? `; model ${a.model}` : ''})`).join('; ')}`,
  noCmd: (os) => 'no install command for ' + OS_EN[os],
  linuxBrew: (name, line) => `On Linux, install ${name} with your distribution's package manager. On Mac the command is: ${line}`,
  opened: (name) => `I opened the ${name} page. `,
  openHint: 'Download and install it from there.',
  noRecipe: (ai) => `No recipe for ${ai}`,
  claudeOnly: (ai) => `No recipe for ${ai}: Claude Code only`,
  sharedSkills: (folder) => `The skill goes to ${folder}, the skills folder Cursor and Codex both read: it works in both, if they are on this computer.`,
}
export const PRE_TX_EN: PrereqTexts = {
  noWinget: (label) => `${label} is missing and winget was not found. Install "App Installer" from the Microsoft Store and try again.`,
  docker: 'Open Docker Desktop once before using it. It may ask you to restart the computer.',
  espeak: 'eSpeak NG is missing (used for some voices). I opened the page: download and install the .msi file.',
  before: (label) => `Install ${label} before using it.`,
  distro: (names) => `Install ${names} with your distribution's package manager.`,
  dockerLinux: 'Install Docker following the guide on the page I opened.',
}

export const texts = (lang: Lang): Texts => (lang === 'en' ? EN : PT)
