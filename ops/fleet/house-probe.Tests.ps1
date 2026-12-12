# Pester 3.4 tests for the house probe that reads the fleet map (the Pester that ships with Windows PowerShell 5.1).
# Run: powershell -NoProfile -Command "Invoke-Pester -Path ops/fleet/house-probe.Tests.ps1"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
. (Join-Path $here 'house-probe.ps1') -NoRun
$map = Get-HouseProbeMap -MapPath (Join-Path $here 'fleet-map.json')

function New-FakeListen([string]$Address, [int]$Port) {
  [pscustomobject]@{ LocalAddress = $Address; LocalPort = $Port }
}

Describe 'Get-HouseProbePlan on the fleet map' {
  $plan = Get-HouseProbePlan -Map $map -LocalAddresses @('192.168.0.40')

  It 'has one line for every service of the map and no other' {
    @($plan.services).Count | Should Be @($map.services).Count
  }

  It 'names the node that is this PC by its address' {
    $plan.local | Should Be 'alienware'
  }

  It 'has every node of the map with its name, its address and its role' {
    @($plan.nodes).Count | Should Be @($map.nodes.PSObject.Properties).Count
    foreach ($n in $plan.nodes) {
      $m = $map.nodes.PSObject.Properties[$n.id].Value
      $n.name | Should Be $m.name
      $n.host | Should Be $m.host
      $n.role | Should Be $m.role
    }
  }

  foreach ($s in $map.services) {
    $want = 'lan'
    if ($s.scope -eq 'this machine only') { $want = 'local' }
    $line = @($plan.services | Where-Object { $_.id -eq $s.id })[0]
    It ('reads ' + $s.id + ' from the map') {
      $line | Should Not BeNullOrEmpty
      $line.node | Should Be $s.node
      $line.port | Should Be $s.port
      $line.address | Should Be $s.check.address
      $line.expect | Should Be $want
    }
  }
}

Describe 'Get-HouseProbeState' {
  It 'is off when nothing listens on the port' {
    Get-HouseProbeState -Listen @(New-FakeListen '127.0.0.1' 1111) -Ip '192.0.2.10' -Port 2222 -FromOther @{} | Should Be 'off'
  }

  It 'is local when only 127.0.0.1 listens on the port' {
    Get-HouseProbeState -Listen @(New-FakeListen '127.0.0.1' 2222) -Ip '192.0.2.10' -Port 2222 -FromOther @{} | Should Be 'local'
  }

  It 'is open when all addresses listen and another PC opens the port' {
    Get-HouseProbeState -Listen @(New-FakeListen '0.0.0.0' 2222) -Ip '192.0.2.10' -Port 2222 -FromOther @{ '2222' = $true } | Should Be 'open'
  }

  It 'is blocked when all addresses listen and another PC cannot open the port' {
    Get-HouseProbeState -Listen @(New-FakeListen '0.0.0.0' 2222) -Ip '192.0.2.10' -Port 2222 -FromOther @{ '2222' = $false } | Should Be 'blocked'
  }

  It 'treats the address of the node and :: like all addresses' {
    Get-HouseProbeState -Listen @(New-FakeListen '192.0.2.10' 2222) -Ip '192.0.2.10' -Port 2222 -FromOther @{ '2222' = $true } | Should Be 'open'
    Get-HouseProbeState -Listen @(New-FakeListen '::' 2222) -Ip '192.0.2.10' -Port 2222 -FromOther @{ '2222' = $true } | Should Be 'open'
  }

  It 'says closed or open from a test when the listening ports of that PC could not be read' {
    Get-HouseProbeState -Listen $null -Ip '127.0.0.1' -Port 1 -FromOther $null | Should Be 'closed'
  }
}

Describe 'Get-HouseProbeVerdict' {
  $cases = @(
    @('open', 'lan', 'ok'), @('open', 'local', 'problem'),
    @('local', 'lan', 'problem'), @('local', 'local', 'ok'),
    @('blocked', 'lan', 'problem'), @('blocked', 'local', 'problem'),
    @('off', 'lan', 'off'), @('closed', 'local', 'off'),
    @('offline', 'lan', 'off'), @('nothing', 'lan', 'off')
  )
  foreach ($c in $cases) {
    It ('gives ' + $c[2] + ' for ' + $c[0] + ' where the map wants ' + $c[1]) {
      $v = Get-HouseProbeVerdict -State $c[0] -Expect $c[1]
      $v[0] | Should Be $c[2]
      $v[1] | Should Not BeNullOrEmpty
    }
  }
}

Describe 'New-HouseProbeReport' {
  $loop = '127.0.0.' + '1'   # the address of a service the map wants on its own PC
  $fake = [pscustomobject]@{
    nodes = [pscustomobject]@{
      a = [pscustomobject]@{ id = 'a'; name = 'Node A'; host = '192.0.2.10'; role = 'workshop' }
      b = [pscustomobject]@{ id = 'b'; name = 'Node B'; host = '192.0.2.20'; role = 'front-of-house' }
    }
    services = @(
      [pscustomobject]@{ id = 'one'; name = 'Service One'; node = 'a'; scope = 'lan'; port = 2222; check = [pscustomobject]@{ address = 'http://192.0.2.10:2222/health' } }
      [pscustomobject]@{ id = 'two'; name = 'Service Two'; node = 'b'; scope = 'this machine only'; port = 3333; check = [pscustomobject]@{ address = ($loop + ':3333') } }
    )
  }
  $plan = Get-HouseProbePlan -Map $fake -LocalAddresses @('192.0.2.10')
  $readings = @{
    a = @{ answered = $true; listen = @(New-FakeListen '0.0.0.0' 2222); fromOther = @{ '2222' = $true }; boot = ''; online = $true; wheel = $true }
    b = @{ answered = $false; listen = $null; fromOther = $null; boot = ''; online = $false; wheel = $null }
  }
  $report = New-HouseProbeReport -Plan $plan -Readings $readings -Now '2026-12-11T00:00:00Z'

  It 'prints checked, pcs and services in that order' {
    ($report.Keys -join ',') | Should Be 'checked,pcs,services'
  }

  It 'gives each service pc, service, port, address, state, verdict, why and checked in that order' {
    ($report.services[0].Keys -join ',') | Should Be 'pc,service,port,address,state,verdict,why,checked'
  }

  It 'gives each pc pc, ip, role, online, note and checked in that order' {
    ($report.pcs[0].Keys -join ',') | Should Be 'pc,ip,role,online,note,checked'
  }

  It 'reads a service from the map and the listening ports of its node' {
    $one = @($report.services | Where-Object { $_.service -eq 'Service One' })[0]
    $one.pc | Should Be 'Node A'
    $one.port | Should Be 2222
    $one.address | Should Be 'http://192.0.2.10:2222/health'
    $one.state | Should Be 'open'
    $one.verdict | Should Be 'ok'
    $one.why | Should Be 'Opens from any PC'
    $one.checked | Should Be '2026-12-11T00:00:00Z'
  }

  It 'calls a service off the network when its PC does not answer' {
    $two = @($report.services | Where-Object { $_.service -eq 'Service Two' })[0]
    $two.state | Should Be 'offline'
    $two.verdict | Should Be 'off'
    $two.why | Should Be 'The PC is off the network'
  }

  It 'says which PCs are online' {
    @($report.pcs | Where-Object { $_.pc -eq 'Node A' })[0].online | Should Be 'Online'
    @($report.pcs | Where-Object { $_.pc -eq 'Node B' })[0].online | Should Be 'Off the network'
    @($report.pcs | Where-Object { $_.pc -eq 'Node A' })[0].note | Should Be 'The wheel is running'
  }

  It 'turns into one JSON object that reads back' {
    $back = $report | ConvertTo-Json -Depth 5 -Compress | ConvertFrom-Json
    @($back.services).Count | Should Be 2
    @($back.pcs).Count | Should Be 2
  }
}

Describe 'Get-HouseProbeNodeNote' {
  It 'says whether the wheel runs on this PC, and nothing when it could not look' {
    Get-HouseProbeNodeNote -Reading @{ online = $true; wheel = $true } -Local | Should Be 'The wheel is running'
    Get-HouseProbeNodeNote -Reading @{ online = $true; wheel = $false } -Local | Should Be 'The wheel is stopped'
    Get-HouseProbeNodeNote -Reading @{ online = $true; wheel = $null } -Local | Should Be ''
  }

  It 'says since when a PC that was read over ssh started' {
    $n = Get-HouseProbeNodeNote -Reading @{ online = $true; answered = $true; boot = '2026-12-11T16:05:00' }
    $n.StartsWith('Running since ') | Should Be $true
  }

  It 'says when it could not read the start time of a PC that answered' {
    Get-HouseProbeNodeNote -Reading @{ online = $true; answered = $true; boot = '' } | Should Be "Couldn't read its start time"
  }

  It 'says only that a PC it could not read answers on the network' {
    Get-HouseProbeNodeNote -Reading @{ online = $true; answered = $false; boot = '' } | Should Be 'Answers on the network'
  }

  It 'says a PC that does not answer is off, whatever else it knows' {
    Get-HouseProbeNodeNote -Reading @{ online = $false; answered = $false; wheel = $true } -Local | Should Be 'No answer at its address or its ports'
  }
}

Describe 'Import-HouseProbeRemote' {
  $lines = @('L=0.0.0.0 80', 'L=127.0.0.1 81', 'BOOT=2026-12-11T16:05:00', 'A=2222 1', 'A=3333 0', 'noise')

  It 'reads the listening ports, the start time and the tests of this PC from the lines' {
    $r = Import-HouseProbeRemote -Lines $lines
    $r.answered | Should Be $true
    @($r.listen).Count | Should Be 2
    $r.listen[1].LocalAddress | Should Be '127.0.0.1'
    $r.listen[1].LocalPort | Should Be 81
    $r.boot | Should Be '2026-12-11T16:05:00'
    $r.fromOther['2222'] | Should Be $true
    $r.fromOther['3333'] | Should Be $false
  }

  It 'says not answered when no listening port came back' {
    $r = Import-HouseProbeRemote -Lines @('noise', 'A=2222 1')
    $r.answered | Should Be $false
    $r.listen | Should BeNullOrEmpty
    $r.fromOther | Should BeNullOrEmpty
  }
}

Describe 'The script keeps no list of its own' {
  $src = Get-Content (Join-Path $here 'house-probe.ps1') -Raw

  It 'takes the nodes and services from fleet-map.json' {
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
