#requires -Version 5.1
<#
.SYNOPSIS
  Start step for Ollama on this PC. It prints what it would do by default and acts only with -Apply.
.DESCRIPTION
  Reads the Ollama service of this PC from ops/fleet/fleet-map.json: its port, the address the map
  wants it to listen on, the name of the shared token variable it sits behind, its identity and
  its check. The script keeps no list of its own.

  The address rule is the one the fleet status server uses. With the shared token set in this
  session, Ollama listens where the map says. Without it, Ollama stays on this PC only. The script
  only checks that the variable is set. It never prints its value.

  With -Apply it starts "ollama serve" hidden, with no window. It then says on which address the
  port listens and whether the check of the map answers. Josh runs it with -Apply; nothing here
  runs it on a schedule.
.PARAMETER Apply
  Start Ollama. Without it the script only prints.
.PARAMETER MapPath
  Another fleet map file. The default is fleet-map.json beside this script.
.PARAMETER NoRun
  Define the functions and return without reading anything (used by the Pester tests).
#>
[CmdletBinding()]
param(
  [switch]$Apply,
  [string]$MapPath = '',
  [switch]$NoRun
)

if (-not $MapPath) { $MapPath = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'fleet-map.json' }
$script:OllamaMapPath = $MapPath

function Get-OllamaStartPlan($Map, [string]$ExePath, [bool]$TokenSet) {
  # What would start, from the map. With no Ollama on this PC there is no command.
  $s = @($Map.services | Where-Object { $_.id -eq 'alienware-ollama' }) | Select-Object -First 1
  if ($null -eq $s) { throw 'The fleet map has no alienware-ollama service.' }
  $bind = [string]$s.bind
  if (-not $bind) { $bind = '127.0.0.1' }
  $port = [int]$s.port
  if ($TokenSet) { $address = "${bind}:$port" } else { $address = "127.0.0.1:$port" }
  $command = ''
  if ($ExePath) { $command = '"' + $ExePath + '" serve, hidden, with OLLAMA_HOST=' + $address }
  [pscustomobject]@{
    service = [string]$s.id; port = $port; bind = $bind; tokenEnv = [string]$s.authTokenEnv
    open = [bool]$TokenSet; address = $address; exe = $ExePath; command = $command
    check = [string]$s.check.address; identity = [string]$s.expectedIdentity
  }
}

function Get-OllamaStartLine($Plan) {
  # One line: what would start, on which address, and that -Apply is needed.
  if (-not $Plan.exe) {
    return '[PRINT] ' + $Plan.service + ': not started. Ollama is not on this PC, so there is nothing to start.'
  }
  if ($Plan.open) {
    $where = 'With the shared token ' + $Plan.tokenEnv + ' set in this session, it would listen where the map says (' + $Plan.bind + ').'
  } else {
    $where = 'The shared token ' + $Plan.tokenEnv + ' is not set in this session, so it would stay on this PC only (' + $Plan.address + '), and the check of the map would not answer from other PCs.'
  }
  return '[PRINT] ' + $Plan.service + ': would start ' + $Plan.command + '. ' + $where + ' Check: ' + $Plan.check + '. Nothing is started without -Apply.'
}

function Find-OllamaExe {
  # Where Ollama is installed for this user, or on the path. Nothing is installed here.
  $p = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
  if (Test-Path -LiteralPath $p) { return $p }
  $c = Get-Command ollama -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return [string]$c.Source }
  return ''
}

function Test-OllamaModelsPath([string]$Path) {
  if ([string]::IsNullOrWhiteSpace($Path)) { return $false }
  $root = [System.IO.Path]::GetPathRoot($Path)
  if ($root -and -not (Test-Path -LiteralPath $root)) { return $false }
  return (Test-Path -LiteralPath $Path -PathType Container)
}

function Test-OllamaCheck($Plan) {
  # Asks the check address of the map once. Reads only.
  try {
    $r = Invoke-WebRequest -Uri $Plan.check -UseBasicParsing -TimeoutSec 6 -ErrorAction Stop
    if ($r.StatusCode -eq 200 -and ((-not $Plan.identity) -or $r.Content.Contains($Plan.identity))) { return 'answers with what the map expects' }
    return 'answers, but not with what the map expects'
  } catch { return 'does not answer' }
}

function Invoke-OllamaStart([switch]$Apply) {
  $map = Get-Content -LiteralPath $script:OllamaMapPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $s = @($map.services | Where-Object { $_.id -eq 'alienware-ollama' }) | Select-Object -First 1
  if ($null -eq $s) { throw 'The fleet map has no alienware-ollama service.' }
  $tokenSet = $false
  if ([string]$s.authTokenEnv) {
    $tokenSet = -not [string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable([string]$s.authTokenEnv, 'Process'))
  }
  $plan = Get-OllamaStartPlan -Map $map -ExePath (Find-OllamaExe) -TokenSet $tokenSet
  Write-Output (Get-OllamaStartLine -Plan $plan)
  if (-not $Apply -or -not $plan.exe) { return }
  if (@(Get-NetTCPConnection -State Listen -LocalPort $plan.port -ErrorAction SilentlyContinue).Count -gt 0) {
    Write-Output ('[NOT STARTED] Something already listens on port ' + $plan.port + '. This script starts nothing and stops nothing.')
    return
  }
  # OLLAMA_HOST is set for this process only, for the child to inherit, then put back.
  $saved = [Environment]::GetEnvironmentVariable('OLLAMA_HOST', 'Process')
  $savedModels = [Environment]::GetEnvironmentVariable('OLLAMA_MODELS', 'Process')
  $env:OLLAMA_HOST = $plan.address
  if (-not [string]::IsNullOrWhiteSpace($savedModels) -and -not (Test-OllamaModelsPath -Path $savedModels)) {
    Remove-Item Env:OLLAMA_MODELS -ErrorAction SilentlyContinue
    Write-Output '[OLLAMA_MODELS] OLLAMA_MODELS folder missing; starting child with default models folder.'
  }
  try {
    Start-Process -FilePath $plan.exe -ArgumentList 'serve' -WindowStyle Hidden | Out-Null
  } finally {
    if ($null -eq $saved) { Remove-Item Env:OLLAMA_HOST -ErrorAction SilentlyContinue } else { $env:OLLAMA_HOST = $saved }
    if ($null -eq $savedModels) { Remove-Item Env:OLLAMA_MODELS -ErrorAction SilentlyContinue } else { $env:OLLAMA_MODELS = $savedModels }
  }
  $deadline = (Get-Date).AddSeconds(20)
  while ((Get-Date) -lt $deadline) {
    if (@(Get-NetTCPConnection -State Listen -LocalPort $plan.port -ErrorAction SilentlyContinue).Count -gt 0) { break }
    Start-Sleep -Seconds 1
  }
  $binds = @(Get-NetTCPConnection -State Listen -LocalPort $plan.port -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.LocalAddress } | Sort-Object -Unique)
  if ($binds.Count -eq 0) {
    Write-Output ('[STARTED] Ollama was asked to start hidden, but nothing listens on port ' + $plan.port + ' twenty seconds later. This script does not know why.')
    return
  }
  Write-Output ('[STARTED] Ollama listens on ' + ($binds -join ' and ') + ', port ' + $plan.port + '. The check of the map ' + (Test-OllamaCheck $plan) + ' at ' + $plan.check + '.')
}

if (-not $NoRun) {
  Invoke-OllamaStart -Apply:$Apply
}
