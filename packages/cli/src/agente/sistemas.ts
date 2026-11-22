// Atalhos, início automático e o comando no terminal, em cada sistema. Tudo na conta do usuário, sem administrador.
// Windows: menu Iniciar, área de trabalho, pasta Inicializar e a entrada em Configurações > Aplicativos.
// Mac: o app "Specialist Agent" em ~/Applications (abre pelo Launchpad e pelo Spotlight) e um LaunchAgent.
// Linux: a entrada no menu de aplicativos e o início automático da sessão (XDG).
// Nos três: os links specialist-agent:// do site, registrados só para o usuário e tirados ao desinstalar.
import { psTexto } from '@specialist-agent/gerenciador/agente/sistema'

export const NOME = 'Specialist Agent'
const EDITOR = 'Herbert Vicente Cotta Julio'
export const ROTULO_MAC = 'br.com.specialistagent.agente'
const CHAVE_WINDOWS = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent'
const PROTOCOLO = 'specialist-agent'
/** Só na conta do usuário (HKCU\Software\Classes), nunca no computador todo (HKLM). */
export const CHAVE_PROTOCOLO_WINDOWS = `HKCU:\\Software\\Classes\\${PROTOCOLO}`
const ID_APP_LINK_MAC = 'br.com.specialistagent.link'
export const DESKTOP_LINK_LINUX = 'specialist-agent-link.desktop'
export const MIME_PROTOCOLO = `x-scheme-handler/${PROTOCOLO}`

export interface Alvo {
  node: string
  carregador: string
  versao: string
  agenteDir: string
  bin: string
  logs: string
  inicioAutomatico: boolean
  areaDeTrabalho: boolean
  /** Registra os links specialist-agent:// (padrão: sim). */
  protocolo?: boolean
}

// ---------- Windows ----------

/** Comando no terminal (specialist-gerenciador.cmd). */
export const comandoWindows = (node: string, carregador: string) => `@echo off\r\n"${node}" "${carregador}" %*\r\n`

export function scriptConfigurarWindows(a: Alvo & { icone: string; tamanhoKb: number }): string {
  const arg = (...partes: string[]) => psTexto(`"${a.carregador}" ${partes.join(' ')}`)
  return [
    "$ErrorActionPreference = 'Stop'",
    '$ws = New-Object -ComObject WScript.Shell',
    'function Atalho($arquivo, $argumentos) {',
    '  $s = $ws.CreateShortcut($arquivo)',
    `  $s.TargetPath = ${psTexto(a.node)}`,
    '  $s.Arguments = $argumentos',
    `  $s.IconLocation = ${psTexto(a.icone)}`,
    '  $s.WorkingDirectory = $env:USERPROFILE',
    '  $s.WindowStyle = 7',
    `  $s.Description = ${psTexto('Gerenciador de pacotes de IA para o Claude Code')}`,
    '  $s.Save()',
    '}',
    `Atalho (Join-Path ([Environment]::GetFolderPath('Programs')) '${NOME}.lnk') ${arg('abrir')}`,
    a.areaDeTrabalho ? `Atalho (Join-Path ([Environment]::GetFolderPath('Desktop')) '${NOME}.lnk') ${arg('abrir')}` : '',
    a.inicioAutomatico
      ? `Atalho (Join-Path ([Environment]::GetFolderPath('Startup')) '${NOME} (agente).lnk') ${arg('agente', 'iniciar', '--fundo')}`
      : `Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Startup')) '${NOME} (agente).lnk') -ErrorAction SilentlyContinue`,
    '# Desinstalar em Configurações > Aplicativos, só para este usuário',
    `$k = ${psTexto(CHAVE_WINDOWS)}`,
    'New-Item -Path $k -Force | Out-Null',
    `Set-ItemProperty -Path $k -Name DisplayName -Value ${psTexto(NOME)}`,
    `Set-ItemProperty -Path $k -Name DisplayVersion -Value ${psTexto(a.versao)}`,
    `Set-ItemProperty -Path $k -Name Publisher -Value ${psTexto(EDITOR)}`,
    `Set-ItemProperty -Path $k -Name DisplayIcon -Value ${psTexto(a.icone)}`,
    `Set-ItemProperty -Path $k -Name InstallLocation -Value ${psTexto(a.agenteDir)}`,
    `Set-ItemProperty -Path $k -Name UninstallString -Value ${psTexto(`"${a.node}" "${a.carregador}" agente remover`)}`,
    `Set-ItemProperty -Path $k -Name QuietUninstallString -Value ${psTexto(`"${a.node}" "${a.carregador}" agente remover`)}`,
    `Set-ItemProperty -Path $k -Name URLInfoAbout -Value 'https://specialistagent.com.br'`,
    'Set-ItemProperty -Path $k -Name NoModify -Value 1 -Type DWord',
    'Set-ItemProperty -Path $k -Name NoRepair -Value 1 -Type DWord',
    `Set-ItemProperty -Path $k -Name EstimatedSize -Value ${Math.max(1, Math.round(a.tamanhoKb))} -Type DWord`,
    ...(a.protocolo === false ? linhasTirarProtocoloWindows() : linhasProtocoloWindows(a.node, a.carregador, a.icone)),
    '# O comando no terminal: a pasta bin no PATH do usuário',
    `$bin = ${psTexto(a.bin)}`,
    "$p = [Environment]::GetEnvironmentVariable('Path', 'User')",
    "if (-not (($p -split ';') | Where-Object { $_ -ieq $bin })) { [Environment]::SetEnvironmentVariable('Path', ((@($p, $bin) | Where-Object { $_ }) -join ';'), 'User') }",
  ]
    .filter(Boolean)
    .join('\n')
}

/** O link specialist-agent:// abre "node iniciar.mjs link <link>". O "%1" vai entre aspas e o comando link recusa sobras. */
export const comandoProtocoloWindows = (node: string, carregador: string) => `"${node}" "${carregador}" link "%1"`

function linhasProtocoloWindows(node: string, carregador: string, icone: string): string[] {
  return [
    '# Links specialist-agent:// do site, só para este usuário',
    `$u = ${psTexto(CHAVE_PROTOCOLO_WINDOWS)}`,
    'New-Item -Path "$u\\shell\\open\\command" -Force | Out-Null',
    'New-Item -Path "$u\\DefaultIcon" -Force | Out-Null',
    `Set-Item -Path $u -Value ${psTexto(`URL:${NOME}`)}`,
    "Set-ItemProperty -Path $u -Name 'URL Protocol' -Value ''",
    `Set-Item -Path "$u\\DefaultIcon" -Value ${psTexto(icone)}`,
    `Set-Item -Path "$u\\shell\\open\\command" -Value ${psTexto(comandoProtocoloWindows(node, carregador))}`,
  ]
}

const linhasTirarProtocoloWindows = () => [`Remove-Item -Path ${psTexto(CHAVE_PROTOCOLO_WINDOWS)} -Recurse -Force -ErrorAction SilentlyContinue`]

export function scriptRemoverWindows(bin: string): string {
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
    ...linhasTirarProtocoloWindows(),
    `foreach ($a in @((Join-Path ([Environment]::GetFolderPath('Programs')) '${NOME}.lnk'), (Join-Path ([Environment]::GetFolderPath('Desktop')) '${NOME}.lnk'), (Join-Path ([Environment]::GetFolderPath('Startup')) '${NOME} (agente).lnk'))) { Remove-Item -LiteralPath $a -Force }`,
    `Remove-Item -Path ${psTexto(CHAVE_WINDOWS)} -Recurse -Force`,
    `$bin = ${psTexto(bin)}`,
    "$p = [Environment]::GetEnvironmentVariable('Path', 'User')",
    "if ($p) { [Environment]::SetEnvironmentVariable('Path', ((($p -split ';') | Where-Object { $_ -and $_ -ine $bin }) -join ';'), 'User') }",
  ].join('\n')
}

// ---------- Mac ----------

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const sh = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'"

/** Info.plist do app que abre o gerenciador (LSUIElement: não fica pulando no Dock enquanto abre). */
export function infoPlistMac(versao: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${NOME}</string>
  <key>CFBundleDisplayName</key><string>${NOME}</string>
  <key>CFBundleIdentifier</key><string>br.com.specialistagent.abrir</string>
  <key>CFBundleVersion</key><string>${xml(versao)}</string>
  <key>CFBundleShortVersionString</key><string>${xml(versao)}</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>specialist-agent</string>
  <key>CFBundleIconFile</key><string>icone</string>
  <key>LSUIElement</key><true/>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
`
}

export const executavelMac = (node: string, carregador: string) => `#!/bin/sh\n# Abre o gerenciador do Specialist Agent (liga o agente se precisar).\nexec ${sh(node)} ${sh(carregador)} abrir "$@"\n`

/** LaunchAgent: liga o agente ao entrar na conta. AbandonProcessGroup deixa a atualização reiniciar o agente. */
export function launchAgentMac(a: Pick<Alvo, 'node' | 'carregador' | 'logs'>): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${ROTULO_MAC}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(a.node)}</string>
    <string>${xml(a.carregador)}</string>
    <string>agente</string>
    <string>iniciar</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><false/>
  <key>AbandonProcessGroup</key><true/>
  <key>StandardOutPath</key><string>${xml(a.logs)}/launchd.log</string>
  <key>StandardErrorPath</key><string>${xml(a.logs)}/launchd.log</string>
</dict>
</plist>
`
}

/** Texto entre aspas para o AppleScript. */
const asTexto = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'

/**
 * O app que recebe os links no Mac. O macOS entrega o link por Apple Event (não pela linha de comando),
 * então ele é um applet do AppleScript (osacompile, que vem no sistema) com "on open location".
 * Fica dentro da pasta do agente, fora do Launchpad, e sai junto com ela.
 */
export function appleScriptLinkMac(node: string, carregador: string): string[] {
  const base = `quoted form of ${asTexto(node)} & " " & quoted form of ${asTexto(carregador)}`
  return [
    'on open location linkUrl',
    `  do shell script ${base} & " link " & quoted form of linkUrl & " > /dev/null 2>&1 &"`,
    'end open location',
    'on run',
    `  do shell script ${base} & " abrir > /dev/null 2>&1 &"`,
    'end run',
  ]
}

/** Comandos do PlistBuddy que dão ao applet o id próprio, o esquema specialist-agent e escondem o ícone do Dock. */
export const plistLinkMac = (): string[] => [
  'Delete :CFBundleIdentifier',
  `Add :CFBundleIdentifier string ${ID_APP_LINK_MAC}`,
  'Delete :LSUIElement',
  'Add :LSUIElement bool true',
  'Delete :CFBundleURLTypes',
  'Add :CFBundleURLTypes array',
  'Add :CFBundleURLTypes:0 dict',
  `Add :CFBundleURLTypes:0:CFBundleURLName string ${ID_APP_LINK_MAC}`,
  'Add :CFBundleURLTypes:0:CFBundleURLSchemes array',
  `Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string ${PROTOCOLO}`,
]

// ---------- Linux e o comando no Mac ----------

/** Exec= de um .desktop: argumentos entre aspas, com \\ " ` $ escapados e % dobrado (especificação do freedesktop:
 *  um % solto vira código de campo, como %u ou %f). */
const execDesktop = (args: string[]) => args.map((a) => '"' + a.replace(/[\\"`$]/g, (m) => '\\' + m).replace(/%/g, '%%') + '"').join(' ')

export function desktopAbrirLinux(a: Pick<Alvo, 'node' | 'carregador'>, icone: string): string {
  return `[Desktop Entry]
Type=Application
Name=${NOME}
Comment=Gerenciador de pacotes de IA para o Claude Code
Comment[en]=AI package manager for Claude Code
Exec=${execDesktop([a.node, a.carregador, 'abrir'])}
Icon=${icone}
Terminal=false
Categories=Development;Utility;
StartupNotify=false
`
}

export function desktopInicioLinux(a: Pick<Alvo, 'node' | 'carregador'>): string {
  return `[Desktop Entry]
Type=Application
Name=${NOME} (agente)
Comment=Liga o agente do Specialist Agent ao entrar na sessão
Exec=${execDesktop([a.node, a.carregador, 'agente', 'iniciar', '--fundo'])}
Terminal=false
NoDisplay=true
X-GNOME-Autostart-enabled=true
`
}

/** Recebe os links specialist-agent:// (x-scheme-handler). %u fica sem aspas, como pede a especificação. */
export function desktopLinkLinux(a: Pick<Alvo, 'node' | 'carregador'>): string {
  return `[Desktop Entry]
Type=Application
Name=${NOME} (links)
Comment=Abre os links specialist-agent:// do site no gerenciador
Exec=${execDesktop([a.node, a.carregador, 'link'])} %u
Terminal=false
NoDisplay=true
MimeType=${MIME_PROTOCOLO};
`
}

/** Tira o specialist-agent do mimeapps.list (o xdg-mime grava lá o padrão do esquema). */
export function semProtocoloMimeapps(texto: string): string {
  return texto
    .split('\n')
    .filter((l) => !l.trim().startsWith(MIME_PROTOCOLO + '='))
    .join('\n')
}

export const comandoUnix = (node: string, carregador: string) => `#!/bin/sh\nexec ${sh(node)} ${sh(carregador)} "$@"\n`

/** O texto é o comando que o agente gera (aponta para o carregador dele)? Só esse arquivo o agente regrava ou apaga. */
export const ehComandoUnixNosso = (texto: string, carregador: string) => texto.startsWith('#!/bin/sh\nexec ') && texto.endsWith(` ${sh(carregador)} "$@"\n`)
