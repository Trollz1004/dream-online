[CmdletBinding(DefaultParameterSetName='Look')]
param(
    [Parameter(ParameterSetName='Apply')][switch]$Apply,
    [Parameter(ParameterSetName='Off')][switch]$Off,
    [ValidateRange(1,2147483647)][int]$DailyCap = 40,
    [ValidateRange(1,2147483647)][int]$TokenBudget = 4500000
)

function Assert-ConsoleNode {
    $node = (Get-Content -LiteralPath "$PSScriptRoot/../fleet/fleet-map.json" -Raw | ConvertFrom-Json).nodes.alienware
    if (!$node.name -or [Environment]::MachineName -ne $node.name) {
        throw 'Alienware only. The Console key must stay on one node.'
    }
}

function Invoke-ConsoleSetup {
    param([string]$File, [ValidateSet('Look','Apply','Off')]$Mode,
          [int]$Calls = 40, [int]$Budget = 4500000)
    $ErrorActionPreference = 'Stop'
    Assert-ConsoleNode
    $exists = [IO.File]::Exists($File)
    $text = ''
    $bom = $false
    if ($exists) {
        if ([IO.File]::GetAttributes($File) -band [IO.FileAttributes]::ReparsePoint) {
            throw 'Refusing a linked node file.'
        }
        # The adapter reads UTF-8 only. Fail closed on other encodings.
        $bytes = [IO.File]::ReadAllBytes($File)
        $bom = $bytes.Length -ge 3 -and $bytes[0] -eq 239 -and $bytes[1] -eq 187 -and $bytes[2] -eq 191
        $offset = 3 * [int]$bom
        try { $text = [Text.UTF8Encoding]::new($false,$true).GetString($bytes,$offset,$bytes.Length-$offset) }
        catch { throw 'Adapter requires UTF-8. No change.' }
        if ($text -match '\x00|\r(?!\n)') { throw 'Unsupported node file format. No change.' }
    }
    $newline = [regex]::Match($text,'\r?\n').Value
    if (!$newline) { $newline = [Environment]::NewLine }
    $parts = [regex]::Split($text,'(\r?\n)')
    $names = 'ROUTER_CONSOLE_ENABLED','ROUTER_CONSOLE_DAILY_CAP','ROUTER_CONSOLE_TOKEN_BUDGET',
             'CLAUDE_CONSOLE_KEY','CLAUDE_CONSOLE_API_KEY','ROUTER_CONSOLE_MODEL'
    $positions = @{}
    for ($i=0; $i -lt $parts.Length; $i+=2) {
        $name = ($parts[$i] -split '=',2)[0].Trim()
        if ($names -ccontains $name -and $parts[$i].Contains('=')) {
            $positions[$name] += ,$i
        }
    }
    if ($Mode -eq 'Look') {
        foreach ($name in $names) {
            $state = if ($positions.ContainsKey($name)) { 'present' } else { 'missing' }
            "$name $state"
        }
        'First three required. CLAUDE_CONSOLE_KEY required unless CLAUDE_CONSOLE_API_KEY is used. Model optional.'
        # https://platform.claude.com/docs/en/about-claude/pricing
        # $2 input / $10 output per million. Allow one final 1M context plus margin.
        $cost = [math]::Ceiling(($Budget + 1100000.0) / 1000) / 100
        'Sonnet 5.5: {0} calls/UTC day, {1} cumulative tokens, worst month ${2:F2} (serial logged calls).' -f $Calls,$Budget,$cost
        'Apply sets the default Sonnet 5.5 model. Dated backups include any existing key.'
        'Budget does not reset monthly. Concurrent or unlogged calls can exceed this estimate.'
        ".\ops\router\enable-console-lane.ps1 -Apply -DailyCap $Calls -TokenBudget $Budget"
        return
    }

    $updates = [ordered]@{ ROUTER_CONSOLE_ENABLED = 'false' }
    if ($Mode -eq 'Apply') {
        $updates.ROUTER_CONSOLE_ENABLED = 'true'
        $updates.ROUTER_CONSOLE_DAILY_CAP = $Calls
        $updates.ROUTER_CONSOLE_TOKEN_BUDGET = $Budget
        # Pin the priced default so an inherited model cannot change the estimate.
        $updates.ROUTER_CONSOLE_MODEL = 'claude-sonnet-5-5'
        $keyName = 'CLAUDE_CONSOLE_KEY'
        if (!$positions.ContainsKey($keyName) -and $positions.ContainsKey('CLAUDE_CONSOLE_API_KEY')) {
            $keyName = 'CLAUDE_CONSOLE_API_KEY'
        }
        $replace = !$positions.ContainsKey($keyName) -or (Read-Host "Replace $keyName? [y/N]") -match '^(y|yes)$'
        if (!$replace -and $parts[$positions[$keyName][0]] -match '=\s*(""|\x27\x27)?\s*$') {
            throw 'Existing key is empty. No change.'
        }
        if ($replace) {
            $secure = Read-Host 'Console key' -AsSecureString
            $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
            try { $updates[$keyName] = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
            finally {
                [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
                $secure.Dispose()
            }
            if ($updates[$keyName] -notmatch '^[A-Za-z0-9_.-]+\z') { throw 'Invalid Console key. No change.' }
        }
    }
    foreach ($name in $updates.Keys) {
        $line = "$name=$($updates[$name])"
        if ($positions.ContainsKey($name)) {
            foreach ($index in $positions[$name]) { $parts[$index] = $line }
        } else {
            if ($parts[-1] -ne '') { $parts += $newline }
            $parts += $line,$newline,''
        }
    }
    $result = $parts -join ''
    if ($result -ceq $text) { 'Already configured.'; return }
    if ($exists -ne [IO.File]::Exists($File) -or
        ($exists -and ![Linq.Enumerable]::SequenceEqual($bytes,[IO.File]::ReadAllBytes($File)))) {
        throw 'Node file changed during setup. Run again.'
    }
    if ($exists) {
        $backup = ".env.$([DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss-fffffff')).bak"
        [IO.File]::Copy($File,(Join-Path (Split-Path $File) $backup))
        "Backup beside node file: .\$backup"
    }
    [IO.File]::WriteAllText($File,$result,[Text.UTF8Encoding]::new($bom))
    'Console lane settings saved.'
}

if ($MyInvocation.InvocationName -ne '.') {
    $mode = if ($Apply) { 'Apply' } elseif ($Off) { 'Off' } else { 'Look' }
    Invoke-ConsoleSetup (Join-Path (Split-Path (Split-Path $PSScriptRoot)) '.env') $mode $DailyCap $TokenBudget
}
