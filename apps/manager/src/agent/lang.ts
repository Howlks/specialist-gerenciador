// Language: Portuguese in Brazil (or with the system in Portuguese), English in the rest of the world.
import { setLibraryLanguage } from '@specialist-agent/core/node/context-controller'
import type { Lang } from '../shared/types.ts'

export const BR_ZONES = ['America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia', 'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe', 'America/Noronha', 'Brazil/East', 'Brazil/West', 'Brazil/Acre', 'Brazil/DeNoronha']

export function detectLang({ languages = [], timeZone = '' }: { languages?: readonly string[]; timeZone?: string } = {}): Lang {
  if (languages.some((l) => /^pt\b/i.test(String(l)))) return 'pt'
  if (BR_ZONES.includes(timeZone)) return 'pt'
  return 'en'
}

export const resolveLang = (setting: string | undefined, auto: Lang): Lang => (setting === 'pt' || setting === 'en' ? setting : auto)

/**
 * The window's calls, with the messages of specialist-context (file errors, item reasons) in the language of the window
 * that made the call. A job the call starts keeps it, until a window in another language calls.
 */
export const inWindowLanguage =
  <C, R>(call: (method: string, args: unknown[], ctx: C) => R, langOf: (ctx: C) => Lang) =>
  (method: string, args: unknown[], ctx: C): R => {
    setLibraryLanguage(langOf(ctx))
    return call(method, args, ctx)
  }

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
  trash: 'Mover para a lixeira do app',
  keptInOwnTrash: (where: string) =>
    `Ficou na lixeira do app, em ${where}. Para trazer de volta, rode no terminal: specialist-agent remove --undo. Para liberar o espaço, esvazie a lixeira do app em Ajustes.`,
  removalNotRecorded: 'Não consegui anotar esta remoção: o specialist-agent remove --undo não vai trazer de volta. A cópia continua guardada.',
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
  installIn: (n: number, ai: string) => (n === 1 ? `Instalar 1 item no ${ai}` : `Instalar ${n} itens no ${ai}`),
  register: (x: string, ai: string, launch: string) => `Registrar o conector ${x} no ${ai}: ${launch}`,
  registered: (x: string, file: string) => `Registrei ${x} em ${file}. O resto do arquivo ficou igual.`,
  registeredExists: (x: string, file: string) => `${x} já existe em ${file}: não mexi.`,
  writeRule: (x: string, file: string) => `Escrever a regra ${x} em ${file}`,
  ruleChanged: (file: string) => `${file} mudou depois do plano e ficou como estava. Abra o plano de novo.`,
  ruleNotWritten: (file: string, why: string) => `não deu para gravar ${file} (${why}).`,
  ruleCopy: (file: string) => `Cópia de como estava: ${file}`,
  registeredStored: (x: string, ai: string) => `${x} está desativado e guardado para o ${ai}: não mexi. Para usar, ative em Instalados.`,
  connectorRemoved: (file: string, copy: string) => `Tirei de ${file}. Guardei uma cópia da configuração em ${copy}.`,
  connectorTaken: (x: string) => `Já existe um conector ligado com o nome ${x}. Nada mudou: os dois continuam na lista. Desligue ou remova o que está ligado e tente de novo.`,
  skillTaken: (x: string, folder: string) => `Já existe outra skill ${x} em ${folder}. Nada mudou: as duas continuam na lista. Remova ou renomeie uma delas e tente de novo.`,
  connectorNotRemoved: (x: string) => `O comando claude terminou, mas ${x} continua ligado no Claude Code. Tente de novo.`,
  connectorNotAdded: (x: string) => `O conector ${x} não ficou no ~/.claude.json. A configuração dele continua guardada. Tente de novo.`,
  connectorInvalid: (x: string) => `A configuração de ${x} está danificada: não é a de um conector. Nada mudou.`,
  connectorSecret: (copy: string) => `O arquivo ~/.claude.json.sa-bak, a cópia de antes da última mudança, também pode ter essa configuração. Se você removeu o conector por causa da chave de acesso, apague esse arquivo e ${copy}, e cancele a chave no serviço dela.`,
  replaced: (x: string) => `${x} não é mais o mesmo no disco: outro ocupou o lugar dele desde a última leitura. Nada mudou. Confira a lista e tente de novo.`,
  updateChanged: (x: string) => `A versão que entraria em ${x} não é mais a que você viu. Nada mudou. As atualizações são verificadas de novo sozinhas: confira a versão nova e atualize de novo.`,
  changedSinceRead: (x: string, ai: string) => `${x} mudou no ${ai} desde a última leitura. Confira a lista e tente de novo.`,
  newSession: (ai: string) => `Vale numa sessão nova do ${ai}.`,
  profileApply: (x: string, ai: string) => `Aplicar o perfil ${x} no ${ai}`,
  profileRestore: (ai: string) => `Voltar o ${ai} ao estado de antes dos perfis`,
  libraryStore: (x: string, ai: string) => `Guardar ${x} do ${ai} na biblioteca`,
  libraryReturn: (x: string, ai: string) => `Devolver ${x} ao ${ai}`,
  profileChanged: 'O que está instalado mudou desde que você viu o plano. Não mudei nada: abra o perfil de novo e confira.',
  profileOn: (l: string) => `Ligados: ${l}`,
  profileOff: (l: string) => `Guardados: ${l}`,
  profileSavings: (n: number) => (n > 0 ? `~${n} tokens a menos em toda conversa.` : n < 0 ? `~${-n} tokens a mais em toda conversa.` : 'O peso de cada conversa ficou igual.'),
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
  trash: "Move to the app's trash",
  keptInOwnTrash: (where) =>
    `It is in the app's trash, at ${where}. To bring it back, run in the terminal: specialist-agent remove --undo. To free the space, empty the app's trash in Settings.`,
  removalNotRecorded: 'Could not note this removal: specialist-agent remove --undo will not bring it back. The copy is still kept.',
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
  installIn: (n, ai) => (n === 1 ? `Install 1 item in ${ai}` : `Install ${n} items in ${ai}`),
  register: (x, ai, launch) => `Register the ${x} connector in ${ai}: ${launch}`,
  registered: (x, file) => `Registered ${x} in ${file}. The rest of the file stayed the same.`,
  registeredExists: (x, file) => `${x} already exists in ${file}: left as it is.`,
  writeRule: (x, file) => `Write the rule ${x} in ${file}`,
  ruleChanged: (file) => `${file} changed after the plan and was left as it was. Open the plan again.`,
  ruleNotWritten: (file, why) => `could not write ${file} (${why}).`,
  ruleCopy: (file) => `Copy of how it was: ${file}`,
  registeredStored: (x, ai) => `${x} is disabled and stashed for ${ai}: left as it is. To use it, enable it in Installed.`,
  connectorRemoved: (file, copy) => `Took it out of ${file}. A copy of its configuration is in ${copy}.`,
  connectorTaken: (x) => `A connector named ${x} is already on. Nothing changed: both stay in the list. Turn off or remove the one that is on and try again.`,
  skillTaken: (x, folder) => `There is already another skill ${x} in ${folder}. Nothing changed: both stay in the list. Remove or rename one of them and try again.`,
  connectorNotRemoved: (x) => `The claude command finished, but ${x} is still on in Claude Code. Try again.`,
  connectorNotAdded: (x) => `The connector ${x} did not stay in ~/.claude.json. Its configuration is still stored. Try again.`,
  connectorInvalid: (x) => `The configuration of ${x} is damaged: it is not the one of a connector. Nothing changed.`,
  connectorSecret: (copy) => `The file ~/.claude.json.sa-bak, the copy from before the last change, may have this configuration too. If you removed the connector because of its access key, delete that file and ${copy}, and cancel the key at its service.`,
  replaced: (x) => `${x} is not the same on the disk any more: another one took its place since the last read. Nothing changed. Check the list and try again.`,
  updateChanged: (x) => `The version that would go into ${x} is no longer the one you saw. Nothing changed. Updates are checked again on their own: look at the new version and update again.`,
  changedSinceRead: (x, ai) => `${x} changed in ${ai} since the last read. Check the list and try again.`,
  newSession: (ai) => `It counts in a new ${ai} session.`,
  profileApply: (x, ai) => `Apply the ${x} profile in ${ai}`,
  profileRestore: (ai) => `Take ${ai} back to how it was before the profiles`,
  libraryStore: (x, ai) => `Store ${x} of ${ai} in the library`,
  libraryReturn: (x, ai) => `Return ${x} to ${ai}`,
  profileChanged: 'What is installed changed since you saw the plan. I changed nothing: open the profile again and check.',
  profileOn: (l) => `Enabled: ${l}`,
  profileOff: (l) => `Stashed: ${l}`,
  profileSavings: (n) => (n > 0 ? `~${n} fewer tokens in every conversation.` : n < 0 ? `~${-n} more tokens in every conversation.` : 'Each conversation weighs the same.'),
}

// Texts of the core install steps, in English (the core uses Portuguese by default).
export { STEP_TX_EN } from '@specialist-agent/core/plan'
export { PRE_TX_EN } from '@specialist-agent/core/prereqs'

export const texts = (lang: Lang): Texts => (lang === 'en' ? EN : PT)
