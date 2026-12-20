$scriptPath = Join-Path $PSScriptRoot 'enable-console-lane.ps1'
Describe 'Console lane on a synthetic node' {
    . $scriptPath
    BeforeEach {
        Mock Assert-ConsoleNode {}
        $file = Join-Path $TestDrive '.env'
        $original = "# keep café`r`nOTHER=private-marker`r`nROUTER_CONSOLE_ENABLED=false`r`n"
        [IO.File]::WriteAllText($file,$original,[Text.UTF8Encoding]::new($true))
        Mock Read-Host {
            if (!$AsSecureString) { return 'n' }
            ConvertTo-SecureString 'fake-private-key' -AsPlainText -Force
        }
    }
    It 'looks without writing or prompting' {
        $before = [Convert]::ToBase64String([IO.File]::ReadAllBytes($file))
        $report = Invoke-ConsoleSetup $file Look *>&1 | Out-String
        ($report -match 'private-marker|=false') | Should Be $false
        $report | Should Match 'ROUTER_CONSOLE_ENABLED.*present'
        $report | Should Match '40.*4500000.*\$56.00'
        $report | Should Match '-Apply'
        [Convert]::ToBase64String([IO.File]::ReadAllBytes($file)) | Should Be $before
        @(Get-ChildItem $TestDrive -Force).Count | Should Be 1
        Assert-MockCalled Read-Host -Times 0 -Exactly
    }
    It 'writes caps and hidden key, backs up bytes and switches off only' {
        $before = [Convert]::ToBase64String([IO.File]::ReadAllBytes($file))
        $report = Invoke-ConsoleSetup $file Apply 12 3000000 *>&1 | Out-String
        $backup = Get-ChildItem $TestDrive -Force -Filter '*.bak'
        [Convert]::ToBase64String([IO.File]::ReadAllBytes($backup.FullName)) | Should Be $before
        $on = [IO.File]::ReadAllText($file)
        foreach ($line in 'CLAUDE_CONSOLE_KEY=fake-private-key','ROUTER_CONSOLE_ENABLED=true','ROUTER_CONSOLE_DAILY_CAP=12','ROUTER_CONSOLE_TOKEN_BUDGET=3000000') {
            $on.Contains("$line`r`n") | Should Be $true
        }
        [IO.File]::ReadAllBytes($file)[0] | Should Be 239
        $report += Invoke-ConsoleSetup $file Off *>&1 | Out-String
        ([IO.File]::ReadAllText($file) -ceq $on.Replace('=true','=false')) | Should Be $true
        ($report -match 'private-marker|fake-private-key|3000000') | Should Be $false
    }
    It 'keeps an existing key when replacement is declined and preserves LF without BOM' {
        [IO.File]::WriteAllText($file,"CLAUDE_CONSOLE_KEY=old-marker`n")
        $report = Invoke-ConsoleSetup $file Apply *>&1 | Out-String
        Assert-MockCalled Read-Host -Times 1 -Exactly -Scope It
        $saved = [IO.File]::ReadAllText($file)
        $saved.Contains("CLAUDE_CONSOLE_KEY=old-marker`n") | Should Be $true
        $saved.Contains("`r") | Should Be $false
        [IO.File]::ReadAllBytes($file)[0] | Should Be 67
        ($report -match 'old-marker') | Should Be $false
    }
}

Describe 'Console script entry point' {
    It 'rejects an unmapped PC before reading and previews from a synthetic repo root' {
        $router = New-Item -ItemType Directory -Path "$TestDrive/ops/router" -Force
        $fleet = New-Item -ItemType Directory -Path "$TestDrive/ops/fleet" -Force
        $copy = Join-Path $router.FullName 'enable-console-lane.ps1'
        Copy-Item $scriptPath $copy
        $map = Join-Path $fleet.FullName 'fleet-map.json'
        '{"nodes":{"alienware":{"name":"impossible/machine"}}}' | Set-Content $map
        { & $copy } | Should Throw 'Alienware only'
        @{nodes=@{alienware=@{name=[Environment]::MachineName}}} | ConvertTo-Json | Set-Content $map
        $output = & $copy -DailyCap 10 -TokenBudget 1000000 | Out-String
        $output | Should Match '-Apply -DailyCap 10 -TokenBudget 1000000'
        Test-Path "$TestDrive/.env" | Should Be $false
        & $copy -Off | Out-Null
        ([IO.File]::ReadAllText("$TestDrive/.env").Trim() -ceq 'ROUTER_CONSOLE_ENABLED=false') | Should Be $true
    }
}
