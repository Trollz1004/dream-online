#requires -Version 5.1
<#
.SYNOPSIS
  Read-only status of the house PCs for the House status board, read from ops/fleet/fleet-map.json.
.DESCRIPTION
  Run on the Alienware. Every node and service comes from fleet-map.json, beside this script.
  The probe keeps no list of its own: nothing here names a PC, an address or a port.

  For each node it reads the listening ports. On this PC it reads them here. On another PC it
  reads them over ssh, read-only and without a prompt, when the ssh setup of this PC knows the
  node id as a host. That read also tests the ports of this PC from there, which says whether
  another PC can open them. A node it cannot read that way is pinged, and its ports are tested
  from this PC.

  It prints one JSON object: checked, pcs and services. It changes nothing on any PC.
  State of a service:
    open     listening where other PCs can open it
    local    listening only on its own PC
    blocked  listening for the network, but another PC cannot open it
    off      nothing listens on the port
    closed   the listening ports of that PC could not be read, and the port does not answer
    offline  the PC is off the network
.PARAMETER MapPath
  Another fleet map file. The default is fleet-map.json beside this script.
.PARAMETER NoRun
  Define the functions and return without reading anything (used by the Pester tests).
#>
[CmdletBinding()]
param(
  [string]$MapPath = '',
  [switch]$NoRun
)

if (-not $MapPath) { $MapPath = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'fleet-map.json' }
$script:HouseProbeMapPath = $MapPath

function Get-HouseProbeMap([string]$MapPath) {
  Get-Content -LiteralPath $MapPath -Raw -Encoding UTF8 | ConvertFrom-Json
}

function Get-HouseProbePlan($Map, [string[]]$LocalAddresses) {
  # One line per node of the map, and one per service. The local node is the one whose address
  # is an address of this PC. A service the map wants on its own PC expects local, all others lan.
  $nodes = @()
  $local = ''
  foreach ($p in $Map.nodes.PSObject.Properties) {
    $n = $p.Value
    $isLocal = @($LocalAddresses | Where-Object { $_ -eq [string]$n.host }).Count -gt 0
    if ($isLocal -and -not $local) { $local = [string]$n.id }
    $nodes += [pscustomobject]@{ id = [string]$n.id; name = [string]$n.name; host = [string]$n.host; role = [string]$n.role; local = $isLocal }
  }
  $services = @()
  foreach ($s in $Map.services) {
    $n = $Map.nodes.PSObject.Properties[$s.node].Value
    $expect = 'lan'
    if ($s.scope -eq 'this machine only') { $expect = 'local' }
    $services += [pscustomobject]@{
      id = [string]$s.id; name = [string]$s.name; node = [string]$s.node; pc = [string]$n.name
      host = [string]$n.host; port = [int]$s.port; address = [string]$s.check.address; expect = $expect
    }
  }
  [pscustomobject]@{ nodes = $nodes; services = $services; local = $local }
}

function Test-HouseTcp([string]$TargetHost, [int]$Port, [int]$Ms = 1500) {
  $c = New-Object System.Net.Sockets.TcpClient
  try { $t = $c.ConnectAsync($TargetHost, $Port); return ($t.Wait($Ms) -and $c.Connected) } catch { return $false } finally { $c.Dispose() }
}

function Get-HouseProbeState($Listen, [string]$Ip, [int]$Port, $FromOther) {
  # The state of one port on its own PC, from the listening binds on that port there.
  if ($null -eq $Listen) { if (Test-HouseTcp $Ip $Port) { return 'open' } else { return 'closed' } }
  $binds = @($Listen | Where-Object { [int]$_.LocalPort -eq $Port } | ForEach-Object { [string]$_.LocalAddress } | Sort-Object -Unique)
  if ($binds.Count -eq 0) { return 'off' }
  if (@($binds | Where-Object { $_ -eq '0.0.0.0' -or $_ -eq '::' -or $_ -eq $Ip }).Count -gt 0) {
    $ok = $false
    if ($null -ne $FromOther -and $FromOther.ContainsKey("$Port")) { $ok = [bool]$FromOther["$Port"] } else { $ok = Test-HouseTcp $Ip $Port }
    if ($ok) { return 'open' } else { return 'blocked' }
  }
  return 'local'
}

function Get-HouseProbeVerdict([string]$State, [string]$Expect) {
  switch ($State) {
    'open'    { if ($Expect -eq 'local') { return @('problem', 'Open to the network, but it should stay on its own PC') } else { return @('ok', 'Opens from any PC') } }
    'local'   { if ($Expect -eq 'lan') { return @('problem', 'Running, but only its own PC can open it') } else { return @('ok', 'Stays on its own PC, as it should') } }
    'blocked' { return @('problem', 'Running, but other PCs are blocked from it') }
    'off'     { return @('off', 'Not running') }
    'closed'  { return @('off', 'Not running, or blocked from other PCs') }
    'offline' { return @('off', 'The PC is off the network') }
    default   { return @('off', "Couldn't read this PC") }
  }
}

function Get-HouseProbeNodeNote($Reading, [switch]$Local) {
  if (-not [bool]$Reading.online) { return 'No answer at its address or its ports' }
  if ($Local) {
    if ($null -eq $Reading.wheel) { return '' }
    if ([bool]$Reading.wheel) { return 'The wheel is running' }
    return 'The wheel is stopped'
  }
  if ($Reading.boot) { return 'Running since ' + ([datetime]$Reading.boot).ToString('MMM d, h:mm tt') }
  if ($Reading.answered) { return "Couldn't read its start time" }
  return 'Answers on the network'
}

function New-HouseProbeReport($Plan, $Readings, [string]$Now) {
  # The JSON object of the board, from the plan and what was read of each node. Reads nothing.
  $pcs = @()
  $services = @()
  foreach ($n in $Plan.nodes) {
    $r = $Readings[$n.id]
    if ($null -eq $r) { $r = @{} }
    $pcs += [ordered]@{
      pc = $n.name; ip = $n.host; role = $n.role
      online = $(if ([bool]$r.online) { 'Online' } else { 'Off the network' })
      note = (Get-HouseProbeNodeNote -Reading $r -Local:($n.id -eq $Plan.local))
      checked = $Now
    }
  }
  foreach ($s in $Plan.services) {
    $r = $Readings[$s.node]
    if ($null -eq $r) { $r = @{} }
    if ([bool]$r.online) {
      $state = Get-HouseProbeState -Listen $r.listen -Ip $s.host -Port $s.port -FromOther $r.fromOther
    } else {
      $state = 'offline'
    }
    $v = Get-HouseProbeVerdict -State $state -Expect $s.expect
    $services += [ordered]@{
      pc = $s.pc; service = $s.name; port = $s.port; address = $s.address
      state = $state; verdict = $v[0]; why = $v[1]; checked = $Now
    }
  }
  [ordered]@{ checked = $Now; pcs = $pcs; services = $services }
}

function Get-HouseProbeLocalAddresses {
  $a = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.IPAddress })
  try {
    $a += @([System.Net.Dns]::GetHostAddresses($env:COMPUTERNAME) | Where-Object { $_.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.IPAddressToString })
  } catch { }
  @($a | Sort-Object -Unique)
}

function Get-HouseProbeLocalReading {
  # This PC: its listening ports, and whether the wheel (the inbox runner) runs. Reads only.
  $listen = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Select-Object LocalAddress, LocalPort)
  if (-not $? -or $listen.Count -eq 0) { $listen = $null }
  $wheel = $null
  $procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue
  if ($?) { $wheel = @($procs | Where-Object { $_.CommandLine -match 'inbox-runner' }).Count -gt 0 }
  @{ answered = $true; listen = $listen; fromOther = $null; boot = ''; online = $true; wheel = $wheel }
}

function Test-HouseProbeSshHost([string]$NodeId) {
  # True when the ssh setup of this PC knows the node id as a host. ssh -G prints what it would
  # use and makes no connection. Without a host of that name it echoes the name itself.
  try { $lines = @(ssh -G $NodeId 2>$null | Where-Object { $_ -like 'hostname *' }) } catch { return $false }
  if ($lines.Count -eq 0) { return $false }
  return ($lines[0].Substring(9).Trim() -ne $NodeId)
}

function Get-HouseProbeRemoteCommand([string]$TargetHost, [int[]]$Ports) {
  # What runs on the other PC: it prints its listening ports and its start time, then tests
  # the ports of this PC from there. It reads only.
  $text = @'
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | ForEach-Object { "L=" + $_.LocalAddress + " " + $_.LocalPort }
"BOOT=" + (Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue).LastBootUpTime.ToString("o")
foreach ($p in @(__PORTS__)) { $c = New-Object System.Net.Sockets.TcpClient; $ok = $false; try { $t = $c.ConnectAsync('__HOST__', $p); $ok = ($t.Wait(1500) -and $c.Connected) } catch {} finally { $c.Dispose() }; "A=$p " + [int]$ok }
'@
  $text.Replace('__PORTS__', ($Ports -join ',')).Replace('__HOST__', $TargetHost)
}

function Import-HouseProbeRemote([string[]]$Lines) {
  # Reads the lines of the other PC. It answered only if at least one listening port came back.
  $listen = @(); $boot = ''; $from = @{}; $got = $false
  foreach ($line in @($Lines)) {
    if ($line -like 'L=*') {
      $got = $true
      $parts = $line.Substring(2) -split ' '
      $listen += [pscustomobject]@{ LocalAddress = $parts[0]; LocalPort = [int]$parts[1] }
    } elseif ($line -like 'BOOT=*') { $boot = $line.Substring(5) }
    elseif ($line -like 'A=*') {
      $parts = $line.Substring(2) -split ' '
      $from["$($parts[0])"] = ($parts[1] -eq '1')
    }
  }
  if (-not $got) { $listen = $null; $from = $null }
  @{ answered = $got; listen = $listen; fromOther = $from; boot = $boot }
}

function Test-HouseProbeNodeOnline([string]$TargetHost) {
  $up = Test-Connection -ComputerName $TargetHost -Count 1 -Quiet -ErrorAction SilentlyContinue
  if ($up) { return $true }
  if (Test-HouseTcp $TargetHost 22 -Ms 800) { return $true }
  if (Test-HouseTcp $TargetHost 3389 -Ms 800) { return $true }
  return $false
}

function Invoke-HouseProbe {
  $map = Get-HouseProbeMap -MapPath $script:HouseProbeMapPath
  $plan = Get-HouseProbePlan -Map $map -LocalAddresses @(Get-HouseProbeLocalAddresses)
  $now = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
  $localHost = ''
  $localPorts = @()
  if ($plan.local) {
    $localHost = @($plan.nodes | Where-Object { $_.id -eq $plan.local })[0].host
    $localPorts = @($plan.services | Where-Object { $_.node -eq $plan.local } | ForEach-Object { $_.port } | Sort-Object -Unique)
  }
  $readings = @{}
  foreach ($n in $plan.nodes) {
    $readings[$n.id] = @{ answered = $false; listen = $null; fromOther = $null; boot = ''; online = $false; wheel = $null }
  }
  if ($plan.local) {
    $readings[$plan.local] = Get-HouseProbeLocalReading
    $readings[$plan.local].fromOther = @{}
  }
  foreach ($n in $plan.nodes) {
    if ($n.id -eq $plan.local) { continue }
    $r = $readings[$n.id]
    if (Test-HouseProbeSshHost $n.id) {
      $lines = @()
      try {
        $cmd = Get-HouseProbeRemoteCommand -TargetHost $localHost -Ports $localPorts
        $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
        $lines = @(ssh -o BatchMode=yes -o ConnectTimeout=10 $n.id "powershell -NoProfile -NonInteractive -EncodedCommand $enc" 2>$null)
      } catch { $lines = @() }
      $remote = Import-HouseProbeRemote -Lines $lines
      $r.answered = $remote.answered; $r.listen = $remote.listen; $r.boot = $remote.boot
      if ($remote.answered) {
        $r.online = $true
        if ($plan.local) {
          # What this PC looks like from there: the first read that answered wins per port.
          $mine = $readings[$plan.local]
          foreach ($k in $remote.fromOther.Keys) { if (-not $mine.fromOther.ContainsKey($k)) { $mine.fromOther[$k] = $remote.fromOther[$k] } }
        }
      }
    }
    if (-not $r.online) { $r.online = Test-HouseProbeNodeOnline $n.host }
  }
  $report = New-HouseProbeReport -Plan $plan -Readings $readings -Now $now
  $report | ConvertTo-Json -Depth 5 -Compress
}

if (-not $NoRun) {
  Invoke-HouseProbe
  exit 0
}
