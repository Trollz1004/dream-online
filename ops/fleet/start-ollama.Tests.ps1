# Pester 3.4 tests for the Ollama start step that reads the fleet map (the Pester that ships with Windows PowerShell 5.1).
# Run: powershell -NoProfile -Command "Invoke-Pester -Path ops/fleet/start-ollama.Tests.ps1"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'start-ollama.ps1') -NoRun
$map = Get-Content -LiteralPath (Join-Path $here 'fleet-map.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$loop = '127.0.0.' + '1'   # the address of this PC only

Describe 'Get-OllamaStartPlan' {
  $fake = [pscustomobject]@{
    services = @(
      [pscustomobject]@{ id = 'alienware-ollama'; node = 'alienware'; port = 2222; bind = '0.0.0.0'; authTokenEnv = 'FLEET_SHARED_TOKEN'; expectedIdentity = '"models":['; check = [pscustomobject]@{ address = 'http://192.0.2.10:2222/api/tags' } }
    )
  }

  It 'takes the port, the bind and the name of the token variable from the map' {
    $p = Get-OllamaStartPlan -Map $fake -ExePath 'C:\ollama.exe' -TokenSet $true
    $p.service | Should Be 'alienware-ollama'
    $p.port | Should Be 2222
    $p.bind | Should Be '0.0.0.0'
    $p.tokenEnv | Should Be 'FLEET_SHARED_TOKEN'
    $p.address | Should Be '0.0.0.0:2222'
    $p.open | Should Be $true
  }

  It 'keeps Ollama on this PC when the shared token is not set' {
    $p = Get-OllamaStartPlan -Map $fake -ExePath 'C:\ollama.exe' -TokenSet $false
    $p.address | Should Be ($loop + ':2222')
    $p.open | Should Be $false
  }

  It 'has no command when Ollama is not on this PC' {
    $p = Get-OllamaStartPlan -Map $fake -ExePath '' -TokenSet $true
    $p.exe | Should Be ''
    $p.command | Should Be ''
  }

  It 'refuses a map that has no Ollama service' {
    { Get-OllamaStartPlan -Map ([pscustomobject]@{ services = @() }) -ExePath '' -TokenSet $false } | Should Throw
  }
}

Describe 'The line it prints' {
  It 'names the command, the address and the check, and says that nothing runs without -Apply' {
    $fake = [pscustomobject]@{ services = @(
        [pscustomobject]@{ id = 'alienware-ollama'; node = 'alienware'; port = 2222; bind = '0.0.0.0'; authTokenEnv = 'FLEET_SHARED_TOKEN'; check = [pscustomobject]@{ address = 'http://192.0.2.10:2222/api/tags' } }
      ) }
    $p = Get-OllamaStartPlan -Map $fake -ExePath 'C:\ollama.exe' -TokenSet $false
    $line = Get-OllamaStartLine -Plan $p
    $line.Contains('serve') | Should Be $true
    $line.Contains($loop + ':2222') | Should Be $true
    $line.Contains('http://192.0.2.10:2222/api/tags') | Should Be $true
    $line.Contains('Nothing is started without -Apply.') | Should Be $true
  }
}

Describe 'The script keeps no list of its own' {
  $src = Get-Content (Join-Path $here 'start-ollama.ps1') -Raw

  It 'takes the service from fleet-map.json' {
    $src.Contains('fleet-map.json') | Should Be $true
  }

  It 'has no address of the house in it' {
    ($src -match '192\.168\.') | Should Be $false
  }

  It 'has no port of the map as a whole number in it' {
    foreach ($s in $map.services) {
      ($src -match ('\b' + $s.port + '\b')) | Should Be $false
    }
  }
}

Describe 'Test-OllamaModelsPath' {
  It 'returns true for an existing folder' {
    Test-OllamaModelsPath -Path $here | Should Be $true
  }

  It 'returns false for a missing drive or folder' {
    Test-OllamaModelsPath -Path 'Z:\definitely-missing-drive-ol3\models' | Should Be $false
    Test-OllamaModelsPath -Path (Join-Path $here 'definitely-missing-folder-ol3') | Should Be $false
  }

  It 'returns false for an empty path' {
    Test-OllamaModelsPath -Path '' | Should Be $false
  }
}
