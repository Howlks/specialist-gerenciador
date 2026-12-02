# Specialist Agent installer for Windows (PowerShell 5.1 or newer).
#
#   irm https://specialistagent.com.br/instalar.ps1 | iex
#
# Installs into your home folder, without administrator:
#   - the official Node.js from nodejs.org, only if the computer does not have Node 20 or newer;
#   - the agent, downloaded from the GitHub Releases and checked against the sha256 the site publishes;
#   - the shortcuts (Start menu and desktop), the autostart and the entry in Settings > Apps.
# The code is open: https://github.com/Howlks/specialist-gerenciador
# To uninstall: Settings > Apps > Specialist Agent, or specialist-agent agente remover
# (This file stays ASCII-only: the accents in the messages go as \uXXXX.)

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

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('specialist-agent-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  try {
    Write-Host ''
    Diga 'Specialist Agent: instalando na sua pasta de usu\u00e1rio (sem administrador).' 'Specialist Agent: installing into your user folder (no administrator).'
    $arq = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'x64' }

    # Node.js: the system one, if it is 20 or newer and is not in a version manager folder
    # (nvm, fnm, volta, mise...), which moves around. Otherwise, the official one from nodejs.org in a folder for the agent only.
    # nvm-windows leaves a link at C:\Program Files\nodejs: the target of each link in the path counts too.
    function NodeDeGerenciador($caminho) {
      $vistos = @($caminho)
      $p = $caminho
      while ($p) {
        try { $i = Get-Item -LiteralPath $p -Force -ErrorAction Stop; if ($i.LinkType) { $vistos += @($i.Target) } } catch { }
        $pai = Split-Path -Parent $p
        if (-not $pai -or $pai -eq $p) { break }
        $p = $pai
      }
      foreach ($v in $vistos) { if ([string]$v -match '\\nvm|\\fnm|\\volta|\\nodist|\\scoop\\apps\\nvm|\\mise\\|\\nvs\\') { return $true } }
      return $false
    }
    $node = $null
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd -and -not $env:SA_NODE_PROPRIO -and -not (NodeDeGerenciador $cmd.Source)) {
      $maior = 0
      try { $maior = [int](& $cmd.Source -p "process.versions.node.split('.')[0]" 2>$null) } catch { }
      if ($maior -ge 20) { $node = $cmd.Source }
    }
    $nodeProprio = Join-Path $raiz 'node\node.exe'
    if (-not $node -and (Test-Path -LiteralPath $nodeProprio)) { $node = $nodeProprio }
    if (-not $node) {
      Diga 'Baixando o Node.js oficial (nodejs.org)...' 'Downloading the official Node.js (nodejs.org)...'
      $base = 'https://nodejs.org/dist/latest-v24.x'
      $somas = [string](Invoke-RestMethod -Uri "$base/SHASUMS256.txt" -UseBasicParsing)
      $linha = ($somas -split "`n") | Where-Object { $_ -match " node-v[\d.]+-win-$arq\.zip\s*$" } | Select-Object -First 1
      if (-not $linha) { Erro 'N\u00e3o achei o Node.js para este computador.' 'Could not find Node.js for this computer.'; return }
      $partes = $linha.Trim() -split '\s+'
      $zip = Join-Path $tmp $partes[1]
      Invoke-WebRequest -Uri "$base/$($partes[1])" -OutFile $zip -UseBasicParsing
      if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower() -ne $partes[0].ToLower()) {
        Erro 'O Node.js baixado n\u00e3o confere com o publicado. Nada foi instalado.' 'The downloaded Node.js does not match the published checksum. Nothing was installed.'
        return
      }
      Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $tmp 'node') -Force
      $pasta = Get-ChildItem -LiteralPath (Join-Path $tmp 'node') -Directory | Select-Object -First 1
      New-Item -ItemType Directory -Path $raiz -Force | Out-Null
      Remove-Item -LiteralPath (Join-Path $raiz 'node') -Recurse -Force -ErrorAction SilentlyContinue
      Move-Item -LiteralPath $pasta.FullName -Destination (Join-Path $raiz 'node')
      $node = $nodeProprio
    }

    # The agent package: from the GitHub Releases, checked against the site's sha256 (two different sources).
    # Package URL rule (case-sensitive, same as isPackageUrl in apps/manager/src/agent/agent-package.ts): Howlks/specialist-gerenciador
    # or HerbertJulio/specialist-agent (owner transition). Never Howlks/specialist-agent, which is another repository.
    if ($env:SA_PACOTE) {
      $pacote = $env:SA_PACOTE
    } else {
      Diga 'Baixando o agente...' 'Downloading the agent...'
      $app = (Invoke-RestMethod -Uri "$site/app.json" -UseBasicParsing).app
      $url = [string]$app.agente.url
      $sha = [string]$app.agente.sha256
      if ([string]$app.versao -notmatch '^\d+\.\d+\.\d+$' -or $url -cnotmatch '^https://github\.com/(Howlks/specialist-gerenciador|HerbertJulio/specialist-agent)/releases/download/v[0-9]+\.[0-9]+\.[0-9]+/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$' -or $sha -notmatch '^[0-9a-f]{64}$') {
        Erro 'O site ainda n\u00e3o publicou o pacote do agente. Tente de novo em alguns minutos.' 'The website has not published the agent package yet. Try again in a few minutes.'
        return
      }
      $pacote = Join-Path $tmp 'pacote.tgz'
      Invoke-WebRequest -Uri $url -OutFile $pacote -UseBasicParsing
      if ((Get-FileHash -LiteralPath $pacote -Algorithm SHA256).Hash.ToLower() -ne $sha) {
        Erro 'O pacote baixado n\u00e3o confere com o publicado. Nada foi instalado.' 'The downloaded package does not match the published checksum. Nothing was installed.'
        return
      }
    }

    if (-not (Get-Command tar.exe -ErrorAction SilentlyContinue)) {
      Erro 'Este Windows n\u00e3o tem o tar (vem no Windows 10 de 2018 em diante). Atualize o Windows e tente de novo.' 'This Windows has no tar (it ships with Windows 10 from 2018 on). Update Windows and try again.'
      return
    }
    $pkg = Join-Path $tmp 'pkg'
    New-Item -ItemType Directory -Path $pkg -Force | Out-Null
    & tar.exe -xzf $pacote -C $pkg
    if ($LASTEXITCODE -ne 0) { Erro 'N\u00e3o consegui abrir o pacote do agente.' 'Could not open the agent package.'; return }
    $versao = (& $node -p 'require(process.argv[1]).version' (Join-Path $pkg 'package\package.json')).Trim()
    $destino = Join-Path $raiz "agente\versoes\$versao"
    New-Item -ItemType Directory -Path (Split-Path $destino) -Force | Out-Null
    # Stops the agent (it uses the version folder) and only then swaps; if the old folder does not go away, stops with an error.
    $carregador = Join-Path $raiz 'agente\iniciar.mjs'
    if (Test-Path -LiteralPath $carregador) { try { & $node $carregador agente parar *> $null } catch { } }
    # Swaps without losing the version: the old one moves aside by rename (fails without deleting anything), the new one goes in
    # and only then the old one is deleted. If the new one does not go in, the old one comes back.
    $velho = "$destino.velho"
    if (Test-Path -LiteralPath $velho) { Remove-Item -LiteralPath $velho -Recurse -Force -ErrorAction SilentlyContinue }
    $guardou = $false
    if (Test-Path -LiteralPath $destino) {
      try { Rename-Item -LiteralPath $destino -NewName (Split-Path $velho -Leaf); $guardou = $true } catch {
        Erro 'N\u00e3o consegui trocar a vers\u00e3o instalada (algum arquivo est\u00e1 em uso). Feche o Specialist Agent e tente de novo.' 'Could not replace the installed version (a file is in use). Close Specialist Agent and try again.'
        return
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
      return
    }
    if ($guardou) { Remove-Item -LiteralPath $velho -Recurse -Force -ErrorAction SilentlyContinue }

    $configurar = @('agente', 'configurar')
    if ($env:SA_SEM_INICIO) { $configurar += '--sem-inicio' }
    & $node (Join-Path $destino 'dist\specialist-agent.mjs') @configurar
    if ($LASTEXITCODE -ne 0) { Erro 'N\u00e3o consegui criar os atalhos.' 'Could not create the shortcuts.'; return }

    $abrir = @('abrir')
    if ($env:SA_SEM_ABRIR) { $abrir += '--sem-janela' }
    & $node (Join-Path $raiz 'agente\iniciar.mjs') @abrir
    if ($LASTEXITCODE -ne 0) { Erro 'O agente n\u00e3o ligou. Veja o registro em %USERPROFILE%\.specialist-agent\logs\agente.log' 'The agent did not start. See %USERPROFILE%\.specialist-agent\logs\agente.log'; return }
    Diga 'Pronto. Da pr\u00f3xima vez, abra pelo atalho Specialist Agent no menu Iniciar.' 'Done. Next time, open it from the Specialist Agent shortcut in the Start menu.'
    Write-Host ''
  } finally {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}

Install-SpecialistAgent
