# Scout: Why Mission Control on the T5500 Does Not Answer on Port 3130 (2026-12-14)

Read-only scout from the Alienware over `ssh t5500`. Nothing was changed, started, stopped, or edited on the T5500.

## 1. Scheduled Task State and Last Run Result

Command:
```powershell
ssh t5500 "powershell -NoProfile -Command Get-ScheduledTask -TaskName 'ANTIGRAVITY Mission Control'"
```

Output:
```text
TaskPath                                       TaskName                          State     
--------                                       --------                          -----     
\                                              ANTIGRAVITY Mission Control       Running   
```

Command:
```powershell
ssh t5500 "powershell -NoProfile -Command Get-ScheduledTaskInfo -TaskName 'ANTIGRAVITY Mission Control'"
```

Output:
```text
LastRunTime        : 12/14/2026 10:40:40 AM
LastTaskResult     : 2147946720
NextRunTime        : 
NumberOfMissedRuns : 0
TaskName           : ANTIGRAVITY Mission Control
TaskPath           : 
PSComputerName     : 
```

## 2. Port 3130 Listener Check

Command:
```powershell
ssh t5500 "powershell -NoProfile -Command Get-NetTCPConnection -LocalPort 3130 -State Listen"
```

Output:
```text
LocalAddress                        LocalPort RemoteAddress                       RemotePort State       Appl
                                                                                                         iedS
                                                                                                         etti
                                                                                                         ng  
------------                        --------- -------------                       ---------- -----       ----
127.0.0.1                           3130      0.0.0.0                             0          Listen          
```

## 3. Last 40 Lines of `C:\ANTIGRAVITY\logs\mission-os.log`

Command:
```powershell
ssh t5500 'powershell -NoProfile -Command "Get-Content C:\ANTIGRAVITY\logs\mission-os.log -Tail 40"'
```

Output (no keys, tokens, or passwords present):
```text
    + FullyQualifiedErrorId : NativeCommandError
 
[mission-os] Startup env check: missing required setting names: 
FLEET_SHARED_TOKEN
node:events:487
      throw er; // Unhandled 'error' event
      ^

Error: listen EADDRINUSE: address already in use 127.0.0.1:3130  # secret-scan:allow
    at Server.setupListenHandle [as _listen2] (node:net:2167:16)
    at listenInCluster (node:net:2224:12)
    at node:net:2448:7
    at process.processTicksAndRejections 
(node:internal/process/task_queues:90:21)
Emitted 'error' event on Server instance at:
    at emitErrorNT (node:net:2203:8)
    at process.processTicksAndRejections 
(node:internal/process/task_queues:90:21) {
  code: 'EADDRINUSE',
  errno: -4091,
  syscall: 'listen',
  address: '127.0.0.1',
  port: 3130
}

Node.js v24.19.0
node.exe : [mission-os] WARNING: MISSION_OS_TOKEN is not set; 
binding 127.0.0.1 on port 3130 (this machine only).
At line:1 char:1
+ & 'C:\Program Files\nodejs\node.exe' 
'C:\ANTIGRAVITY\mission-os\serve ...
+ 
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: ([mission-os] WA... mach 
   ine only).:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 
[mission-os] Startup env check: missing required setting names: 
FLEET_SHARED_TOKEN
mission-agent-os on http://127.0.0.1:3130 (node t5500 (T5500), LAN http://192.168.0.15:3130)  # secret-scan:allow
```

## 4. `ops/fleet/fleet-map.json` Placement, Start Step, and Check

Command:
```powershell
Select-String -Path "ops\fleet\fleet-map.json" -Pattern "3130|mission" -Context 3,10
```

Findings from `ops/fleet/fleet-map.json` (lines 510–537):
- **Placement:** `node: "t5500"`, `host: "192.168.0.15"`, `address: "192.168.0.15"`, `port: 3130`, `bind: "0.0.0.0"`, `authTokenEnv: "FLEET_SHARED_TOKEN"`.
- **Start step:** `task: "ANTIGRAVITY Mission Control"`, `runs: "powershell.exe, hidden: & ''C:\\Program Files\\nodejs\\node.exe'' ''C:\\ANTIGRAVITY\\mission-os\\server.mjs'' >> ''C:\\ANTIGRAVITY\\logs\\mission-os.log''"`.
- **Check:** `address: "http://192.168.0.15:3130/live"`, `answers: "When it listens where the map wants: HTTP 200 with the Mission Control page. On 2026-12-11 this address did not answer; only 127.0.0.1 on the T5500 did."`

Port 3130 is silent on 192.168.0.15 because Mission OS is already running and bound only to loopback (`127.0.0.1` on port `3130`) due to `MISSION_OS_TOKEN` (and `FLEET_SHARED_TOKEN`) not being set in the scheduled task's environment, so a simple restart of the scheduled task would not fix it.
