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

const soAscii = (s: string) => /^[\x20-\x7e]*$/.test(s)

/**
 * Comando no terminal (specialist-agent.cmd). O cmd.exe lê o .cmd na página de código do console, e um caminho com
 * acento (C:\Users\João) gravado em UTF-8 viraria lixo. Por isso o caminho dentro da pasta do usuário vai como
 * %USERPROFILE%, que o cmd.exe troca na hora. Se ainda sobrar letra fora do ASCII (pasta fora do perfil), o console
 * passa para UTF-8 só enquanto o comando roda e volta para a página de antes. Nas duas formas, a expansão atrasada
 * fica desligada dentro do .cmd, para um ! do caminho chegar inteiro.
 */
export function comandoWindows(node: string, carregador: string, perfil?: string): string {
  const base = perfil?.replace(/[\\/]+$/, '')
  // Um % no texto do .cmd abriria uma variável: dobrado, vale como letra.
  const literal = (s: string) => s.replace(/%/g, '%%')
  const caminho = (p: string) => (base && p.toLowerCase().startsWith(base.toLowerCase() + '\\') ? '%USERPROFILE%' + literal(p.slice(base.length)) : literal(p))
  const linha = `"${caminho(node)}" "${caminho(carregador)}" %*`
  // Com a expansão atrasada ligada (cmd /v:on, ou pelo registro), o cmd comeria um ! do caminho: o .cmd a desliga.
  const comeco = ['@echo off', 'setlocal DisableDelayedExpansion']
  if (soAscii(linha)) return [...comeco, linha, ''].join('\r\n')
  return [...comeco, `for /f "tokens=2 delims=:." %%a in ('chcp') do set "SA_PAGINA=%%a"`, 'chcp 65001 >nul', linha, 'set "SA_SAIDA=%errorlevel%"', 'if defined SA_PAGINA chcp %SA_PAGINA% >nul', 'exit /b %SA_SAIDA%', ''].join('\r\n')
}

/** O script de configurar escreve esta linha quando mudou o PATH do usuário e guardou o valor de antes na cópia. */
export const MARCA_PATH_MUDOU = 'PATH-MUDOU'
/** E esta quando mudou o PATH que estava ausente ou vazio: não havia valor de antes, e a cópia não foi gravada. */
export const MARCA_PATH_MUDOU_SEM_COPIA = 'PATH-MUDOU-SEM-COPIA'
const CHAVE_AMBIENTE = 'Environment'
const DESTE_BIN = "($_ -and ([Environment]::ExpandEnvironmentVariables($_).TrimEnd('\\') -ieq $bin.TrimEnd('\\')))"
const SEM_EXPANDIR = '[Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames'
// Gravar pelo registro não avisa os programas abertos; apagar uma variável que não existe avisa (WM_SETTINGCHANGE) e não muda nada.
const AVISAR_AMBIENTE = "[Environment]::SetEnvironmentVariable('SPECIALIST_AGENT_AVISO', $null, 'User')"
/** O aviso abre o ambiente de verdade do usuário: com a chave de um teste, ele não entra no script. */
const avisarAmbiente = (chave: string, recuo: string) => (chave === CHAVE_AMBIENTE ? [recuo + AVISAR_AMBIENTE] : [])

/**
 * A pasta do comando no PATH do usuário. Lê e grava o valor cru do registro, com o tipo que ele já tem: entradas como
 * %USERPROFILE%\bin continuam com a variável. Antes de mudar, guarda o valor de antes em `copia` e diz PATH-MUDOU.
 * Com o PATH ausente ou vazio não há o que guardar: a cópia de uma instalação anterior sai e a marca é
 * PATH-MUDOU-SEM-COPIA. `chave` só muda nos testes, para não tocar no ambiente de verdade.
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

/** Tira a pasta do comando do PATH do usuário. Sem ela lá, o valor não é regravado. */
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

/** As pastas especiais do Windows que recebem atalho: menu Iniciar, área de trabalho e Inicializar. */
export type PastaWindows = 'Programs' | 'Desktop' | 'Startup'
export const PASTAS_WINDOWS: PastaWindows[] = ['Programs', 'Desktop', 'Startup']
/** Só os testes passam: as três pastas como texto, no lugar das pastas de verdade do usuário. Vazio é pasta ausente. */
export type PastasWindows = Record<PastaWindows, string>
/** Os scripts escrevem "SEM-PASTA <nome>" quando a pasta especial não existe e o atalho de lá foi pulado. */
export const MARCA_SEM_PASTA = 'SEM-PASTA'
const ATALHO_ABRIR = NOME
const ATALHO_INICIO = `${NOME} (agente)`

/**
 * `PastaDe` devolve a pasta especial, ou vazio quando ela não existe (área de trabalho redirecionada para um lugar que
 * saiu do ar, por exemplo). `ArquivoDoAtalho` devolve o caminho do .lnk; sem a pasta, escreve SEM-PASTA e não devolve nada.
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
 * Cria os atalhos do configurar. Sem o atalho pedido (--sem-atalho, --sem-inicio), o que uma configuração anterior
 * criou sai. Pasta especial ausente não para o script: o atalho de lá é pulado, com a linha SEM-PASTA.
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
 * Tira os atalhos no remover. A lista $atalhos (que a conferência de sobras usa) é montada um a um: pasta especial
 * ausente fica fora dela, com a linha SEM-PASTA, em vez de derrubar a lista inteira.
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
 * O começo dos dois scripts. O Node lê a saída do PowerShell como UTF-8, e o PowerShell 5.1 escreve na página de código
 * do console e manda o registro de progresso em CLIXML para o stderr: sem estas linhas, um caminho com acento chega
 * trocado e a mensagem de erro chega enterrada no CLIXML. Com 'Stop', o erro que para o script sai como texto simples
 * no stderr e o script termina com 1.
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

/**
 * Tira atalhos, protocolo, a entrada em Aplicativos e o PATH. No fim confere o que ficou: escreve uma linha para cada
 * sobra e sai com 1, para o remover não apagar as pastas e dizer "removido" com restos apontando para elas.
 * Pasta especial ausente não é sobra: o script escreve SEM-PASTA e, sem outra coisa que ficou, sai com 0.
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
 * O fim do script de remover: uma linha para cada atalho de $atalhos e cada chave que ainda existe, e PATH se a pasta
 * $bin continua nele. Com alguma sobra, sai com 1.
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
