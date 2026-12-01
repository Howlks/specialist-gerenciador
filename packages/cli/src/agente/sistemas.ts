// Shortcuts, autostart and the terminal command, on each system. Everything in the user's account, without administrator.
// Windows: Start menu, desktop, Startup folder and the entry in Settings > Apps.
// Mac: the "Specialist Agent" app in ~/Applications (opens from Launchpad and Spotlight) and a LaunchAgent.
// Linux: the entry in the applications menu and the session autostart (XDG).
// On all three: the site's specialist-agent:// links, registered for the user only and removed on uninstall.
import { psTexto } from '@specialist-agent/gerenciador/agente/sistema'

export const NOME = 'Specialist Agent'
const EDITOR = 'Herbert Vicente Cotta Julio'
export const ROTULO_MAC = 'br.com.specialistagent.agente'
const CHAVE_WINDOWS = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent'
const PROTOCOLO = 'specialist-agent'
/** Only in the user's account (HKCU\Software\Classes), never for the whole computer (HKLM). */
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
  /** Registers the specialist-agent:// links (default: yes). */
  protocolo?: boolean
}

// ---------- Windows ----------

const soAscii = (s: string) => /^[\x20-\x7e]*$/.test(s)

/**
 * Terminal command (specialist-agent.cmd). cmd.exe reads the .cmd in the console code page, and a path with an
 * accent (C:\Users\João) written in UTF-8 would turn into garbage. So the path inside the home folder goes as
 * %USERPROFILE%, which cmd.exe expands on the spot. If a non-ASCII letter still remains (folder outside the profile), the console
 * switches to UTF-8 only while the command runs and goes back to the previous page. In both forms, delayed expansion
 * stays off inside the .cmd, so a ! in the path arrives intact.
 */
export function comandoWindows(node: string, carregador: string, perfil?: string): string {
  const base = perfil?.replace(/[\\/]+$/, '')
  // A % in the .cmd text would open a variable: doubled, it counts as a letter.
  const literal = (s: string) => s.replace(/%/g, '%%')
  const caminho = (p: string) => (base && p.toLowerCase().startsWith(base.toLowerCase() + '\\') ? '%USERPROFILE%' + literal(p.slice(base.length)) : literal(p))
  const linha = `"${caminho(node)}" "${caminho(carregador)}" %*`
  // With delayed expansion on (cmd /v:on, or through the registry), cmd would eat a ! in the path: the .cmd turns it off.
  const comeco = ['@echo off', 'setlocal DisableDelayedExpansion']
  if (soAscii(linha)) return [...comeco, linha, ''].join('\r\n')
  return [...comeco, `for /f "tokens=2 delims=:." %%a in ('chcp') do set "SA_PAGINA=%%a"`, 'chcp 65001 >nul', linha, 'set "SA_SAIDA=%errorlevel%"', 'if defined SA_PAGINA chcp %SA_PAGINA% >nul', 'exit /b %SA_SAIDA%', ''].join('\r\n')
}

/** The configure script writes this line when it changed the user's PATH and saved the previous value in the backup. */
export const MARCA_PATH_MUDOU = 'PATH-MUDOU'
/** And this one when it changed a PATH that was missing or empty: there was no previous value, and the backup was not written. */
export const MARCA_PATH_MUDOU_SEM_COPIA = 'PATH-MUDOU-SEM-COPIA'
const CHAVE_AMBIENTE = 'Environment'
const DESTE_BIN = "($_ -and ([Environment]::ExpandEnvironmentVariables($_).TrimEnd('\\') -ieq $bin.TrimEnd('\\')))"
const SEM_EXPANDIR = '[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames'
// Writing through the registry does not notify open programs; deleting a variable that does not exist notifies (WM_SETTINGCHANGE) and changes nothing.
const AVISAR_AMBIENTE = "[Environment]::SetEnvironmentVariable('SPECIALIST_AGENT_AVISO', $null, 'User')"
/** The notification opens the user's real environment: with a test key, it does not go into the script. */
const avisarAmbiente = (chave: string, recuo: string) => (chave === CHAVE_AMBIENTE ? [recuo + AVISAR_AMBIENTE] : [])

/**
 * The command folder in the user's PATH. Reads and writes the raw registry value, with the type it already has: entries like
 * %USERPROFILE%\bin keep the variable. Before changing, saves the previous value in `copia` and says PATH-MUDOU.
 * With PATH missing or empty there is nothing to save: the backup from a previous installation goes away and the marker is
 * PATH-MUDOU-SEM-COPIA. `chave` only changes in tests, so the real environment is not touched.
 */
export function linhasPathWindows(bin: string, copia: string, chave = CHAVE_AMBIENTE): string[] {
  return [
    '# O comando no terminal: a pasta bin no PATH do usuário, sem perder o tipo nem as variáveis do valor de antes',
    `$bin = ${psTexto(bin)}`,
    `$amb = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey(${psTexto(chave)})`,
    `$p = [string]$amb.GetValue('Path', '', ${SEM_EXPANDIR})`,
    `if (-not (($p -split ';') | Where-Object { ${DESTE_BIN} })) {`,
    "  $tipo = if ($amb.GetValueNames() -contains 'Path') { $amb.GetValueKind('Path') } else { [Microsoft.Win32.RegistryValueKind]::ExpandString }",
    `  if ($p) { [IO.File]::WriteAllText(${psTexto(copia)}, $p, (New-Object Text.UTF8Encoding $false)) } else { Remove-Item -LiteralPath ${psTexto(copia)} -Force -ErrorAction SilentlyContinue }`,
    "  $amb.SetValue('Path', ((@($p.TrimEnd(';'), $bin) | Where-Object { $_ }) -join ';'), $tipo)",
    ...avisarAmbiente(chave, '  '),
    `  if ($p) { [Console]::Out.WriteLine(${psTexto(MARCA_PATH_MUDOU)}) } else { [Console]::Out.WriteLine(${psTexto(MARCA_PATH_MUDOU_SEM_COPIA)}) }`,
    '}',
    '$amb.Close()',
  ]
}

/** Removes the command folder from the user's PATH. Without it there, the value is not rewritten. */
export function linhasTirarPathWindows(bin: string, chave = CHAVE_AMBIENTE): string[] {
  return [
    `$bin = ${psTexto(bin)}`,
    `$amb = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey(${psTexto(chave)}, $true)`,
    "if ($amb -and ($amb.GetValueNames() -contains 'Path')) {",
    `  $p = [string]$amb.GetValue('Path', '', ${SEM_EXPANDIR})`,
    "  $partes = @($p -split ';')",
    `  $fica = @($partes | Where-Object { -not ${DESTE_BIN} })`,
    '  if ($fica.Count -ne $partes.Count) {',
    "    if (($fica -join ';')) { $amb.SetValue('Path', ($fica -join ';'), $amb.GetValueKind('Path')) } else { $amb.DeleteValue('Path', $false) }",
    ...avisarAmbiente(chave, '    '),
    '  }',
    '}',
    'if ($amb) { $amb.Close() }',
  ]
}

/** The Windows special folders that get a shortcut: Start menu, desktop and Startup. */
export type PastaWindows = 'Programs' | 'Desktop' | 'Startup'
export const PASTAS_WINDOWS: PastaWindows[] = ['Programs', 'Desktop', 'Startup']
/** Only tests pass this: the three folders as text, in place of the user's real folders. Empty means a missing folder. */
export type PastasWindows = Record<PastaWindows, string>
/** The scripts write "SEM-PASTA <nome>" when the special folder does not exist and the shortcut there was skipped. */
export const MARCA_SEM_PASTA = 'SEM-PASTA'
const ATALHO_ABRIR = NOME
const ATALHO_INICIO = `${NOME} (agente)`

/**
 * `PastaDe` returns the special folder, or empty when it does not exist (desktop redirected to a place that
 * went offline, for example). `ArquivoDoAtalho` returns the .lnk path; without the folder, it writes SEM-PASTA and returns nothing.
 */
function linhasPastaDe(pastas?: PastasWindows): string[] {
  return [
    ...(pastas ? [`$pastas = @{ ${PASTAS_WINDOWS.map((p) => `${p} = ${psTexto(pastas[p])}`).join('; ')} }`, 'function PastaDe($nome) { $pastas[$nome] }'] : ['function PastaDe($nome) { [Environment]::GetFolderPath($nome) }']),
    'function ArquivoDoAtalho($pasta, $nome) {',
    '  $d = PastaDe $pasta',
    `  if ($d) { Join-Path $d ($nome + '.lnk') } else { [Console]::Out.WriteLine(${psTexto(MARCA_SEM_PASTA + ' ')} + $pasta) }`,
    '}',
  ]
}

/**
 * Creates the configure shortcuts. Without the requested shortcut (--sem-atalho, --sem-inicio), what a previous configuration
 * created goes away. A missing special folder does not stop the script: the shortcut there is skipped, with the SEM-PASTA line.
 */
export function linhasAtalhosWindows(a: Pick<Alvo, 'node' | 'carregador' | 'inicioAutomatico' | 'areaDeTrabalho'> & { icone: string }, pastas?: PastasWindows): string[] {
  const arg = (...partes: string[]) => psTexto(`"${a.carregador}" ${partes.join(' ')}`)
  const criar = (pasta: PastaWindows, nome: string, argumentos: string) => `Atalho ${psTexto(pasta)} ${psTexto(nome)} ${argumentos}`
  const tirar = (pasta: PastaWindows, nome: string) => `SemAtalho ${psTexto(pasta)} ${psTexto(nome)}`
  return [
    '$ws = New-Object -ComObject WScript.Shell',
    ...linhasPastaDe(pastas),
    'function Atalho($pasta, $nome, $argumentos) {',
    '  $arquivo = ArquivoDoAtalho $pasta $nome',
    '  if (-not $arquivo) { return }',
    '  $s = $ws.CreateShortcut($arquivo)',
    `  $s.TargetPath = ${psTexto(a.node)}`,
    '  $s.Arguments = $argumentos',
    `  $s.IconLocation = ${psTexto(a.icone)}`,
    '  $s.WorkingDirectory = $env:USERPROFILE',
    '  $s.WindowStyle = 7',
    `  $s.Description = ${psTexto('Gerenciador de pacotes de IA para o Claude Code')}`,
    '  $s.Save()',
    '}',
    'function SemAtalho($pasta, $nome) {',
    '  $arquivo = ArquivoDoAtalho $pasta $nome',
    '  if ($arquivo) { Remove-Item -LiteralPath $arquivo -ErrorAction SilentlyContinue }',
    '}',
    criar('Programs', ATALHO_ABRIR, arg('abrir')),
    a.areaDeTrabalho ? criar('Desktop', ATALHO_ABRIR, arg('abrir')) : tirar('Desktop', ATALHO_ABRIR),
    a.inicioAutomatico ? criar('Startup', ATALHO_INICIO, arg('agente', 'iniciar', '--fundo')) : tirar('Startup', ATALHO_INICIO),
  ]
}

/**
 * Removes the shortcuts on remove. The $atalhos list (which the leftover check uses) is built one by one: a missing special
 * folder stays out of it, with the SEM-PASTA line, instead of breaking the whole list.
 */
export function linhasTirarAtalhosWindows(pastas?: PastasWindows): string[] {
  const atalhos: [PastaWindows, string][] = [['Programs', ATALHO_ABRIR], ['Desktop', ATALHO_ABRIR], ['Startup', ATALHO_INICIO]]
  return [
    ...linhasPastaDe(pastas),
    '$atalhos = @()',
    ...atalhos.map(([pasta, nome]) => `$atalhos += @(ArquivoDoAtalho ${psTexto(pasta)} ${psTexto(nome)})`),
    'foreach ($a in $atalhos) { Remove-Item -LiteralPath $a -Force }',
  ]
}

/**
 * The start of both scripts. Node reads PowerShell's output as UTF-8, and PowerShell 5.1 writes in the console code page
 * and sends the progress record as CLIXML to stderr: without these lines, a path with an accent arrives
 * garbled and the error message arrives buried in the CLIXML. With 'Stop', the error that stops the script comes out as plain text
 * on stderr and the script exits with 1.
 */
export function cabecalhoWindows(preferencia: 'Stop' | 'SilentlyContinue'): string[] {
  return [
    "$ProgressPreference = 'SilentlyContinue'",
    '[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false',
    `$ErrorActionPreference = '${preferencia}'`,
    ...(preferencia === 'Stop' ? ['trap { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }'] : []),
  ]
}

export function scriptConfigurarWindows(a: Alvo & { icone: string; tamanhoKb: number; copiaDoPath?: string }): string {
  return [
    ...cabecalhoWindows('Stop'),
    ...linhasAtalhosWindows(a),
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
    ...linhasPathWindows(a.bin, a.copiaDoPath ?? `${a.agenteDir}\\path-antes.txt`),
  ].join('\n')
}

/** The specialist-agent:// link opens "node iniciar.mjs link <link>". The "%1" goes in quotes and the link command refuses leftovers. */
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

/**
 * Removes shortcuts, protocol, the entry in Apps and the PATH. At the end checks what stayed: writes one line for each
 * leftover and exits with 1, so remove does not delete the folders and say "removido" with leftovers pointing to them.
 * A missing special folder is not a leftover: the script writes SEM-PASTA and, with nothing else left, exits with 0.
 */
export function scriptRemoverWindows(bin: string, chaveAmbiente = 'Environment'): string {
  return [
    ...cabecalhoWindows('SilentlyContinue'),
    ...linhasTirarProtocoloWindows(),
    ...linhasTirarAtalhosWindows(),
    `Remove-Item -Path ${psTexto(CHAVE_WINDOWS)} -Recurse -Force`,
    ...linhasTirarPathWindows(bin, chaveAmbiente),
    ...linhasSobrasWindows([CHAVE_WINDOWS, CHAVE_PROTOCOLO_WINDOWS], chaveAmbiente),
  ].join('\n')
}

/**
 * The end of the remove script: one line for each shortcut in $atalhos and each key that still exists, and PATH if the folder
 * $bin is still in it. With any leftover, exits with 1.
 */
export function linhasSobrasWindows(chaves: string[], chaveAmbiente = 'Environment'): string[] {
  return [
    '$sobras = @($atalhos | Where-Object { Test-Path -LiteralPath $_ })',
    `foreach ($k in @(${chaves.map(psTexto).join(', ')})) { if (Test-Path -Path $k) { $sobras += $k } }`,
    `$amb = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey(${psTexto(chaveAmbiente)})`,
    `if ($amb) { if ((([string]$amb.GetValue('Path', '', ${SEM_EXPANDIR})) -split ';') | Where-Object { ${DESTE_BIN} }) { $sobras += 'PATH' }; $amb.Close() }`,
    'if ($sobras.Count) { $sobras | ForEach-Object { [Console]::Out.WriteLine($_) }; exit 1 }',
  ]
}

// ---------- Mac ----------

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const sh = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'"

/** Info.plist of the app that opens the manager (LSUIElement: it does not keep bouncing in the Dock while it opens). */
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

/** LaunchAgent: starts the agent on login. AbandonProcessGroup lets the update restart the agent. */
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

/** Quoted text for AppleScript. */
const asTexto = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'

/**
 * The app that receives the links on Mac. macOS delivers the link by Apple Event (not on the command line),
 * so it is an AppleScript applet (osacompile, which comes with the system) with "on open location".
 * It lives inside the agent folder, outside Launchpad, and goes away with it.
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

/** PlistBuddy commands that give the applet its own id, the specialist-agent scheme, and hide the Dock icon. */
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

// ---------- Linux and the command on Mac ----------

/** Exec= of a .desktop: arguments in quotes, with \\ " ` $ escaped and % doubled (freedesktop specification:
 *  a lone % becomes a field code, like %u or %f). */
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

/** Receives the specialist-agent:// links (x-scheme-handler). %u stays unquoted, as the specification asks. */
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

/** Removes specialist-agent from mimeapps.list (xdg-mime writes the scheme default there). */
export function semProtocoloMimeapps(texto: string): string {
  return texto
    .split('\n')
    .filter((l) => !l.trim().startsWith(MIME_PROTOCOLO + '='))
    .join('\n')
}

export const comandoUnix = (node: string, carregador: string) => `#!/bin/sh\nexec ${sh(node)} ${sh(carregador)} "$@"\n`

/** Is the text the command the agent generates (pointing to its loader)? Only that file is rewritten or deleted by the agent. */
export const ehComandoUnixNosso = (texto: string, carregador: string) => texto.startsWith('#!/bin/sh\nexec ') && texto.endsWith(` ${sh(carregador)} "$@"\n`)
