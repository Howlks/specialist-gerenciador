param([string]$Case)
$env:NO_COLOR='1'
function Run($file,$cmd){ "`n> [$file] $cmd"; $o = & $file -NoProfile -ExecutionPolicy Restricted -Command $cmd 2>&1 | Out-String -Width 220; ($o.TrimEnd() -split "`n" | Select-Object -First 45 | % { '   | ' + $_.TrimEnd() }); "   -> exit $LASTEXITCODE" }
function Fresh { $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') }
function NoNode { $env:Path = ($env:Path -split ';' | ? { $_ -and $_ -notmatch 'nodejs|\\npm|hostedtoolcache.*node' -and -not (Test-Path "$_\node.exe") }) -join ';' }
function NoGit { $env:Path = ($env:Path -split ';' | ? { $_ -and -not (Test-Path "$_\git.exe") -and $_ -notmatch '\\Git\\' }) -join ';' }
$PS='powershell'
"user $env:USERNAME home $env:USERPROFILE admin $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators'))"
Set-Location $env:USERPROFILE
if ($Case -eq 'full') {
  Fresh; NoNode; NoGit; "node: $((Get-Command node -EA 0).Source) git: $((Get-Command git -EA 0).Source)"
  Run $PS 'irm https://specialistagent.com.br/install.ps1 | iex'
  Fresh; NoNode; NoGit
  "user PATH: $([Environment]::GetEnvironmentVariable('Path','User'))"
  Run $PS 'specialist-agent version; specialist-agent agent status'
  Run $PS 'specialist-agent catalog voice'
  Run $PS 'specialist-agent install humanizer --yes'
  New-Item -ItemType Directory -Force "$env:USERPROFILE\.cursor" | Out-Null
  Run $PS 'specialist-agent install microsoft-learn --ai cursor --yes; Get-Content ~\.cursor\mcp.json'
  Run $PS 'specialist-agent install humanizer --ai cursor --yes; Get-ChildItem ~\.agents\skills'
  Run $PS 'irm https://specialistagent.com.br/install.ps1 | iex'
  Run $PS 'specialist-agent agent uninstall'
  Start-Sleep 40
  "left: "; Get-ChildItem "$env:USERPROFILE\.specialist-agent" -Force -EA 0 | % FullName; Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu" -Recurse -Filter '*pecialist*' -EA 0 | % FullName; "PATH after: $([Environment]::GetEnvironmentVariable('Path','User'))"; Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' -EA 0 | ? DisplayName -match 'Specialist' | % DisplayName; "scheme: $(Test-Path HKCU:\Software\Classes\specialist-agent)"
}
if ($Case -eq 'npx') {
  # What the site shows, typed in the PowerShell that comes with Windows, with its default policy (Restricted), then in cmd.
  Run $PS 'npx specialist-agent version'
  Run $PS 'npm.cmd --version'
  Run $PS 'claude mcp add --scope user specialist-agent -- cmd /c npx -y specialist-agent mcp'
  "`n> [powershell RemoteSigned] claude mcp add"; powershell -NoProfile -ExecutionPolicy RemoteSigned -Command 'claude mcp add --scope user specialist-agent -- cmd /c npx -y specialist-agent mcp' 2>&1 | % { "   | $_" }; "   -> exit $LASTEXITCODE"
  "`n> [cmd] claude mcp add"; cmd /c 'claude mcp add --scope user specialist-agent2 -- cmd /c npx -y specialist-agent mcp' 2>&1 | % { "   | $_" }
  cmd /c 'claude mcp list' 2>&1 | % { "   | $_" }
  Get-Content "$env:USERPROFILE\.claude.json" -EA 0 | Select-String 'mcpServers' -Context 0,30 | Out-String
  Run $PS 'npx specialist-agent install emil --ai cursor'
}
