# Specialist Agent installer for Windows (PowerShell 5.1 or newer).
#
#   irm https://specialistagent.com.br/install.ps1 | iex
#
# Installs into your home folder, without administrator:
#   - its own official Node.js from nodejs.org, in a folder for the agent only (the Node of the computer is never used);
#   - the agent, downloaded from the GitHub Releases and checked against the sha256 the site publishes;
#   - the shortcuts (Start menu and desktop), the autostart and the entry in Settings > Apps.
# The code is open: https://github.com/Howlks/specialist-gerenciador
# To uninstall: Settings > Apps > Specialist Agent, or specialist-agent agent uninstall
# (This file stays ASCII-only: the accents in the messages go as \uXXXX.)

# Returns $true only when everything was installed: every error shows its message and returns $false.
function Install-SpecialistAgent {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }

  $site = if ($env:SA_SITE) { $env:SA_SITE } else { 'https://specialistagent.com.br' }
  $raiz = Join-Path $env:USERPROFILE '.specialist-agent'
  $fuso = try { (Get-TimeZone).Id } catch { '' }
  $pt = ((Get-UICulture).Name -like 'pt*') -or ((Get-Culture).Name -like 'pt*') -or ($fuso -match 'E\. South America|Central Brazilian|SA Eastern|Tocantins|Bahia')
  # Only \uXXXX becomes a letter. [regex]::Unescape broke on paths like \logs and ate the backslash of \.specialist-agent.
  function Texto($p, $e) { if ($pt) { [regex]::Replace($p, '\\u([0-9a-fA-F]{4})', { param($m) [string][char][Convert]::ToInt32($m.Groups[1].Value, 16) }) } else { $e } }
  function Diga($p, $e) { Write-Host ('  ' + (Texto $p $e)) }
  function Erro($p, $e) { Write-Host ''; Write-Host ('  ' + (Texto $p $e)) -ForegroundColor Red; Write-Host '' }
  # Its own Node is kept while its version ('v24.1.0') is the one in the SHASUMS256.txt line of latest-v24.x.
  function NodeEmDia($atual, $linha) { ([string]$atual).Trim() -cmatch '\Av[0-9]+\.[0-9]+\.[0-9]+\z' -and [string]$linha -cmatch ' node-(v[0-9]+\.[0-9]+\.[0-9]+)-' -and ([string]$atual).Trim() -ceq $Matches[1] }
  # The version names the folder: x.y.z only and, when the package came from app.json, the version it announced.
  function VersaoValida($v, $esperada) { [string]$v -cmatch '\A[0-9]+\.[0-9]+\.[0-9]+\z' -and (-not $esperada -or [string]$v -ceq [string]$esperada) }

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('specialist-agent-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  try {
    Write-Host ''
    Diga 'Specialist Agent: instalando na sua pasta de usu\u00e1rio (sem administrador).' 'Specialist Agent: installing into your user folder (no administrator).'
    $arq = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'x64' }
    $carregador = Join-Path $raiz 'agent\start.mjs'

    # Node.js: always its own, the official one from nodejs.org in a folder for the agent only. The Node of the computer
    # is never used: it can move or go away (an uninstall, a version manager) and break the shortcuts, which keep its path.
    # Its own Node stays while its version is the current latest-v24.x; if nodejs.org does not answer, the current one stays.
    $nodeProprio = Join-Path $raiz 'node\node.exe'
    $atual = ''
    if (Test-Path -LiteralPath $nodeProprio) { try { $atual = [string](& $nodeProprio -v 2>$null) } catch { } }
    $base = 'https://nodejs.org/dist/latest-v24.x'
    $linha = $null
    try {
      $somas = [string](Invoke-RestMethod -Uri "$base/SHASUMS256.txt" -UseBasicParsing)
      $linha = ($somas -split "`n") | Where-Object { $_ -match " node-v[\d.]+-win-$arq\.zip\s*$" } | Select-Object -First 1
    } catch { if (-not $atual) { throw } }
    $node = $null
    if ($atual -and (-not $linha -or (NodeEmDia $atual $linha))) { $node = $nodeProprio }
    if (-not $node) {
      if (-not $linha) { Erro 'N\u00e3o achei o Node.js para este computador.' 'Could not find Node.js for this computer.'; return $false }
      Diga 'Baixando o Node.js oficial (nodejs.org)...' 'Downloading the official Node.js (nodejs.org)...'
      $partes = $linha.Trim() -split '\s+'
      $zip = Join-Path $tmp $partes[1]
      Invoke-WebRequest -Uri "$base/$($partes[1])" -OutFile $zip -UseBasicParsing
      if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower() -cne $partes[0].ToLower()) {
        Erro 'O Node.js baixado n\u00e3o confere com o publicado. Nada foi instalado.' 'The downloaded Node.js does not match the published checksum. Nothing was installed.'
        return $false
      }
      Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $tmp 'node') -Force
      $pasta = Get-ChildItem -LiteralPath (Join-Path $tmp 'node') -Directory | Select-Object -First 1
      New-Item -ItemType Directory -Path $raiz -Force | Out-Null
      # The agent runs on this Node: it stops before the swap. The old folder moves aside by rename, the new one goes in
      # and only then the old one is deleted. If the new one does not go in, the old one comes back.
      if (Test-Path -LiteralPath $carregador) { try { & (Join-Path $pasta.FullName 'node.exe') $carregador agent stop *> $null } catch { } }
      $pastaNode = Join-Path $raiz 'node'
      $velhoNode = Join-Path $raiz 'node.old'
      if (Test-Path -LiteralPath $velhoNode) { Remove-Item -LiteralPath $velhoNode -Recurse -Force -ErrorAction SilentlyContinue }
      $guardouNode = $false
      if (Test-Path -LiteralPath $pastaNode) {
        try { Rename-Item -LiteralPath $pastaNode -NewName 'node.old'; $guardouNode = $true } catch {
          Erro 'N\u00e3o consegui trocar o Node.js (algum arquivo est\u00e1 em uso). Feche o Specialist Agent e tente de novo.' 'Could not replace Node.js (a file is in use). Close Specialist Agent and try again.'
          return $false
        }
      }
      try { Move-Item -LiteralPath $pasta.FullName -Destination $pastaNode } catch {
        if ($guardouNode) {
          try {
            if (Test-Path -LiteralPath $pastaNode) { Remove-Item -LiteralPath $pastaNode -Recurse -Force -ErrorAction SilentlyContinue }
            Rename-Item -LiteralPath $velhoNode -NewName 'node'
          } catch { }
        }
        Erro 'N\u00e3o consegui instalar o Node.js. O anterior foi mantido.' 'Could not install Node.js. The previous one was kept.'
        return $false
      }
      if ($guardouNode) { Remove-Item -LiteralPath $velhoNode -Recurse -Force -ErrorAction SilentlyContinue }
      $node = $nodeProprio
    }

    # The agent package: from the GitHub Releases, checked against the site's sha256 (both come from this repository:
    # the hash catches a broken or swapped download, not a compromised repository).
    # Package URL rule (case-sensitive, same as isPackageUrl in apps/manager/src/agent/agent-package.ts): Howlks/specialist-gerenciador
    # or HerbertJulio/specialist-agent (owner transition). Never Howlks/specialist-agent, which is another repository.
    $versaoApp = $null
    if ($env:SA_PACKAGE) {
      $pacote = $env:SA_PACKAGE
    } else {
      Diga 'Baixando o agente...' 'Downloading the agent...'
      $app = (Invoke-RestMethod -Uri "$site/app.json" -UseBasicParsing).app
      $url = [string]$app.agent.url
      $sha = [string]$app.agent.sha256
      if ([string]$app.version -cnotmatch '^[0-9]+\.[0-9]+\.[0-9]+$' -or $url -cnotmatch '^https://github\.com/(Howlks/specialist-gerenciador|HerbertJulio/specialist-agent)/releases/download/v[0-9]+\.[0-9]+\.[0-9]+/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$' -or $sha -cnotmatch '^[0-9a-f]{64}$') {
        Erro 'O site ainda n\u00e3o publicou o pacote do agente. Tente de novo em alguns minutos.' 'The website has not published the agent package yet. Try again in a few minutes.'
        return $false
      }
      $versaoApp = [string]$app.version
      $pacote = Join-Path $tmp 'pacote.tgz'
      Invoke-WebRequest -Uri $url -OutFile $pacote -UseBasicParsing
      if ((Get-FileHash -LiteralPath $pacote -Algorithm SHA256).Hash.ToLower() -cne $sha) {
        Erro 'O pacote baixado n\u00e3o confere com o publicado. O agente n\u00e3o foi instalado.' 'The downloaded package does not match the published checksum. The agent was not installed.'
        return $false
      }
    }

    # Windows' own tar, by its path: another one in front in the PATH (Git's, in a Git Bash terminal) takes "C:" for a computer's name.
    $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
    if (-not (Test-Path -LiteralPath $tar)) {
      Erro 'Este Windows n\u00e3o tem o tar (vem no Windows 10 de 2018 em diante). Atualize o Windows e tente de novo.' 'This Windows has no tar (it ships with Windows 10 from 2018 on). Update Windows and try again.'
      return $false
    }
    $pkg = Join-Path $tmp 'pkg'
    New-Item -ItemType Directory -Path $pkg -Force | Out-Null
    & $tar -xzf $pacote -C $pkg | Out-Host
    if ($LASTEXITCODE -ne 0) { Erro 'N\u00e3o consegui abrir o pacote do agente.' 'Could not open the agent package.'; return $false }
    $versao = ([string](& $node -p 'require(process.argv[1]).version' (Join-Path $pkg 'package\package.json'))).Trim()
    if (-not (VersaoValida $versao $versaoApp)) { Erro 'O pacote n\u00e3o tem uma vers\u00e3o v\u00e1lida.' 'The package does not have a valid version.'; return $false }
    $destino = Join-Path $raiz "agent\versions\$versao"
    New-Item -ItemType Directory -Path (Split-Path $destino) -Force | Out-Null
    # Stops the agent (it uses the version folder) and only then swaps; if the old folder does not go away, stops with an error.
    if (Test-Path -LiteralPath $carregador) { try { & $node $carregador agent stop *> $null } catch { } }
    # Swaps without losing the version: the old one moves aside by rename (fails without deleting anything), the new one goes in
    # and only then the old one is deleted. If the new one does not go in, the old one comes back.
    $velho = "$destino.old"
    if (Test-Path -LiteralPath $velho) { Remove-Item -LiteralPath $velho -Recurse -Force -ErrorAction SilentlyContinue }
    $guardou = $false
    if (Test-Path -LiteralPath $destino) {
      try { Rename-Item -LiteralPath $destino -NewName (Split-Path $velho -Leaf); $guardou = $true } catch {
        Erro 'N\u00e3o consegui trocar a vers\u00e3o instalada (algum arquivo est\u00e1 em uso). Feche o Specialist Agent e tente de novo.' 'Could not replace the installed version (a file is in use). Close Specialist Agent and try again.'
        return $false
      }
    }
    try { Move-Item -LiteralPath (Join-Path $pkg 'package') -Destination $destino } catch {
      if ($guardou) {
        try {
          if (Test-Path -LiteralPath $destino) { Remove-Item -LiteralPath $destino -Recurse -Force -ErrorAction SilentlyContinue }
          Rename-Item -LiteralPath $velho -NewName (Split-Path $destino -Leaf)
        } catch { }
      }
      Erro 'N\u00e3o consegui instalar a nova vers\u00e3o. A anterior foi mantida.' 'Could not install the new version. The previous one was kept.'
      return $false
    }
    if ($guardou) { Remove-Item -LiteralPath $velho -Recurse -Force -ErrorAction SilentlyContinue }

    $configurar = @('agent', 'setup')
    if ($env:SA_NO_START) { $configurar += '--no-autostart' }
    & $node (Join-Path $destino 'dist\specialist-agent.mjs') @configurar | Out-Host
    if ($LASTEXITCODE -ne 0) { Erro 'N\u00e3o consegui criar os atalhos.' 'Could not create the shortcuts.'; return $false }

    $abrir = @('open')
    if ($env:SA_NO_OPEN) { $abrir += '--no-window' }
    & $node $carregador @abrir | Out-Host
    if ($LASTEXITCODE -ne 0) { Erro 'O agente n\u00e3o ligou. Veja o registro em %USERPROFILE%\.specialist-agent\logs\agent.log' 'The agent did not start. See %USERPROFILE%\.specialist-agent\logs\agent.log'; return $false }
    Diga 'Pronto. Da pr\u00f3xima vez, abra pelo atalho Specialist Agent no menu Iniciar.' 'Done. Next time, open it from the Specialist Agent shortcut in the Start menu.'
    Write-Host ''
    return $true
  } catch {
    # Any other error (download, Expand-Archive, Move-Item...) gets a message of its own instead of surfacing raw.
    Erro ('Algo deu errado: ' + $_.Exception.Message) ('Something went wrong: ' + $_.Exception.Message)
    return $false
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# A failure must reach the caller. A file run exits with 1; under irm | iex, exit would close the PowerShell window,
# so it throws instead (pwsh -Command "irm ... | iex" then ends with a non-zero code).
if (-not (Install-SpecialistAgent)) {
  if ($PSCommandPath) { exit 1 }
  throw ('Specialist Agent: a instala' + [char]0xE7 + [char]0xE3 + 'o falhou. / The installation failed.')
}
