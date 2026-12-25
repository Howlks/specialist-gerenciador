// Shortcuts, autostart and the terminal command, on each system. Everything in the user's account, without administrator.
// Windows: Start menu, desktop, Startup folder and the entry in Settings > Apps.
// Mac: the "Specialist Agent" app in ~/Applications (opens from Launchpad and Spotlight) and a LaunchAgent.
// Linux: the entry in the applications menu and the session autostart (XDG).
// On all three: the site's specialist-agent:// links, registered for the user only and removed on uninstall.
import { psText } from '@specialist-agent/manager/agent/system'
import { say as tx } from '../lang.ts'

export const NAME = 'Specialist Agent'
const EDITOR = 'Herbert Vicente Cotta Julio'
export const MAC_LABEL = 'br.com.specialistagent.agente'
const WINDOWS_KEY = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent'
const PROTOCOL = 'specialist-agent'
/** Only in the user's account (HKCU\Software\Classes), never for the whole computer (HKLM). */
export const WINDOWS_PROTOCOL_KEY = `HKCU:\\Software\\Classes\\${PROTOCOL}`
const ID_APP_LINK_MAC = 'br.com.specialistagent.link'
export const DESKTOP_LINK_LINUX = 'specialist-agent-link.desktop'
export const PROTOCOL_MIME = `x-scheme-handler/${PROTOCOL}`

export interface Target {
  node: string
  launcher: string
  version: string
  agentDir: string
  bin: string
  logs: string
  autoStart: boolean
  desktop: boolean
  /** Registers the specialist-agent:// links (default: yes). */
  protocol?: boolean
}

// ---------- Windows ----------

const asciiOnly = (s: string) => /^[\x20-\x7e]*$/.test(s)

/**
 * Terminal command (specialist-agent.cmd). cmd.exe reads the .cmd in the console code page, and a path with an
 * accent (C:\Users\João) written in UTF-8 would turn into garbage. So the path inside the home folder goes as
 * %USERPROFILE%, which cmd.exe expands on the spot. If a non-ASCII letter still remains (folder outside the profile), the console
 * switches to UTF-8 only while the command runs and goes back to the previous page. In both forms, delayed expansion
 * stays off inside the .cmd, so a ! in the path arrives intact.
 */
export function windowsCommand(node: string, loader: string, profile?: string): string {
  const base = profile?.replace(/[\\/]+$/, '')
  // A % in the .cmd text would open a variable: doubled, it counts as a letter.
  const literal = (s: string) => s.replace(/%/g, '%%')
  const filePath = (p: string) => (base && p.toLowerCase().startsWith(base.toLowerCase() + '\\') ? '%USERPROFILE%' + literal(p.slice(base.length)) : literal(p))
  const line = `"${filePath(node)}" "${filePath(loader)}" %*`
  // With delayed expansion on (cmd /v:on, or through the registry), cmd would eat a ! in the path: the .cmd turns it off.
  const beginning = ['@echo off', 'setlocal DisableDelayedExpansion']
  if (asciiOnly(line)) return [...beginning, line, ''].join('\r\n')
  return [...beginning, `for /f "tokens=2 delims=:." %%a in ('chcp') do set "SA_CODEPAGE=%%a"`, 'chcp 65001 >nul', line, 'set "SA_EXIT=%errorlevel%"', 'if defined SA_CODEPAGE chcp %SA_CODEPAGE% >nul', 'exit /b %SA_EXIT%', ''].join('\r\n')
}

/** The configure script writes this line when it changed the user's PATH and saved the previous value in the backup. */
export const PATH_CHANGED_MARK = 'PATH-MUDOU'
/** And this one when it changed a PATH that was missing or empty: there was no previous value, and the backup was not written. */
export const PATH_CHANGED_NO_COPY_MARK = 'PATH-MUDOU-SEM-COPIA'
const ENVIRONMENT_KEY = 'Environment'
const THIS_BIN = "($_ -and ([Environment]::ExpandEnvironmentVariables($_).TrimEnd('\\') -ieq $bin.TrimEnd('\\')))"
const NO_EXPAND = '[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames'
// Writing through the registry does not notify open programs; deleting a variable that does not exist notifies (WM_SETTINGCHANGE) and changes nothing.
const WARN_ENVIRONMENT = "[Environment]::SetEnvironmentVariable('SPECIALIST_AGENT_AVISO', $null, 'User')"
/** The notification opens the user's real environment: with a test key, it does not go into the script. */
const warnEnvironment = (key: string, indent: string) => (key === ENVIRONMENT_KEY ? [indent + WARN_ENVIRONMENT] : [])

/**
 * The command folder in the user's PATH. Reads and writes the raw registry value, with the type it already has: entries like
 * %USERPROFILE%\bin keep the variable. Before changing, saves the previous value in `copia` and says PATH-MUDOU.
 * With PATH missing or empty there is nothing to save: the backup from a previous installation goes away and the marker is
 * PATH-MUDOU-SEM-COPIA. `key` only changes in tests, so the real environment is not touched.
 */
export function windowsPathLines(bin: string, copy: string, key = ENVIRONMENT_KEY): string[] {
  return [
    '# The terminal command: the bin folder in the user PATH, keeping the type and the variables of the earlier value',
    `$bin = ${psText(bin)}`,
    `$amb = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey(${psText(key)})`,
    `$p = [string]$amb.GetValue('Path', '', ${NO_EXPAND})`,
    `if (-not (($p -split ';') | Where-Object { ${THIS_BIN} })) {`,
    "  $tipo = if ($amb.GetValueNames() -contains 'Path') { $amb.GetValueKind('Path') } else { [Microsoft.Win32.RegistryValueKind]::ExpandString }",
    `  if ($p) { [IO.File]::WriteAllText(${psText(copy)}, $p, (New-Object Text.UTF8Encoding $false)) } else { Remove-Item -LiteralPath ${psText(copy)} -Force -ErrorAction SilentlyContinue }`,
    "  $amb.SetValue('Path', ((@($p.TrimEnd(';'), $bin) | Where-Object { $_ }) -join ';'), $tipo)",
    ...warnEnvironment(key, '  '),
    `  if ($p) { [Console]::Out.WriteLine(${psText(PATH_CHANGED_MARK)}) } else { [Console]::Out.WriteLine(${psText(PATH_CHANGED_NO_COPY_MARK)}) }`,
    '}',
    '$amb.Close()',
  ]
}

/** Removes the command folder from the user's PATH. Without it there, the value is not rewritten. */
export function windowsRemovePathLines(bin: string, key = ENVIRONMENT_KEY): string[] {
  return [
    `$bin = ${psText(bin)}`,
    `$amb = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey(${psText(key)}, $true)`,
    "if ($amb -and ($amb.GetValueNames() -contains 'Path')) {",
    `  $p = [string]$amb.GetValue('Path', '', ${NO_EXPAND})`,
    "  $partes = @($p -split ';')",
    `  $fica = @($partes | Where-Object { -not ${THIS_BIN} })`,
    '  if ($fica.Count -ne $partes.Count) {',
    "    if (($fica -join ';')) { $amb.SetValue('Path', ($fica -join ';'), $amb.GetValueKind('Path')) } else { $amb.DeleteValue('Path', $false) }",
    ...warnEnvironment(key, '    '),
    '  }',
    '}',
    'if ($amb) { $amb.Close() }',
  ]
}

/** The Windows special folders that get a shortcut: Start menu, desktop and Startup. */
export type WindowsFolder = 'Programs' | 'Desktop' | 'Startup'
export const WINDOWS_FOLDERS: WindowsFolder[] = ['Programs', 'Desktop', 'Startup']
/** Only tests pass this: the three folders as text, in place of the user's real folders. Empty means a missing folder. */
export type WindowsFolders = Record<WindowsFolder, string>
/** The scripts write "SEM-PASTA <nome>" when the special folder does not exist and the shortcut there was skipped. */
export const NO_FOLDER_MARK = 'SEM-PASTA'
const OPEN_SHORTCUT = NAME
const AUTOSTART_SHORTCUT = `${NAME} (agente)`

/**
 * `PastaDe` returns the special folder, or empty when it does not exist (desktop redirected to a place that
 * went offline, for example). `ArquivoDoAtalho` returns the .lnk path; without the folder, it writes SEM-PASTA and returns nothing.
 */
function folderLinesOf(folders?: WindowsFolders): string[] {
  return [
    ...(folders ? [`$pastas = @{ ${WINDOWS_FOLDERS.map((p) => `${p} = ${psText(folders[p])}`).join('; ')} }`, 'function PastaDe($nome) { $pastas[$nome] }'] : ['function PastaDe($nome) { [Environment]::GetFolderPath($nome) }']),
    'function ArquivoDoAtalho($pasta, $nome) {',
    '  $d = PastaDe $pasta',
    `  if ($d) { Join-Path $d ($nome + '.lnk') } else { [Console]::Out.WriteLine(${psText(NO_FOLDER_MARK + ' ')} + $pasta) }`,
    '}',
  ]
}

/**
 * `DoAgente` says whether a .lnk is the agent's: a file whose arguments carry the loader path (case-insensitive). The node
 * path is not compared, because it can change between versions, while the loader stays put. A shortcut with the same name
 * that points elsewhere is the user's: it is neither removed nor counted as a leftover.
 */
function ownShortcutLines(loader: string): string[] {
  return [
    'function DoAgente($arquivo) {',
    '  if (-not (Test-Path -LiteralPath $arquivo -PathType Leaf)) { return $false }',
    '  try { $l = (New-Object -ComObject WScript.Shell).CreateShortcut($arquivo) } catch { return $false }',
    `  return ([string]$l.Arguments).IndexOf(${psText(loader)}, [StringComparison]::OrdinalIgnoreCase) -ge 0`,
    '}',
  ]
}

/**
 * Creates the configure shortcuts. Without the requested shortcut (--no-desktop, --no-autostart), what a previous configuration
 * created goes away. A missing special folder does not stop the script: the shortcut there is skipped, with the SEM-PASTA line.
 */
export function windowsShortcutLines(a: Pick<Target, 'node' | 'launcher' | 'autoStart' | 'desktop'> & { icon: string }, folders?: WindowsFolders): string[] {
  const arg = (...parts: string[]) => psText(`"${a.launcher}" ${parts.join(' ')}`)
  const create = (folder: WindowsFolder, name: string, argumentList: string) => `Atalho ${psText(folder)} ${psText(name)} ${argumentList}`
  const takeOut = (folder: WindowsFolder, name: string) => `SemAtalho ${psText(folder)} ${psText(name)}`
  return [
    '$ws = New-Object -ComObject WScript.Shell',
    ...folderLinesOf(folders),
    ...ownShortcutLines(a.launcher),
    'function Atalho($pasta, $nome, $argumentos) {',
    '  $arquivo = ArquivoDoAtalho $pasta $nome',
    '  if (-not $arquivo) { return }',
    '  $s = $ws.CreateShortcut($arquivo)',
    `  $s.TargetPath = ${psText(a.node)}`,
    '  $s.Arguments = $argumentos',
    `  $s.IconLocation = ${psText(a.icon)}`,
    '  $s.WorkingDirectory = $env:USERPROFILE',
    '  $s.WindowStyle = 7',
    `  $s.Description = ${psText(tx('Gerenciador de pacotes de IA para o Claude Code', 'AI package manager for Claude Code'))}`,
    '  $s.Save()',
    '}',
    'function SemAtalho($pasta, $nome) {',
    '  $arquivo = ArquivoDoAtalho $pasta $nome',
    '  if ($arquivo -and (DoAgente $arquivo)) { Remove-Item -LiteralPath $arquivo -ErrorAction SilentlyContinue }',
    '}',
    create('Programs', OPEN_SHORTCUT, arg('open')),
    a.desktop ? create('Desktop', OPEN_SHORTCUT, arg('open')) : takeOut('Desktop', OPEN_SHORTCUT),
    a.autoStart ? create('Startup', AUTOSTART_SHORTCUT, arg('agent', 'start', '--background')) : takeOut('Startup', AUTOSTART_SHORTCUT),
  ]
}

/**
 * Removes the shortcuts on remove. The $atalhos list (which the leftover check uses) is built one by one: a missing special
 * folder stays out of it, with the SEM-PASTA line, instead of breaking the whole list. Only the agent's shortcuts go in
 * (`DoAgente`, by the loader path): one with the same name that points elsewhere stays, and is not a leftover.
 */
export function windowsRemoveShortcutLines(loader: string, folders?: WindowsFolders): string[] {
  const shortcuts: [WindowsFolder, string][] = [['Programs', OPEN_SHORTCUT], ['Desktop', OPEN_SHORTCUT], ['Startup', AUTOSTART_SHORTCUT]]
  return [
    ...folderLinesOf(folders),
    ...ownShortcutLines(loader),
    '$atalhos = @()',
    ...shortcuts.map(([folder, name]) => `$atalhos += @(ArquivoDoAtalho ${psText(folder)} ${psText(name)} | Where-Object { DoAgente $_ })`),
    'foreach ($a in $atalhos) { Remove-Item -LiteralPath $a -Force }',
  ]
}

/**
 * The start of both scripts. Node reads PowerShell's output as UTF-8, and PowerShell 5.1 writes in the console code page
 * and sends the progress record as CLIXML to stderr: without these lines, a path with an accent arrives
 * garbled and the error message arrives buried in the CLIXML. With 'Stop', the error that stops the script comes out as plain text
 * on stderr and the script exits with 1.
 */
export function windowsHeader(preference: 'Stop' | 'SilentlyContinue'): string[] {
  return [
    "$ProgressPreference = 'SilentlyContinue'",
    '[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false',
    `$ErrorActionPreference = '${preference}'`,
    ...(preference === 'Stop' ? ['trap { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }'] : []),
  ]
}

export function windowsSetupScript(a: Target & { icon: string; sizeKb: number; pathCopy?: string }): string {
  return [
    ...windowsHeader('Stop'),
    ...windowsShortcutLines(a),
    '# Uninstall in Settings > Apps, for this user only',
    `$k = ${psText(WINDOWS_KEY)}`,
    'New-Item -Path $k -Force | Out-Null',
    `Set-ItemProperty -Path $k -Name DisplayName -Value ${psText(NAME)}`,
    `Set-ItemProperty -Path $k -Name DisplayVersion -Value ${psText(a.version)}`,
    `Set-ItemProperty -Path $k -Name Publisher -Value ${psText(EDITOR)}`,
    `Set-ItemProperty -Path $k -Name DisplayIcon -Value ${psText(a.icon)}`,
    `Set-ItemProperty -Path $k -Name InstallLocation -Value ${psText(a.agentDir)}`,
    `Set-ItemProperty -Path $k -Name UninstallString -Value ${psText(`"${a.node}" "${a.launcher}" agent uninstall`)}`,
    `Set-ItemProperty -Path $k -Name QuietUninstallString -Value ${psText(`"${a.node}" "${a.launcher}" agent uninstall`)}`,
    `Set-ItemProperty -Path $k -Name URLInfoAbout -Value 'https://specialistagent.com.br'`,
    'Set-ItemProperty -Path $k -Name NoModify -Value 1 -Type DWord',
    'Set-ItemProperty -Path $k -Name NoRepair -Value 1 -Type DWord',
    `Set-ItemProperty -Path $k -Name EstimatedSize -Value ${Math.max(1, Math.round(a.sizeKb))} -Type DWord`,
    ...(a.protocol === false ? windowsRemoveProtocolLines() : windowsProtocolLines(a.node, a.launcher, a.icon)),
    ...windowsPathLines(a.bin, a.pathCopy ?? `${a.agentDir}\\path-before.txt`),
  ].join('\n')
}

/** The specialist-agent:// link opens "node start.mjs link <link>". The "%1" goes in quotes and the link command refuses leftovers. */
export const windowsProtocolCommand = (node: string, loader: string) => `"${node}" "${loader}" link "%1"`

function windowsProtocolLines(node: string, loader: string, icon: string): string[] {
  return [
    '# The specialist-agent:// links of the site, for this user only',
    `$u = ${psText(WINDOWS_PROTOCOL_KEY)}`,
    'New-Item -Path "$u\\shell\\open\\command" -Force | Out-Null',
    'New-Item -Path "$u\\DefaultIcon" -Force | Out-Null',
    `Set-Item -Path $u -Value ${psText(`URL:${NAME}`)}`,
    "Set-ItemProperty -Path $u -Name 'URL Protocol' -Value ''",
    `Set-Item -Path "$u\\DefaultIcon" -Value ${psText(icon)}`,
    `Set-Item -Path "$u\\shell\\open\\command" -Value ${psText(windowsProtocolCommand(node, loader))}`,
  ]
}

const windowsRemoveProtocolLines = () => [`Remove-Item -Path ${psText(WINDOWS_PROTOCOL_KEY)} -Recurse -Force -ErrorAction SilentlyContinue`]

/**
 * Removes shortcuts, protocol, the entry in Apps and the PATH. At the end checks what stayed: writes one line for each
 * leftover and exits with 1, so remove does not delete the folders and say "removido" with leftovers pointing to them.
 * A missing special folder is not a leftover: the script writes SEM-PASTA and, with nothing else left, exits with 0.
 */
export function windowsRemoveScript(bin: string, loader: string, environmentKey = 'Environment'): string {
  return [
    ...windowsHeader('SilentlyContinue'),
    ...windowsRemoveProtocolLines(),
    ...windowsRemoveShortcutLines(loader),
    `Remove-Item -Path ${psText(WINDOWS_KEY)} -Recurse -Force`,
    ...windowsRemovePathLines(bin, environmentKey),
    ...windowsLeftoverLines([WINDOWS_KEY, WINDOWS_PROTOCOL_KEY], environmentKey),
  ].join('\n')
}

/**
 * The end of the remove script: one line for each shortcut in $atalhos and each key that still exists, and PATH if the folder
 * $bin is still in it. With any leftover, exits with 1.
 */
export function windowsLeftoverLines(keys: string[], environmentKey = 'Environment'): string[] {
  return [
    '$sobras = @($atalhos | Where-Object { Test-Path -LiteralPath $_ })',
    `foreach ($k in @(${keys.map(psText).join(', ')})) { if (Test-Path -Path $k) { $sobras += $k } }`,
    `$amb = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey(${psText(environmentKey)})`,
    `if ($amb) { if ((([string]$amb.GetValue('Path', '', ${NO_EXPAND})) -split ';') | Where-Object { ${THIS_BIN} }) { $sobras += 'PATH' }; $amb.Close() }`,
    'if ($sobras.Count) { $sobras | ForEach-Object { [Console]::Out.WriteLine($_) }; exit 1 }',
  ]
}

// ---------- Mac ----------

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const sh = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'"

/** Info.plist of the app that opens the manager (LSUIElement: it does not keep bouncing in the Dock while it opens). */
export function infoPlistMac(version: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${NAME}</string>
  <key>CFBundleDisplayName</key><string>${NAME}</string>
  <key>CFBundleIdentifier</key><string>br.com.specialistagent.abrir</string>
  <key>CFBundleVersion</key><string>${xml(version)}</string>
  <key>CFBundleShortVersionString</key><string>${xml(version)}</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>specialist-agent</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>LSUIElement</key><true/>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
`
}

export const macExecutable = (node: string, loader: string) => `#!/bin/sh\n# Abre o gerenciador do Specialist Agent (liga o agente se precisar).\nexec ${sh(node)} ${sh(loader)} open "$@"\n`

/** LaunchAgent: starts the agent on login. AbandonProcessGroup lets the update restart the agent. */
export function launchAgentMac(a: Pick<Target, 'node' | 'launcher' | 'logs'>): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${MAC_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(a.node)}</string>
    <string>${xml(a.launcher)}</string>
    <string>agent</string>
    <string>start</string>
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
const asText = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"'

/**
 * The app that receives the links on Mac. macOS delivers the link by Apple Event (not on the command line),
 * so it is an AppleScript applet (osacompile, which comes with the system) with "on open location".
 * It lives inside the agent folder, outside Launchpad, and goes away with it.
 */
export function appleScriptLinkMac(node: string, loader: string): string[] {
  const base = `quoted form of ${asText(node)} & " " & quoted form of ${asText(loader)}`
  return [
    'on open location linkUrl',
    `  do shell script ${base} & " link " & quoted form of linkUrl & " > /dev/null 2>&1 &"`,
    'end open location',
    'on run',
    `  do shell script ${base} & " open > /dev/null 2>&1 &"`,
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
  `Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string ${PROTOCOL}`,
]

// ---------- Linux and the command on Mac ----------

/** Exec= of a .desktop: arguments in quotes, with \\ " ` $ escaped and % doubled (freedesktop specification:
 *  a lone % becomes a field code, like %u or %f). */
const execDesktop = (args: string[]) => args.map((a) => '"' + a.replace(/[\\"`$]/g, (m) => '\\' + m).replace(/%/g, '%%') + '"').join(' ')

export function desktopOpenLinux(a: Pick<Target, 'node' | 'launcher'>, icon: string): string {
  return `[Desktop Entry]
Type=Application
Name=${NAME}
Comment=Gerenciador de pacotes de IA para o Claude Code
Comment[en]=AI package manager for Claude Code
Exec=${execDesktop([a.node, a.launcher, 'open'])}
Icon=${icon}
Terminal=false
Categories=Development;Utility;
StartupNotify=false
`
}

export function desktopAutostartLinux(a: Pick<Target, 'node' | 'launcher'>): string {
  return `[Desktop Entry]
Type=Application
Name=${NAME} (agente)
Name[en]=${NAME} (agent)
Comment=Liga o agente do Specialist Agent ao entrar na sessão
Comment[en]=Starts the Specialist Agent agent when you sign in
Exec=${execDesktop([a.node, a.launcher, 'agent', 'start', '--background'])}
Terminal=false
NoDisplay=true
X-GNOME-Autostart-enabled=true
`
}

/** Receives the specialist-agent:// links (x-scheme-handler). %u stays unquoted, as the specification asks. */
export function desktopLinkLinux(a: Pick<Target, 'node' | 'launcher'>): string {
  return `[Desktop Entry]
Type=Application
Name=${NAME} (links)
Comment=Abre os links specialist-agent:// do site no gerenciador
Comment[en]=Opens the site's specialist-agent:// links in the manager
Exec=${execDesktop([a.node, a.launcher, 'link'])} %u
Terminal=false
NoDisplay=true
MimeType=${PROTOCOL_MIME};
`
}

/** Removes specialist-agent from mimeapps.list (xdg-mime writes the scheme default there). */
export function noProtocolMimeapps(text: string): string {
  return text
    .split('\n')
    .filter((l) => !l.trim().startsWith(PROTOCOL_MIME + '='))
    .join('\n')
}

export const unixCommand = (node: string, loader: string) => `#!/bin/sh\nexec ${sh(node)} ${sh(loader)} "$@"\n`

/** Is the text the command the agent generates (pointing to its loader)? Only that file is rewritten or deleted by the agent. */
export const isOurUnixCommand = (text: string, loader: string) => text.startsWith('#!/bin/sh\nexec ') && text.endsWith(` ${sh(loader)} "$@"\n`)
