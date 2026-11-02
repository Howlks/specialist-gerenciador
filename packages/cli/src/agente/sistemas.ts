// Atalhos, início automático e o comando no terminal, em cada sistema. Tudo na conta do usuário, sem administrador.
// Windows: menu Iniciar, área de trabalho, pasta Inicializar e a entrada em Configurações > Aplicativos.
// Mac: o app "Specialist Agent" em ~/Applications (abre pelo Launchpad e pelo Spotlight) e um LaunchAgent.
// Linux: a entrada no menu de aplicativos e o início automático da sessão (XDG).
import { psTexto } from '@specialist-agent/gerenciador/agente/sistema'

export const NOME = 'Specialist Agent'
export const EDITOR = 'Herbert Vicente Cotta Julio'
export const ROTULO_MAC = 'br.com.specialistagent.agente'
export const CHAVE_WINDOWS = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SpecialistAgent'

export interface Alvo {
  node: string
  carregador: string
  versao: string
  agenteDir: string
  bin: string
  logs: string
  inicioAutomatico: boolean
  areaDeTrabalho: boolean
}

// ---------- Windows ----------

/** Comando no terminal (specialist-agent.cmd). */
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
    '# O comando no terminal: a pasta bin no PATH do usuário',
    `$bin = ${psTexto(a.bin)}`,
    "$p = [Environment]::GetEnvironmentVariable('Path', 'User')",
    "if (-not (($p -split ';') | Where-Object { $_ -ieq $bin })) { [Environment]::SetEnvironmentVariable('Path', ((@($p, $bin) | Where-Object { $_ }) -join ';'), 'User') }",
  ]
    .filter(Boolean)
    .join('\n')
}

export function scriptRemoverWindows(bin: string): string {
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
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

// ---------- Linux e o comando no Mac ----------

/** Exec= de um .desktop: argumentos entre aspas, com \\ " ` $ escapados (especificação do freedesktop). */
const execDesktop = (args: string[]) => args.map((a) => '"' + a.replace(/[\\"`$]/g, (m) => '\\' + m) + '"').join(' ')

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

export const comandoUnix = (node: string, carregador: string) => `#!/bin/sh\nexec ${sh(node)} ${sh(carregador)} "$@"\n`
