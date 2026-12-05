// Send and open a pack through Google Drive (site/drive-share.md).
export const drive = {
  "drive.save": ["Salvar no Google Drive", "Save to Google Drive"],
  "drive.saved": ["Pack salvo no seu Drive. Compartilhe o arquivo por lá.", "Pack saved to your Drive. Share the file from there."],
  "drive.openSaved": ["Abrir no Google Drive", "Open in Google Drive"],
  "drive.open": ["Abrir um pack do Drive", "Open a pack from Drive"],
  "drive.pickTitle": ["Escolha o arquivo do pack", "Choose the pack file"],
  "drive.noCode": ["Esse arquivo não tem um código de pack que este site conheça.", "This file has no pack code this site knows."],
  "drive.fileName": ["Pack do Specialist Agent.txt", "Specialist Agent pack.txt"],
  "drive.fileTitle": ["Pack do Specialist Agent", "Specialist Agent pack"],
  "drive.fileOpen": ["Abra este link para ver o que vem no pack antes de pôr no seu setup:", "Open this link to see what's in the pack before adding it to your setup:"],
  "drive.fileOr": ["Ou, no site, use \"Abrir um pack do Drive\" e escolha este arquivo.", "Or, on the website, use \"Open a pack from Drive\" and choose this file."],
  "drive.fileCode": ["Código:", "Code:"],
  "drive.error.canceled": ["A janela do Google foi fechada. Nada mudou.", "The Google window was closed. Nothing changed."],
  "drive.error.denied": ["Sem a permissão de arquivos do Drive, não dá para salvar nem abrir um pack por lá.", "Without the Drive file permission, packs can't be saved or opened there."],
  "drive.error.network": ["Sem conexão com o Google agora. Tente de novo em instantes.", "Couldn't reach Google right now. Try again in a moment."],
  "drive.error.signed-out": ["O acesso ao Drive venceu. Clique de novo para continuar.", "Drive access expired. Click again to continue."],
  "drive.error.google": ["O Google Drive não respondeu como esperado. Tente de novo.", "Google Drive didn't respond as expected. Try again."],
} as const
